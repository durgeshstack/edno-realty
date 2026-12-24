import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE unit_change_requests
      DROP CONSTRAINT IF EXISTS unit_change_requests_status_check;

    ALTER TABLE unit_change_requests
      ADD CONSTRAINT unit_change_requests_status_check
      CHECK (status IN ('pending', 'verified', 'rejected', 'superseded', 'cancelled'));

    ALTER TABLE unit_change_requests
      ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS cancelled_by VARCHAR(150),
      ADD COLUMN IF NOT EXISTS notes TEXT;
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE unit_change_requests
      DROP COLUMN IF EXISTS cancelled_at,
      DROP COLUMN IF EXISTS cancelled_by,
      DROP COLUMN IF EXISTS notes;

    ALTER TABLE unit_change_requests
      DROP CONSTRAINT IF EXISTS unit_change_requests_status_check;

    ALTER TABLE unit_change_requests
      ADD CONSTRAINT unit_change_requests_status_check
      CHECK (status IN ('pending', 'verified', 'rejected', 'superseded'));
  `);
}
