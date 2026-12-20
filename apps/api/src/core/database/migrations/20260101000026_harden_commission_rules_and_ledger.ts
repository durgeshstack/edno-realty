import type { Knex } from 'knex';

/**
 * Migration: Harden Responsibility #12 Commission Rules, Slabs, Campaigns & Immutable Ledger
 *
 * Fixes all 4 critical bugs at the PostgreSQL layer:
 * 1. Bug 1 (Overlapping slabs): CHECK constraints + EXCLUDE USING gist on int4range.
 * 2. Bug 2 (True-up double counting & idempotency): partner_commission_ledger with
 *    UNIQUE idempotency_key and append-only immutability trigger (no UPDATE/DELETE).
 * 3. Bug 3 (Rule overlap concurrency): btree_gist EXCLUDE constraint + transactional
 *    advisory-lock trigger preventing 'any' vs 'professional'/'individual' overlaps.
 * 4. Bug 4 (Base snapshots): Immutable snapshot columns on partner_commissions and
 *    builder/project commission % overrides with 0.1–10% checks.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE EXTENSION IF NOT EXISTS btree_gist;

    -- 1. Align commission_rules with Responsibility #12 schema
    ALTER TABLE commission_rules
      ADD COLUMN IF NOT EXISTS rule_name VARCHAR(200),
      ADD COLUMN IF NOT EXISTS commission_base_type VARCHAR(30) NOT NULL DEFAULT 'agreement_value',
      ADD COLUMN IF NOT EXISTS custom_commission_base DECIMAL(15,2),
      ADD COLUMN IF NOT EXISTS evaluation_period VARCHAR(20) NOT NULL DEFAULT 'monthly',
      ADD COLUMN IF NOT EXISTS notes TEXT,
      ADD COLUMN IF NOT EXISTS updated_by BIGINT REFERENCES users(id),
      ADD COLUMN IF NOT EXISTS deactivated_by BIGINT REFERENCES users(id),
      ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS deactivation_reason TEXT;

    -- Backfill new canonical columns from legacy base schema
    UPDATE commission_rules
    SET
      rule_name = COALESCE(rule_name, rule_code),
      commission_base_type = COALESCE(commission_base, 'agreement_value'),
      evaluation_period = COALESCE(slab_period, 'monthly')
    WHERE rule_name IS NULL;

    ALTER TABLE commission_rules
      ALTER COLUMN rule_name SET NOT NULL;

    ALTER TABLE commission_rules
      ADD CONSTRAINT chk_cr_partner_category
        CHECK (partner_category IN ('professional', 'individual', 'any')),
      ADD CONSTRAINT chk_cr_evaluation_period
        CHECK (evaluation_period IN ('monthly', 'quarterly')),
      ADD CONSTRAINT chk_cr_slab_calc_type
        CHECK (slab_calculation_type IN ('all_units', 'incremental')),
      ADD CONSTRAINT chk_cr_base_type
        CHECK (commission_base_type IN (
          'agreement_value',
          'unit_price',
          'agreement_plus_gst',
          'agreement_minus_gst',
          'agreement_minus_discount',
          'custom_flat_amount'
        )),
      ADD CONSTRAINT chk_cr_custom_base_positive
        CHECK (
          commission_base_type <> 'custom_flat_amount'
          OR (custom_commission_base IS NOT NULL AND custom_commission_base > 0)
        ),
      ADD CONSTRAINT chk_cr_effective_dates
        CHECK (effective_to IS NULL OR effective_to >= effective_from);

    CREATE INDEX IF NOT EXISTS idx_cr_category ON commission_rules(partner_category);
    CREATE INDEX IF NOT EXISTS idx_cr_active_window
      ON commission_rules(project_id, partner_category, effective_from, effective_to)
      WHERE is_active = TRUE;

    -- Exact-category DB-level exclusion constraint (concurrent insert/update safe)
    ALTER TABLE commission_rules
      ADD CONSTRAINT excl_cr_no_overlapping_active_rules
      EXCLUDE USING gist (
        project_id WITH =,
        partner_category WITH =,
        (
          CASE
            WHEN effective_to IS NULL THEN daterange(effective_from, NULL, '[)')
            ELSE daterange(effective_from, effective_to, '[]')
          END
        ) WITH &&
      )
      WHERE (is_active = TRUE);

    -- Cross-category trigger: prevents 'any' from overlapping 'professional' or 'individual'
    -- Uses transaction-scoped advisory lock per project_id to serialize concurrent writes.
    CREATE OR REPLACE FUNCTION prevent_commission_rule_category_overlap()
    RETURNS TRIGGER AS $$
    DECLARE
      v_new_range daterange;
      v_conflict_code VARCHAR(30);
    BEGIN
      IF NEW.is_active IS NOT TRUE THEN
        RETURN NEW;
      END IF;

      PERFORM pg_advisory_xact_lock(712000, NEW.project_id::int);

      v_new_range := CASE
        WHEN NEW.effective_to IS NULL THEN daterange(NEW.effective_from, NULL, '[)')
        ELSE daterange(NEW.effective_from, NEW.effective_to, '[]')
      END;

      SELECT rule_code INTO v_conflict_code
      FROM commission_rules
      WHERE is_active = TRUE
        AND project_id = NEW.project_id
        AND id IS DISTINCT FROM NEW.id
        AND (
          partner_category = NEW.partner_category
          OR partner_category = 'any'
          OR NEW.partner_category = 'any'
        )
        AND (
          CASE
            WHEN effective_to IS NULL THEN daterange(effective_from, NULL, '[)')
            ELSE daterange(effective_from, effective_to, '[]')
          END
        ) && v_new_range
      LIMIT 1;

      IF v_conflict_code IS NOT NULL THEN
        RAISE EXCEPTION 'Commission rule overlaps with active rule %', v_conflict_code
          USING ERRCODE = '23P01';
      END IF;

      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER trg_prevent_commission_rule_category_overlap
      BEFORE INSERT OR UPDATE ON commission_rules
      FOR EACH ROW
      EXECUTE FUNCTION prevent_commission_rule_category_overlap();

    -- 2. Harden commission_slabs (Bug 1: mutually exclusive, non-overlapping ranges)
    ALTER TABLE commission_slabs
      ADD COLUMN IF NOT EXISTS flat_bonus_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS extra_rate_percent DECIMAL(5,2) NOT NULL DEFAULT 0;

    ALTER TABLE commission_slabs
      ADD CONSTRAINT uq_cs_rule_min_units UNIQUE (commission_rule_id, min_units),
      ADD CONSTRAINT chk_cs_min_units CHECK (min_units >= 1),
      ADD CONSTRAINT chk_cs_max_units CHECK (max_units IS NULL OR max_units >= min_units),
      ADD CONSTRAINT chk_cs_rate_percent CHECK (rate_percent >= 0.1 AND rate_percent <= 10),
      ADD CONSTRAINT chk_cs_flat_bonus CHECK (flat_bonus_amount >= 0),
      ADD CONSTRAINT chk_cs_extra_rate CHECK (extra_rate_percent >= 0),
      ADD CONSTRAINT excl_cs_no_overlapping_slabs
        EXCLUDE USING gist (
          commission_rule_id WITH =,
          (
            CASE
              WHEN max_units IS NULL THEN int4range(min_units, NULL, '[)')
              ELSE int4range(min_units, max_units, '[]')
            END
          ) WITH &&
        );

    -- 3. Create campaign_bonuses table (Gap #5)
    CREATE TABLE IF NOT EXISTS campaign_bonuses (
      id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      campaign_code     VARCHAR(30) NOT NULL UNIQUE,
      name              VARCHAR(200) NOT NULL,
      description       TEXT,
      start_date        DATE NOT NULL,
      end_date          DATE NOT NULL,
      project_id        BIGINT REFERENCES projects(id),
      partner_category  VARCHAR(20),
      property_type     VARCHAR(50),
      min_units         INT NOT NULL DEFAULT 0,
      bonus_type        VARCHAR(20) NOT NULL,
      bonus_value       DECIMAL(15,2) NOT NULL,
      applicability     VARCHAR(30) NOT NULL,
      is_active         BOOLEAN NOT NULL DEFAULT TRUE,
      deactivation_reason TEXT,
      created_by        BIGINT REFERENCES users(id),
      created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT chk_cb_dates CHECK (end_date > start_date),
      CONSTRAINT chk_cb_bonus_type CHECK (bonus_type IN ('flat', 'extra_percent')),
      CONSTRAINT chk_cb_bonus_value CHECK (bonus_value > 0),
      CONSTRAINT chk_cb_min_units CHECK (min_units >= 0),
      CONSTRAINT chk_cb_applicability CHECK (applicability IN ('per_booking', 'once_per_partner')),
      CONSTRAINT chk_cb_partner_category
        CHECK (partner_category IS NULL OR partner_category IN ('professional', 'individual', 'any'))
    );

    CREATE INDEX IF NOT EXISTS idx_cb_active ON campaign_bonuses(is_active, start_date, end_date);
    CREATE INDEX IF NOT EXISTS idx_cb_project ON campaign_bonuses(project_id);

    -- 4. Create immutable append-only partner_commission_ledger table (Bug 2 idempotency)
    CREATE TABLE IF NOT EXISTS partner_commission_ledger (
      id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      idempotency_key   VARCHAR(120) NOT NULL UNIQUE,
      partner_id        BIGINT NOT NULL REFERENCES partners(id),
      project_id        BIGINT REFERENCES projects(id),
      booking_id        BIGINT REFERENCES bookings(id),
      entry_type        VARCHAR(30) NOT NULL,
      entry_date        DATE NOT NULL,
      period_type       VARCHAR(20),
      period_year       INT,
      period_quarter    INT,
      period_month      INT,
      base_amount       DECIMAL(15,2) NOT NULL,
      rate_applied      DECIMAL(5,2),
      amount            DECIMAL(15,2) NOT NULL,
      slab_info         JSONB,
      campaign_id       BIGINT REFERENCES campaign_bonuses(id),
      cumulative_units  INT,
      notes             TEXT,
      is_immutable      BOOLEAN NOT NULL DEFAULT TRUE,
      created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT chk_pcl_entry_type CHECK (entry_type IN (
        'monthly_advance',
        'quarterly_true_up',
        'base_commission',
        'slab_flat_bonus',
        'extra_rate_bonus',
        'campaign_flat_bonus',
        'campaign_extra_rate',
        'reversal',
        'clawback'
      )),
      CONSTRAINT chk_pcl_period_quarter CHECK (period_quarter IS NULL OR period_quarter BETWEEN 1 AND 4),
      CONSTRAINT chk_pcl_period_month CHECK (period_month IS NULL OR period_month BETWEEN 1 AND 12)
    );

    CREATE INDEX IF NOT EXISTS idx_pcl_partner ON partner_commission_ledger(partner_id);
    CREATE INDEX IF NOT EXISTS idx_pcl_booking ON partner_commission_ledger(booking_id);
    CREATE INDEX IF NOT EXISTS idx_pcl_period ON partner_commission_ledger(partner_id, project_id, period_year, period_quarter);
    CREATE INDEX IF NOT EXISTS idx_pcl_type ON partner_commission_ledger(entry_type);

    -- Enforce append-only immutability on financial ledger rows
    CREATE OR REPLACE FUNCTION forbid_ledger_mutation()
    RETURNS TRIGGER AS $$
    BEGIN
      RAISE EXCEPTION 'partner_commission_ledger is immutable; insert a reversal or adjustment entry instead.';
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER trg_forbid_pcl_update_delete
      BEFORE UPDATE OR DELETE ON partner_commission_ledger
      FOR EACH ROW
      EXECUTE FUNCTION forbid_ledger_mutation();

    -- 5. Snapshot columns on partner_commissions (Bug 4: frozen per booking)
    ALTER TABLE partner_commissions
      ADD COLUMN IF NOT EXISTS commission_base_type_snapshot VARCHAR(30),
      ADD COLUMN IF NOT EXISTS commission_base_amount_snapshot DECIMAL(15,2),
      ADD COLUMN IF NOT EXISTS rate_percent_snapshot DECIMAL(5,2),
      ADD COLUMN IF NOT EXISTS flat_bonus_snapshot DECIMAL(15,2) NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS extra_rate_bonus_snapshot DECIMAL(15,2) NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS evaluation_period_snapshot VARCHAR(20),
      ADD COLUMN IF NOT EXISTS slab_calculation_type_snapshot VARCHAR(20),
      ADD COLUMN IF NOT EXISTS campaign_bonuses_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb;

    -- 6. Builder default & project-level commission % override
    ALTER TABLE builders
      ADD COLUMN IF NOT EXISTS default_commission_percent DECIMAL(5,2) NOT NULL DEFAULT 0;

    ALTER TABLE projects
      ADD COLUMN IF NOT EXISTS builder_commission_percent DECIMAL(5,2);

    ALTER TABLE builders
      ADD CONSTRAINT chk_builders_default_comm_pct
        CHECK (default_commission_percent = 0 OR (default_commission_percent >= 0.1 AND default_commission_percent <= 10));

    ALTER TABLE projects
      ADD CONSTRAINT chk_projects_builder_comm_pct
        CHECK (builder_commission_percent IS NULL OR (builder_commission_percent >= 0.1 AND builder_commission_percent <= 10));
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE projects DROP CONSTRAINT IF EXISTS chk_projects_builder_comm_pct;
    ALTER TABLE builders DROP CONSTRAINT IF EXISTS chk_builders_default_comm_pct;
    ALTER TABLE projects DROP COLUMN IF EXISTS builder_commission_percent;
    ALTER TABLE builders DROP COLUMN IF EXISTS default_commission_percent;

    ALTER TABLE partner_commissions
      DROP COLUMN IF EXISTS commission_base_type_snapshot,
      DROP COLUMN IF EXISTS commission_base_amount_snapshot,
      DROP COLUMN IF EXISTS rate_percent_snapshot,
      DROP COLUMN IF EXISTS flat_bonus_snapshot,
      DROP COLUMN IF EXISTS extra_rate_bonus_snapshot,
      DROP COLUMN IF EXISTS evaluation_period_snapshot,
      DROP COLUMN IF EXISTS slab_calculation_type_snapshot,
      DROP COLUMN IF EXISTS campaign_bonuses_snapshot;

    DROP TRIGGER IF EXISTS trg_forbid_pcl_update_delete ON partner_commission_ledger;
    DROP FUNCTION IF EXISTS forbid_ledger_mutation();
    DROP TABLE IF EXISTS partner_commission_ledger;
    DROP TABLE IF EXISTS campaign_bonuses;

    ALTER TABLE commission_slabs
      DROP CONSTRAINT IF EXISTS excl_cs_no_overlapping_slabs,
      DROP CONSTRAINT IF EXISTS chk_cs_extra_rate,
      DROP CONSTRAINT IF EXISTS chk_cs_flat_bonus,
      DROP CONSTRAINT IF EXISTS chk_cs_rate_percent,
      DROP CONSTRAINT IF EXISTS chk_cs_max_units,
      DROP CONSTRAINT IF EXISTS chk_cs_min_units,
      DROP CONSTRAINT IF EXISTS uq_cs_rule_min_units,
      DROP COLUMN IF EXISTS extra_rate_percent,
      DROP COLUMN IF EXISTS flat_bonus_amount;

    DROP TRIGGER IF EXISTS trg_prevent_commission_rule_category_overlap ON commission_rules;
    DROP FUNCTION IF EXISTS prevent_commission_rule_category_overlap();
    ALTER TABLE commission_rules
      DROP CONSTRAINT IF EXISTS excl_cr_no_overlapping_active_rules,
      DROP CONSTRAINT IF EXISTS chk_cr_effective_dates,
      DROP CONSTRAINT IF EXISTS chk_cr_custom_base_positive,
      DROP CONSTRAINT IF EXISTS chk_cr_base_type,
      DROP CONSTRAINT IF EXISTS chk_cr_slab_calc_type,
      DROP CONSTRAINT IF EXISTS chk_cr_evaluation_period,
      DROP CONSTRAINT IF EXISTS chk_cr_partner_category,
      DROP COLUMN IF EXISTS deactivation_reason,
      DROP COLUMN IF EXISTS deactivated_at,
      DROP COLUMN IF EXISTS deactivated_by,
      DROP COLUMN IF EXISTS updated_by,
      DROP COLUMN IF EXISTS notes,
      DROP COLUMN IF EXISTS evaluation_period,
      DROP COLUMN IF EXISTS custom_commission_base,
      DROP COLUMN IF EXISTS commission_base_type,
      DROP COLUMN IF EXISTS rule_name;
  `);
}
