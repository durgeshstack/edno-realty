import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE projects
      ADD COLUMN IF NOT EXISTS billing_model VARCHAR(20) NOT NULL DEFAULT 'commission',
      ADD COLUMN IF NOT EXISTS lead_price NUMERIC(12,2);

    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_projects_billing_model'
      ) THEN
        ALTER TABLE projects
          ADD CONSTRAINT chk_projects_billing_model
          CHECK (billing_model IN ('commission', 'lead_sale'));
      END IF;
    END $$;

    CREATE TABLE IF NOT EXISTS builder_lead_sales (
      id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      builder_id          BIGINT NOT NULL REFERENCES builders(id) ON DELETE RESTRICT,
      project_id          BIGINT NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
      lead_id             BIGINT NOT NULL REFERENCES leads(id) ON DELETE RESTRICT,
      unit_price_snapshot NUMERIC(12,2) NOT NULL CHECK (unit_price_snapshot >= 0),
      status              VARCHAR(20) NOT NULL DEFAULT 'pending'
                            CHECK (status IN ('pending', 'partial', 'received', 'credited', 'disputed')),
      received_amount     NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (received_amount >= 0),
      tds_deducted        NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (tds_deducted >= 0),
      received_date       DATE,
      payment_mode        VARCHAR(30),
      payment_reference   VARCHAR(120),
      delivered_by        BIGINT REFERENCES users(id) ON DELETE SET NULL,
      delivered_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      notes               TEXT,
      created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT uq_builder_lead_sales_lead_id UNIQUE (lead_id)
    );

    CREATE INDEX IF NOT EXISTS idx_builder_lead_sales_builder_id ON builder_lead_sales(builder_id);
    CREATE INDEX IF NOT EXISTS idx_builder_lead_sales_project_id ON builder_lead_sales(project_id);
    CREATE INDEX IF NOT EXISTS idx_builder_lead_sales_status ON builder_lead_sales(status);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    DROP INDEX IF EXISTS idx_builder_lead_sales_status;
    DROP INDEX IF EXISTS idx_builder_lead_sales_project_id;
    DROP INDEX IF EXISTS idx_builder_lead_sales_builder_id;
    DROP TABLE IF EXISTS builder_lead_sales;

    ALTER TABLE projects
      DROP CONSTRAINT IF EXISTS chk_projects_billing_model,
      DROP COLUMN IF EXISTS lead_price,
      DROP COLUMN IF EXISTS billing_model;
  `);
}
