import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE projects
      ADD COLUMN IF NOT EXISTS partner_commission_percent NUMERIC(5,2);

    ALTER TABLE units
      ADD COLUMN IF NOT EXISTS partner_commission_percent     NUMERIC(5,2),
      ADD COLUMN IF NOT EXISTS partner_commission_flat_amount NUMERIC(12,2);

    ALTER TABLE partner_commissions
      ALTER COLUMN commission_rule_id DROP NOT NULL;

    ALTER TABLE partner_commissions
      ADD COLUMN IF NOT EXISTS commission_source VARCHAR(30) NOT NULL DEFAULT 'project_default';
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE partner_commissions
      DROP COLUMN IF EXISTS commission_source;

    ALTER TABLE units
      DROP COLUMN IF EXISTS partner_commission_flat_amount,
      DROP COLUMN IF EXISTS partner_commission_percent;

    ALTER TABLE projects
      DROP COLUMN IF EXISTS partner_commission_percent;
  `);
}
