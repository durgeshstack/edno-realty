import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE lead_assignments
    ALTER COLUMN assignment_type TYPE VARCHAR(50);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE lead_assignments
    ALTER COLUMN assignment_type TYPE VARCHAR(20);
  `);
}
