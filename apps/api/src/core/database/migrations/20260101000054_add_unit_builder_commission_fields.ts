import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE units
      ADD COLUMN IF NOT EXISTS builder_commission_percent     NUMERIC(5,2),
      ADD COLUMN IF NOT EXISTS builder_commission_flat_amount NUMERIC(12,2);

    ALTER TABLE builder_commissions
      ADD COLUMN IF NOT EXISTS commission_source VARCHAR(30) NOT NULL DEFAULT 'project_default';
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE builder_commissions
      DROP COLUMN IF EXISTS commission_source;

    ALTER TABLE units
      DROP COLUMN IF EXISTS builder_commission_flat_amount,
      DROP COLUMN IF EXISTS builder_commission_percent;
  `);
}
