import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE commission_rules (
      id                      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      rule_code               VARCHAR(30) NOT NULL UNIQUE,
      project_id              BIGINT NOT NULL REFERENCES projects(id),
      partner_category        VARCHAR(20) NOT NULL DEFAULT 'any',
      slab_period             VARCHAR(20) NOT NULL DEFAULT 'monthly',
      slab_calculation_type   VARCHAR(20) NOT NULL DEFAULT 'all_units',
      commission_base         VARCHAR(20) NOT NULL DEFAULT 'agreement_value',
      effective_from          DATE NOT NULL,
      effective_to            DATE,
      is_active               BOOLEAN NOT NULL DEFAULT TRUE,
      promotional_offer       JSONB,
      created_by              BIGINT REFERENCES users(id),
      approved_by             BIGINT REFERENCES users(id),
      created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_commission_rules_project ON commission_rules(project_id);
    CREATE INDEX idx_commission_rules_active  ON commission_rules(is_active);

    CREATE TABLE commission_slabs (
      id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      commission_rule_id  BIGINT NOT NULL REFERENCES commission_rules(id) ON DELETE CASCADE,
      min_units           INT NOT NULL,
      max_units           INT,
      rate_percent        DECIMAL(5,2) NOT NULL,
      bonus_amount        DECIMAL(15,2) DEFAULT 0,
      bonus_type          VARCHAR(20),
      created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_commission_slabs_rule ON commission_slabs(commission_rule_id);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('commission_slabs');
  await knex.schema.dropTableIfExists('commission_rules');
}
