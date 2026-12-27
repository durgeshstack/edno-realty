import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS user_cities (
      id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      city_id     BIGINT NOT NULL REFERENCES cities(id) ON DELETE CASCADE,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT uq_user_cities_user_city UNIQUE (user_id, city_id)
    );

    CREATE INDEX IF NOT EXISTS idx_user_cities_user_id ON user_cities(user_id);
    CREATE INDEX IF NOT EXISTS idx_user_cities_city_id ON user_cities(city_id);

    INSERT INTO user_cities (user_id, city_id)
    SELECT id, city_id
    FROM users
    WHERE role_slug IN ('call_center_manager', 'call_center_executive')
      AND city_id IS NOT NULL
    ON CONFLICT (user_id, city_id) DO NOTHING;
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    DROP INDEX IF EXISTS idx_user_cities_city_id;
    DROP INDEX IF EXISTS idx_user_cities_user_id;
    DROP TABLE IF EXISTS user_cities;
  `);
}
