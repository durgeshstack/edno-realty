import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS project_configurations (
      id                              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      project_id                      BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      variant_name                    VARCHAR(150) NOT NULL,
      unit_type                       VARCHAR(80),
      total_units                     INT NOT NULL DEFAULT 1 CHECK (total_units >= 0),
      available_units                 INT NOT NULL DEFAULT 1 CHECK (available_units >= 0),
      area_min_sqft                   NUMERIC(10,2),
      area_max_sqft                   NUMERIC(10,2),
      price_min                       NUMERIC(15,2),
      price_max                       NUMERIC(15,2),
      reference_doc_url               TEXT,
      reference_doc_name              VARCHAR(255),
      video_link                      TEXT,
      builder_commission_percent      NUMERIC(5,2),
      builder_commission_flat_amount  NUMERIC(12,2),
      partner_commission_percent      NUMERIC(5,2),
      partner_commission_flat_amount  NUMERIC(12,2),
      sort_order                      INT NOT NULL DEFAULT 0,
      created_by                      BIGINT,
      updated_by                      BIGINT,
      created_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      deleted_at                      TIMESTAMPTZ
    );

    CREATE INDEX IF NOT EXISTS idx_project_configs_project ON project_configurations(project_id);

    ALTER TABLE units
      ADD COLUMN IF NOT EXISTS configuration_id BIGINT REFERENCES project_configurations(id) ON DELETE SET NULL;
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE units
      DROP COLUMN IF EXISTS configuration_id;

    DROP INDEX IF EXISTS idx_project_configs_project;
    DROP TABLE IF EXISTS project_configurations;
  `);
}
