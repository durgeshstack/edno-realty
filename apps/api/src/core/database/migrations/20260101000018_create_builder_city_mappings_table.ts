import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE builder_city_mappings (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      builder_id      BIGINT NOT NULL REFERENCES builders(id) ON DELETE CASCADE,
      city_id         BIGINT NOT NULL REFERENCES cities(id),
      status          VARCHAR(20) NOT NULL DEFAULT 'active',
      created_by      BIGINT REFERENCES users(id),
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (builder_id, city_id)
    );

    CREATE INDEX idx_bcm_builder ON builder_city_mappings(builder_id);
    CREATE INDEX idx_bcm_city    ON builder_city_mappings(city_id);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('builder_city_mappings');
}
