import type { Knex } from 'knex';

/**
 * Migration 45: CP-03 Customer Enquiry & Site Visit Request
 * - Adds 'requested' status support, requested_at, customer_notes, and visit_mode to site_visits
 * - Adds metadata (JSONB), token, and last_sent_at to otp_verifications
 */
export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE site_visits
      ADD COLUMN IF NOT EXISTS requested_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS customer_notes TEXT,
      ADD COLUMN IF NOT EXISTS visit_mode VARCHAR(30) DEFAULT 'in_person';

    ALTER TABLE site_visits
      DROP CONSTRAINT IF EXISTS chk_site_visits_status;

    ALTER TABLE site_visits
      ADD CONSTRAINT chk_site_visits_status
      CHECK (status IN ('requested', 'scheduled', 'completed', 'cancelled', 'no_show'));

    ALTER TABLE otp_verifications
      ADD COLUMN IF NOT EXISTS metadata JSONB,
      ADD COLUMN IF NOT EXISTS token VARCHAR(128),
      ADD COLUMN IF NOT EXISTS last_sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

    CREATE INDEX IF NOT EXISTS idx_otp_token_active
      ON otp_verifications(token)
      WHERE verified_at IS NULL AND token IS NOT NULL;

    CREATE INDEX IF NOT EXISTS idx_otp_metadata_lookup
      ON otp_verifications(identifier, purpose, expires_at)
      WHERE verified_at IS NULL;
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    DROP INDEX IF EXISTS idx_otp_metadata_lookup;
    DROP INDEX IF EXISTS idx_otp_token_active;

    ALTER TABLE otp_verifications
      DROP COLUMN IF EXISTS last_sent_at,
      DROP COLUMN IF EXISTS token,
      DROP COLUMN IF EXISTS metadata;

    ALTER TABLE site_visits
      DROP CONSTRAINT IF EXISTS chk_site_visits_status;

    ALTER TABLE site_visits
      DROP COLUMN IF EXISTS visit_mode,
      DROP COLUMN IF EXISTS customer_notes,
      DROP COLUMN IF EXISTS requested_at;
  `);
}
