import type { Knex } from 'knex';

/**
 * Migration 33: Add roles.is_active, users invite metadata columns,
 * and idempotently ensure accountant/marketing system roles exist.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE roles
      ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS invite_sent_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS invite_expires_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS invite_completed_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS invite_resends INT NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS invite_token VARCHAR(128);

    INSERT INTO roles (name, slug, description, role_category, city_id, created_by_type, is_system, is_active)
    VALUES
      ('Accountant', 'accountant', 'Finance, invoices, commissions, and payout records', 'external', NULL, 'system', TRUE, TRUE),
      ('Marketing', 'marketing', 'Campaigns, lead analytics, and city insights', 'external', NULL, 'system', TRUE, TRUE)
    ON CONFLICT (slug) DO NOTHING;
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE users
      DROP COLUMN IF EXISTS invite_token,
      DROP COLUMN IF EXISTS invite_resends,
      DROP COLUMN IF EXISTS invite_completed_at,
      DROP COLUMN IF EXISTS invite_expires_at,
      DROP COLUMN IF EXISTS invite_sent_at;
    ALTER TABLE roles DROP COLUMN IF EXISTS is_active;
  `);
}
