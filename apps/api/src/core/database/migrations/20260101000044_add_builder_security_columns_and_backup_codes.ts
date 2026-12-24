import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE builders
      ADD COLUMN IF NOT EXISTS twofa_secret VARCHAR(255);

    ALTER TABLE builder_sessions
      ADD COLUMN IF NOT EXISTS device_type VARCHAR(30),
      ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMPTZ;

    CREATE TABLE IF NOT EXISTS builder_backup_codes (
      id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      builder_id  BIGINT NOT NULL REFERENCES builders(id) ON DELETE CASCADE,
      code_hash   VARCHAR(255) NOT NULL,
      used_at     TIMESTAMPTZ,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_builder_backup_codes_builder
      ON builder_backup_codes(builder_id);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    DROP TABLE IF EXISTS builder_backup_codes;

    ALTER TABLE builder_sessions
      DROP COLUMN IF EXISTS last_active_at,
      DROP COLUMN IF EXISTS device_type;

    ALTER TABLE builders
      DROP COLUMN IF EXISTS twofa_secret;
  `);
}
