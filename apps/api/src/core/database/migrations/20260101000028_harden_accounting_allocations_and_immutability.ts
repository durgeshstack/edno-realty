import type { Knex } from 'knex';

/**
 * Migration 28: Hardens Responsibility #13 against the 4 critical accounting bugs:
 *  - Bug 1: Explicit payout allocations (partner_payout_allocations + clawback allocations)
 *           with partial unique indexes, idempotency_key, and allocated/paid tracking.
 *  - Bug 2: Complete clawback recovery tracking (recovered_amount, outstanding_amount,
 *           refund_ratio, duplicate cancellation guard).
 *  - Bug 3: Quarterly true-up schedule boundaries, grace window metadata, timezone,
 *           audit snapshots of booking IDs, and idempotent run keys.
 *  - Bug 4: Strict DB-level immutability for posted transactions & ledger entries,
 *           draft-only mutation rules, >= 2 lines posting gate, DELETE/UPDATE/MOVE
 *           balance validation, control-account party enforcement, and TRUNCATE guards.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    -- =========================================================================
    -- 1. Idempotency keys & allocation tracking columns
    -- =========================================================================
    ALTER TABLE transactions
      ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(160);

    CREATE UNIQUE INDEX IF NOT EXISTS uq_txn_idempotency_key
      ON transactions(idempotency_key)
      WHERE idempotency_key IS NOT NULL;

    ALTER TABLE partner_payouts
      ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(160),
      ADD COLUMN IF NOT EXISTS mark_paid_idempotency_key VARCHAR(160);

    CREATE UNIQUE INDEX IF NOT EXISTS uq_pp_idempotency_key
      ON partner_payouts(idempotency_key)
      WHERE idempotency_key IS NOT NULL;

    CREATE UNIQUE INDEX IF NOT EXISTS uq_pp_mark_paid_idempotency_key
      ON partner_payouts(mark_paid_idempotency_key)
      WHERE mark_paid_idempotency_key IS NOT NULL;

    ALTER TABLE partner_commissions
      ADD COLUMN IF NOT EXISTS allocated_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS paid_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS reversed_amount DECIMAL(15,2) NOT NULL DEFAULT 0;

    ALTER TABLE partner_commissions
      DROP CONSTRAINT IF EXISTS chk_pc_alloc_paid_bounds;
    ALTER TABLE partner_commissions
      ADD CONSTRAINT chk_pc_alloc_paid_bounds
      CHECK (
        allocated_amount >= 0
        AND paid_amount >= 0
        AND reversed_amount >= 0
        AND (allocated_amount + paid_amount + reversed_amount) <= total_amount
      );

    -- =========================================================================
    -- 2. Bug 3: Quarterly true-up grace window & audit snapshot metadata
    -- =========================================================================
    ALTER TABLE quarterly_true_ups
      ADD COLUMN IF NOT EXISTS quarter_start_date DATE,
      ADD COLUMN IF NOT EXISTS quarter_end_date DATE,
      ADD COLUMN IF NOT EXISTS grace_window_days INT NOT NULL DEFAULT 5,
      ADD COLUMN IF NOT EXISTS grace_period_end_date DATE,
      ADD COLUMN IF NOT EXISTS timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
      ADD COLUMN IF NOT EXISTS scheduled_run_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS finalized_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS included_booking_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS excluded_booking_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS late_booking_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS allocated_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS paid_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS run_idempotency_key VARCHAR(160),
      ADD COLUMN IF NOT EXISTS correction_of_true_up_id BIGINT REFERENCES quarterly_true_ups(id);

    CREATE UNIQUE INDEX IF NOT EXISTS uq_qtu_run_idempotency_key
      ON quarterly_true_ups(run_idempotency_key)
      WHERE run_idempotency_key IS NOT NULL;

    ALTER TABLE quarterly_true_ups
      DROP CONSTRAINT IF EXISTS chk_qtu_status;
    ALTER TABLE quarterly_true_ups
      ADD CONSTRAINT chk_qtu_status
      CHECK (status IN ('calculated', 'reserved', 'paid', 'partially_paid', 'reversed'));

    ALTER TABLE quarterly_true_ups
      DROP CONSTRAINT IF EXISTS chk_qtu_grace_window;
    ALTER TABLE quarterly_true_ups
      ADD CONSTRAINT chk_qtu_grace_window
      CHECK (grace_window_days BETWEEN 0 AND 30);

    ALTER TABLE quarterly_true_ups
      DROP CONSTRAINT IF EXISTS chk_qtu_alloc_paid_bounds;
    ALTER TABLE quarterly_true_ups
      ADD CONSTRAINT chk_qtu_alloc_paid_bounds
      CHECK (
        allocated_amount >= 0
        AND paid_amount >= 0
        AND (delta_amount <= 0 OR (allocated_amount + paid_amount) <= delta_amount)
      );

    -- =========================================================================
    -- 3. Bug 2: Complete clawback recovery balance & duplicate prevention
    -- =========================================================================
    ALTER TABLE commission_clawbacks
      ADD COLUMN IF NOT EXISTS clawback_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS recovered_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS outstanding_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS refund_ratio DECIMAL(10,6) NOT NULL DEFAULT 1,
      ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(160);

    UPDATE commission_clawbacks
      SET clawback_amount = amount
      WHERE clawback_amount = 0 AND amount > 0;

    UPDATE commission_clawbacks
      SET outstanding_amount = clawback_amount - recovered_amount
      WHERE status = 'pending' AND outstanding_amount = 0;

    CREATE UNIQUE INDEX IF NOT EXISTS uq_cc_idempotency_key
      ON commission_clawbacks(idempotency_key)
      WHERE idempotency_key IS NOT NULL;

    CREATE UNIQUE INDEX IF NOT EXISTS uq_cc_booking_cancelled
      ON commission_clawbacks(booking_id)
      WHERE reason = 'booking_cancelled';

    ALTER TABLE commission_clawbacks
      DROP CONSTRAINT IF EXISTS chk_cc_status;
    ALTER TABLE commission_clawbacks
      ADD CONSTRAINT chk_cc_status
      CHECK (status IN ('pending', 'partially_recovered', 'applied_to_payout', 'manual_invoice', 'resolved'));

    ALTER TABLE commission_clawbacks
      DROP CONSTRAINT IF EXISTS chk_cc_recovery_bounds;
    ALTER TABLE commission_clawbacks
      ADD CONSTRAINT chk_cc_recovery_bounds
      CHECK (
        clawback_amount > 0
        AND recovered_amount >= 0
        AND outstanding_amount >= 0
        AND refund_ratio > 0
        AND refund_ratio <= 1
        AND (recovered_amount + outstanding_amount) <= clawback_amount
      );

    -- =========================================================================
    -- 4. Bug 1: Explicit payout allocations (commissions, true-ups, clawbacks)
    -- =========================================================================
    CREATE TABLE IF NOT EXISTS partner_payout_allocations (
      id                      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      payout_id               BIGINT NOT NULL REFERENCES partner_payouts(id) ON DELETE RESTRICT,
      source_type             VARCHAR(30) NOT NULL,
      partner_commission_id   BIGINT REFERENCES partner_commissions(id) ON DELETE RESTRICT,
      quarterly_true_up_id    BIGINT REFERENCES quarterly_true_ups(id) ON DELETE RESTRICT,
      allocated_amount        DECIMAL(15,2) NOT NULL,
      status                  VARCHAR(20) NOT NULL DEFAULT 'reserved',
      created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT chk_ppa_source_type CHECK (source_type IN ('partner_commission', 'quarterly_true_up')),
      CONSTRAINT chk_ppa_source_pair CHECK (
        (source_type = 'partner_commission' AND partner_commission_id IS NOT NULL AND quarterly_true_up_id IS NULL) OR
        (source_type = 'quarterly_true_up' AND quarterly_true_up_id IS NOT NULL AND partner_commission_id IS NULL)
      ),
      CONSTRAINT chk_ppa_amount_pos CHECK (allocated_amount > 0),
      CONSTRAINT chk_ppa_status CHECK (status IN ('reserved', 'paid', 'released'))
    );

    CREATE INDEX IF NOT EXISTS idx_ppa_payout ON partner_payout_allocations(payout_id);
    CREATE INDEX IF NOT EXISTS idx_ppa_status ON partner_payout_allocations(status);

    -- Prevent duplicate active/paid allocation of the same commission or true-up (Q7c: full payout per item)
    CREATE UNIQUE INDEX IF NOT EXISTS uq_ppa_active_commission
      ON partner_payout_allocations(partner_commission_id)
      WHERE partner_commission_id IS NOT NULL AND status IN ('reserved', 'paid');

    CREATE UNIQUE INDEX IF NOT EXISTS uq_ppa_active_true_up
      ON partner_payout_allocations(quarterly_true_up_id)
      WHERE quarterly_true_up_id IS NOT NULL AND status IN ('reserved', 'paid');

    CREATE TABLE IF NOT EXISTS partner_payout_clawback_allocations (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      payout_id       BIGINT NOT NULL REFERENCES partner_payouts(id) ON DELETE RESTRICT,
      clawback_id     BIGINT NOT NULL REFERENCES commission_clawbacks(id) ON DELETE RESTRICT,
      applied_amount  DECIMAL(15,2) NOT NULL,
      status          VARCHAR(20) NOT NULL DEFAULT 'reserved',
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT chk_ppca_amount_pos CHECK (applied_amount > 0),
      CONSTRAINT chk_ppca_status CHECK (status IN ('reserved', 'applied', 'released')),
      CONSTRAINT uq_ppca_payout_clawback UNIQUE (payout_id, clawback_id)
    );

    CREATE INDEX IF NOT EXISTS idx_ppca_payout ON partner_payout_clawback_allocations(payout_id);
    CREATE INDEX IF NOT EXISTS idx_ppca_clawback ON partner_payout_clawback_allocations(clawback_id);

    -- Only one active payout can reserve a clawback at a time; sequential 'applied' rows allowed for partial recovery
    CREATE UNIQUE INDEX IF NOT EXISTS uq_ppca_reserved_clawback
      ON partner_payout_clawback_allocations(clawback_id)
      WHERE status = 'reserved';

    -- =========================================================================
    -- 5. Bug 4: Strict DB-level immutability, posting gate & balance triggers
    -- =========================================================================
    DROP TRIGGER IF EXISTS trg_ledger_balance ON ledger_entries;
    DROP TRIGGER IF EXISTS trg_forbid_le_update_delete ON ledger_entries;
    DROP TRIGGER IF EXISTS trg_guard_txn_insert ON transactions;
    DROP TRIGGER IF EXISTS trg_guard_txn_update_delete ON transactions;
    DROP TRIGGER IF EXISTS trg_guard_txn_truncate ON transactions;
    DROP TRIGGER IF EXISTS trg_guard_le_truncate ON ledger_entries;
    DROP TRIGGER IF EXISTS trg_le_control_party ON ledger_entries;

    -- 5a. Force transactions to be inserted as 'draft', populated with lines, then explicitly posted
    CREATE OR REPLACE FUNCTION guard_transaction_insert()
    RETURNS TRIGGER AS $$
    BEGIN
      IF NEW.status <> 'draft' THEN
        RAISE EXCEPTION 'Transactions must be inserted with status=''draft'', populated with >= 2 balanced ledger lines, and then updated to ''posted''.';
      END IF;
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER trg_guard_txn_insert
      BEFORE INSERT ON transactions
      FOR EACH ROW EXECUTE FUNCTION guard_transaction_insert();

    -- 5b. Protect posted/voided transactions + validate >= 2 balanced lines on draft -> posted
    CREATE OR REPLACE FUNCTION guard_posted_transaction_mutation()
    RETURNS TRIGGER AS $$
    DECLARE
      v_line_count INT;
      v_total_debit DECIMAL(15,2);
      v_total_credit DECIMAL(15,2);
    BEGIN
      IF TG_OP = 'DELETE' THEN
        IF OLD.status IN ('posted', 'voided') THEN
          RAISE EXCEPTION 'Cannot delete % transaction %; post a reversal transaction instead.',
            OLD.status, OLD.transaction_code;
        END IF;
        RETURN OLD;
      END IF;

      -- TG_OP = 'UPDATE'
      IF OLD.status = 'posted' THEN
        RAISE EXCEPTION 'Posted transaction % is immutable; post a reversal transaction instead.',
          OLD.transaction_code;
      END IF;

      IF OLD.status = 'voided' THEN
        RAISE EXCEPTION 'Voided transaction % cannot be modified.',
          OLD.transaction_code;
      END IF;

      -- draft -> posted gate
      IF OLD.status = 'draft' AND NEW.status = 'posted' THEN
        SELECT COUNT(*), COALESCE(SUM(debit_amount), 0), COALESCE(SUM(credit_amount), 0)
        INTO v_line_count, v_total_debit, v_total_credit
        FROM ledger_entries
        WHERE transaction_id = NEW.id;

        IF v_line_count < 2 THEN
          RAISE EXCEPTION 'Cannot post transaction %: requires at least 2 ledger lines (found %).',
            NEW.transaction_code, v_line_count;
        END IF;

        IF v_total_debit <= 0 OR v_total_debit <> v_total_credit THEN
          RAISE EXCEPTION 'Cannot post unbalanced transaction %: debit=% credit=%.',
            NEW.transaction_code, v_total_debit, v_total_credit;
        END IF;

        NEW.posted_at := COALESCE(NEW.posted_at, NOW());
      END IF;

      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER trg_guard_txn_update_delete
      BEFORE UPDATE OR DELETE ON transactions
      FOR EACH ROW EXECUTE FUNCTION guard_posted_transaction_mutation();

    -- 5c. Ledger line immutability (allows editing/deleting only while parent transaction is 'draft')
    CREATE OR REPLACE FUNCTION guard_ledger_entry_mutation()
    RETURNS TRIGGER AS $$
    DECLARE
      v_old_status VARCHAR(20);
      v_new_status VARCHAR(20);
    BEGIN
      IF TG_OP = 'INSERT' THEN
        SELECT status INTO v_new_status FROM transactions WHERE id = NEW.transaction_id;
        IF v_new_status IS NULL THEN
          RAISE EXCEPTION 'Parent transaction % does not exist.', NEW.transaction_id;
        END IF;
        IF v_new_status <> 'draft' THEN
          RAISE EXCEPTION 'Cannot insert ledger line into % transaction %; ledger is immutable once posted.',
            v_new_status, NEW.transaction_id;
        END IF;
        RETURN NEW;
      END IF;

      IF TG_OP = 'DELETE' THEN
        SELECT status INTO v_old_status FROM transactions WHERE id = OLD.transaction_id;
        IF v_old_status <> 'draft' THEN
          RAISE EXCEPTION 'Cannot delete ledger line from % transaction %; post a reversal transaction instead.',
            v_old_status, OLD.transaction_id;
        END IF;
        RETURN OLD;
      END IF;

      -- TG_OP = 'UPDATE' (checks both old and new transaction when moving a line)
      SELECT status INTO v_old_status FROM transactions WHERE id = OLD.transaction_id;
      IF v_old_status <> 'draft' THEN
        RAISE EXCEPTION 'Cannot update ledger line on % transaction %; post a reversal transaction instead.',
          v_old_status, OLD.transaction_id;
      END IF;

      IF NEW.transaction_id <> OLD.transaction_id THEN
        SELECT status INTO v_new_status FROM transactions WHERE id = NEW.transaction_id;
        IF v_new_status IS NULL THEN
          RAISE EXCEPTION 'Destination transaction % does not exist.', NEW.transaction_id;
        END IF;
        IF v_new_status <> 'draft' THEN
          RAISE EXCEPTION 'Cannot move ledger line into % transaction %; destination must be draft.',
            v_new_status, NEW.transaction_id;
        END IF;
      END IF;

      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER trg_forbid_le_update_delete
      BEFORE INSERT OR UPDATE OR DELETE ON ledger_entries
      FOR EACH ROW EXECUTE FUNCTION guard_ledger_entry_mutation();

    -- 5d. Deferred balance trigger for INSERT, UPDATE, and DELETE (validates BOTH old and new txn!)
    CREATE OR REPLACE FUNCTION check_single_transaction_balance(p_txn_id BIGINT)
    RETURNS VOID AS $$
    DECLARE
      v_status VARCHAR(20);
      v_line_count INT;
      v_total_debit DECIMAL(15,2);
      v_total_credit DECIMAL(15,2);
    BEGIN
      IF p_txn_id IS NULL THEN
        RETURN;
      END IF;

      SELECT status INTO v_status FROM transactions WHERE id = p_txn_id;
      IF v_status IS NULL THEN
        RETURN;
      END IF;

      SELECT COUNT(*), COALESCE(SUM(debit_amount), 0), COALESCE(SUM(credit_amount), 0)
      INTO v_line_count, v_total_debit, v_total_credit
      FROM ledger_entries
      WHERE transaction_id = p_txn_id;

      IF v_status = 'posted' THEN
        IF v_line_count < 2 THEN
          RAISE EXCEPTION 'Posted transaction % must have at least 2 ledger lines (found %).',
            p_txn_id, v_line_count;
        END IF;
        IF v_total_debit <= 0 OR v_total_debit <> v_total_credit THEN
          RAISE EXCEPTION 'Posted transaction % is unbalanced: debit=% credit=%.',
            p_txn_id, v_total_debit, v_total_credit;
        END IF;
      ELSIF v_status = 'draft' AND v_line_count > 0 THEN
        IF v_total_debit <> v_total_credit THEN
          RAISE EXCEPTION 'Draft transaction % is unbalanced at commit: debit=% credit=%.',
            p_txn_id, v_total_debit, v_total_credit;
        END IF;
      END IF;
    END;
    $$ LANGUAGE plpgsql;

    CREATE OR REPLACE FUNCTION check_transaction_balance()
    RETURNS TRIGGER AS $$
    BEGIN
      IF TG_OP = 'DELETE' THEN
        PERFORM check_single_transaction_balance(OLD.transaction_id);
        RETURN OLD;
      ELSIF TG_OP = 'UPDATE' THEN
        IF OLD.transaction_id <> NEW.transaction_id THEN
          PERFORM check_single_transaction_balance(OLD.transaction_id);
        END IF;
        PERFORM check_single_transaction_balance(NEW.transaction_id);
        RETURN NEW;
      ELSE
        PERFORM check_single_transaction_balance(NEW.transaction_id);
        RETURN NEW;
      END IF;
    END;
    $$ LANGUAGE plpgsql;

    CREATE CONSTRAINT TRIGGER trg_ledger_balance
      AFTER INSERT OR UPDATE OR DELETE ON ledger_entries
      DEFERRABLE INITIALLY DEFERRED
      FOR EACH ROW EXECUTE FUNCTION check_transaction_balance();

    -- 5e. Control account sub-ledger party enforcement (1010/2010 -> builder, 1020/2001 -> partner)
    CREATE OR REPLACE FUNCTION enforce_control_account_party()
    RETURNS TRIGGER AS $$
    DECLARE
      v_account_code VARCHAR(20);
    BEGIN
      SELECT account_code INTO v_account_code FROM chart_of_accounts WHERE id = NEW.account_id;
      IF v_account_code IN ('1010', '2010') AND (NEW.party_type IS DISTINCT FROM 'builder' OR NEW.party_id IS NULL) THEN
        RAISE EXCEPTION 'Control account % requires party_type=''builder'' and non-null party_id.', v_account_code;
      END IF;
      IF v_account_code IN ('1020', '2001') AND (NEW.party_type IS DISTINCT FROM 'partner' OR NEW.party_id IS NULL) THEN
        RAISE EXCEPTION 'Control account % requires party_type=''partner'' and non-null party_id.', v_account_code;
      END IF;
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER trg_le_control_party
      BEFORE INSERT OR UPDATE ON ledger_entries
      FOR EACH ROW EXECUTE FUNCTION enforce_control_account_party();

    -- 5f. Block TRUNCATE on financial tables even by privileged app code
    CREATE OR REPLACE FUNCTION forbid_accounting_truncate()
    RETURNS TRIGGER AS $$
    BEGIN
      RAISE EXCEPTION 'TRUNCATE is forbidden on immutable accounting table %.', TG_TABLE_NAME;
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER trg_guard_txn_truncate
      BEFORE TRUNCATE ON transactions
      FOR EACH STATEMENT EXECUTE FUNCTION forbid_accounting_truncate();

    CREATE TRIGGER trg_guard_le_truncate
      BEFORE TRUNCATE ON ledger_entries
      FOR EACH STATEMENT EXECUTE FUNCTION forbid_accounting_truncate();

    -- 5g. Defense-in-depth privilege revocation (applies when real_estate_app role exists)
    DO $$
    BEGIN
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'real_estate_app') THEN
        REVOKE TRUNCATE ON transactions, ledger_entries FROM real_estate_app;
        REVOKE DELETE ON transactions, ledger_entries FROM real_estate_app;
      END IF;
    END $$;
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    DROP TRIGGER IF EXISTS trg_guard_le_truncate ON ledger_entries;
    DROP TRIGGER IF EXISTS trg_guard_txn_truncate ON transactions;
    DROP FUNCTION IF EXISTS forbid_accounting_truncate();

    DROP TRIGGER IF EXISTS trg_le_control_party ON ledger_entries;
    DROP FUNCTION IF EXISTS enforce_control_account_party();

    DROP TRIGGER IF EXISTS trg_ledger_balance ON ledger_entries;
    DROP FUNCTION IF EXISTS check_transaction_balance();
    DROP FUNCTION IF EXISTS check_single_transaction_balance(BIGINT);

    DROP TRIGGER IF EXISTS trg_forbid_le_update_delete ON ledger_entries;
    DROP FUNCTION IF EXISTS guard_ledger_entry_mutation();

    DROP TRIGGER IF EXISTS trg_guard_txn_update_delete ON transactions;
    DROP FUNCTION IF EXISTS guard_posted_transaction_mutation();

    DROP TRIGGER IF EXISTS trg_guard_txn_insert ON transactions;
    DROP FUNCTION IF EXISTS guard_transaction_insert();

    -- Restore migration 27 baseline triggers
    CREATE OR REPLACE FUNCTION check_transaction_balance()
    RETURNS TRIGGER AS $$
    DECLARE
      v_transaction_id BIGINT;
      v_total_debit DECIMAL(15,2);
      v_total_credit DECIMAL(15,2);
    BEGIN
      v_transaction_id := NEW.transaction_id;
      SELECT COALESCE(SUM(debit_amount), 0), COALESCE(SUM(credit_amount), 0)
      INTO v_total_debit, v_total_credit
      FROM ledger_entries
      WHERE transaction_id = v_transaction_id;

      IF v_total_debit <> v_total_credit THEN
        RAISE EXCEPTION 'Transaction % is unbalanced: debit=% credit=%',
          v_transaction_id, v_total_debit, v_total_credit;
      END IF;
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    CREATE CONSTRAINT TRIGGER trg_ledger_balance
      AFTER INSERT ON ledger_entries
      DEFERRABLE INITIALLY DEFERRED
      FOR EACH ROW EXECUTE FUNCTION check_transaction_balance();

    CREATE TRIGGER trg_forbid_le_update_delete
      BEFORE UPDATE OR DELETE ON ledger_entries
      FOR EACH ROW EXECUTE FUNCTION forbid_accounting_ledger_mutation();

    DROP TABLE IF EXISTS partner_payout_clawback_allocations;
    DROP TABLE IF EXISTS partner_payout_allocations;

    ALTER TABLE commission_clawbacks
      DROP CONSTRAINT IF EXISTS chk_cc_recovery_bounds,
      DROP CONSTRAINT IF EXISTS chk_cc_status;
    DROP INDEX IF EXISTS uq_cc_booking_cancelled;
    DROP INDEX IF EXISTS uq_cc_idempotency_key;
    ALTER TABLE commission_clawbacks
      DROP COLUMN IF EXISTS idempotency_key,
      DROP COLUMN IF EXISTS refund_ratio,
      DROP COLUMN IF EXISTS outstanding_amount,
      DROP COLUMN IF EXISTS recovered_amount;

    ALTER TABLE quarterly_true_ups
      DROP CONSTRAINT IF EXISTS chk_qtu_alloc_paid_bounds,
      DROP CONSTRAINT IF EXISTS chk_qtu_grace_window,
      DROP CONSTRAINT IF EXISTS chk_qtu_status;
    DROP INDEX IF EXISTS uq_qtu_run_idempotency_key;
    ALTER TABLE quarterly_true_ups
      DROP COLUMN IF EXISTS correction_of_true_up_id,
      DROP COLUMN IF EXISTS run_idempotency_key,
      DROP COLUMN IF EXISTS paid_amount,
      DROP COLUMN IF EXISTS allocated_amount,
      DROP COLUMN IF EXISTS late_booking_ids,
      DROP COLUMN IF EXISTS excluded_booking_ids,
      DROP COLUMN IF EXISTS included_booking_ids,
      DROP COLUMN IF EXISTS finalized_at,
      DROP COLUMN IF EXISTS scheduled_run_at,
      DROP COLUMN IF EXISTS timezone,
      DROP COLUMN IF EXISTS grace_period_end_date,
      DROP COLUMN IF EXISTS grace_window_days,
      DROP COLUMN IF EXISTS quarter_end_date,
      DROP COLUMN IF EXISTS quarter_start_date;

    ALTER TABLE partner_commissions
      DROP CONSTRAINT IF EXISTS chk_pc_alloc_paid_bounds,
      DROP COLUMN IF EXISTS reversed_amount,
      DROP COLUMN IF EXISTS paid_amount,
      DROP COLUMN IF EXISTS allocated_amount;

    DROP INDEX IF EXISTS uq_pp_mark_paid_idempotency_key;
    DROP INDEX IF EXISTS uq_pp_idempotency_key;
    ALTER TABLE partner_payouts
      DROP COLUMN IF EXISTS mark_paid_idempotency_key,
      DROP COLUMN IF EXISTS idempotency_key;

    DROP INDEX IF EXISTS uq_txn_idempotency_key;
    ALTER TABLE transactions
      DROP COLUMN IF EXISTS idempotency_key;
  `);
}
