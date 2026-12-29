import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE projects
      ADD COLUMN IF NOT EXISTS key_highlights JSONB NOT NULL DEFAULT '[]'::jsonb;
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE projects
      DROP COLUMN IF EXISTS key_highlights;
  `);
}
