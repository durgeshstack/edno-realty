import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE permissions (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      module          VARCHAR(50) NOT NULL,
      action          VARCHAR(50) NOT NULL,
      description     TEXT,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (module, action)
    );
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('permissions');
}
