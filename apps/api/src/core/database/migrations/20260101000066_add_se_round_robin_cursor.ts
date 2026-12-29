import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE city_round_robin_cursors
      ADD COLUMN IF NOT EXISTS last_sales_executive_id BIGINT;
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE city_round_robin_cursors
      DROP COLUMN IF EXISTS last_sales_executive_id;
  `);
}
