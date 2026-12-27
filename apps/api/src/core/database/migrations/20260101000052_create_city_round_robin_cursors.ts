import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS city_round_robin_cursors (
      city_id                 BIGINT PRIMARY KEY REFERENCES cities(id) ON DELETE CASCADE,
      last_assigned_user_id   BIGINT REFERENCES users(id) ON DELETE SET NULL,
      updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    DROP TABLE IF EXISTS city_round_robin_cursors;
  `);
}
