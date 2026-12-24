import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE builders
      ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE builders
      DROP COLUMN IF EXISTS password_changed_at;
  `);
}
