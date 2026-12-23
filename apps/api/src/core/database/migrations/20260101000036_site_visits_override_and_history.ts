import type { Knex } from 'knex';

/**
 * Migration 36: Add City Admin override tracking columns to site_visits
 * and create site_visit_status_history table (RESPONSIBILITY-CA-04).
 */
export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE site_visits
      ADD COLUMN IF NOT EXISTS cancelled_by BIGINT REFERENCES users(id),
      ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS cancellation_reason TEXT,
      ADD COLUMN IF NOT EXISTS reassigned_by BIGINT REFERENCES users(id),
      ADD COLUMN IF NOT EXISTS reassigned_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS reassignment_reason TEXT,
      ADD COLUMN IF NOT EXISTS rescheduled_by BIGINT REFERENCES users(id),
      ADD COLUMN IF NOT EXISTS rescheduled_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS reschedule_reason TEXT,
      ADD COLUMN IF NOT EXISTS reschedule_count INT NOT NULL DEFAULT 0;

    CREATE INDEX IF NOT EXISTS idx_sv_status ON site_visits(status);

    CREATE TABLE IF NOT EXISTS site_visit_status_history (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      site_visit_id   BIGINT NOT NULL REFERENCES site_visits(id) ON DELETE CASCADE,
      from_status     VARCHAR(20),
      to_status       VARCHAR(20) NOT NULL,
      changed_by      BIGINT REFERENCES users(id),
      notes           TEXT,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_svsh_sv ON site_visit_status_history(site_visit_id, created_at ASC);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    DROP TABLE IF EXISTS site_visit_status_history;

    DROP INDEX IF EXISTS idx_sv_status;

    ALTER TABLE site_visits
      DROP COLUMN IF EXISTS reschedule_count,
      DROP COLUMN IF EXISTS reschedule_reason,
      DROP COLUMN IF EXISTS rescheduled_at,
      DROP COLUMN IF EXISTS rescheduled_by,
      DROP COLUMN IF EXISTS reassignment_reason,
      DROP COLUMN IF EXISTS reassigned_at,
      DROP COLUMN IF EXISTS reassigned_by,
      DROP COLUMN IF EXISTS cancellation_reason,
      DROP COLUMN IF EXISTS cancelled_at,
      DROP COLUMN IF EXISTS cancelled_by;
  `);
}
