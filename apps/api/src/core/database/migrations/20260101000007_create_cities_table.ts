import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE cities (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      state_id        BIGINT NOT NULL REFERENCES states(id),
      name            VARCHAR(100) NOT NULL,
      status          VARCHAR(20) NOT NULL DEFAULT 'active',
      -- FK columns added in Phase 4
      city_admin_id   BIGINT,
      created_by      BIGINT,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (name, state_id)
    );

    CREATE INDEX idx_cities_state  ON cities(state_id);
    CREATE INDEX idx_cities_status ON cities(status);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('cities');
}
