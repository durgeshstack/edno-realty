import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE bookings
      DROP CONSTRAINT IF EXISTS bookings_builder_confirmed_by_fkey;

    ALTER TABLE bookings
      ADD COLUMN IF NOT EXISTS builder_notes TEXT,
      ADD COLUMN IF NOT EXISTS builder_rejected_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS builder_rejected_by BIGINT,
      ADD COLUMN IF NOT EXISTS crm_rejected_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS crm_rejected_by BIGINT;

    ALTER TABLE booking_status_history
      DROP CONSTRAINT IF EXISTS booking_status_history_changed_by_fkey;

    ALTER TABLE booking_status_history
      ADD COLUMN IF NOT EXISTS actor_type VARCHAR(30) NOT NULL DEFAULT 'company',
      ADD COLUMN IF NOT EXISTS actor_name VARCHAR(150);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE booking_status_history
      DROP COLUMN IF EXISTS actor_type,
      DROP COLUMN IF EXISTS actor_name;

    ALTER TABLE bookings
      DROP COLUMN IF EXISTS builder_notes,
      DROP COLUMN IF EXISTS builder_rejected_at,
      DROP COLUMN IF EXISTS builder_rejected_by,
      DROP COLUMN IF EXISTS crm_rejected_at,
      DROP COLUMN IF EXISTS crm_rejected_by;
  `);
}
