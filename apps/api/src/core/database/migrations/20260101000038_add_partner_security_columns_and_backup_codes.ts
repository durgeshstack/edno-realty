import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE partners
      ADD COLUMN IF NOT EXISTS twofa_secret VARCHAR(255),
      ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;

    ALTER TABLE partner_sessions
      ADD COLUMN IF NOT EXISTS device_type VARCHAR(30),
      ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMPTZ;

    CREATE TABLE IF NOT EXISTS partner_backup_codes (
      id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      partner_id  BIGINT NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
      code_hash   VARCHAR(255) NOT NULL,
      used_at     TIMESTAMPTZ,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_partner_backup_codes_partner
      ON partner_backup_codes(partner_id);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    DROP TABLE IF EXISTS partner_backup_codes;

    ALTER TABLE partner_sessions
      DROP COLUMN IF EXISTS last_active_at,
      DROP COLUMN IF EXISTS device_type;

    ALTER TABLE partners
      DROP COLUMN IF EXISTS password_changed_at,
      DROP COLUMN IF EXISTS twofa_secret;
  `);
}
