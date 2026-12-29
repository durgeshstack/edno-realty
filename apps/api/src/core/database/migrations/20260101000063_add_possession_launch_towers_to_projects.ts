import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE projects
      ADD COLUMN IF NOT EXISTS possession_date DATE,
      ADD COLUMN IF NOT EXISTS launch_date     DATE,
      ADD COLUMN IF NOT EXISTS total_towers    INT CHECK (total_towers IS NULL OR total_towers > 0);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE projects
      DROP COLUMN IF EXISTS total_towers,
      DROP COLUMN IF EXISTS launch_date,
      DROP COLUMN IF EXISTS possession_date;
  `);
}
