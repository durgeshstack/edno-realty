import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE cities
      ADD CONSTRAINT fk_cities_city_admin
        FOREIGN KEY (city_admin_id) REFERENCES users(id),
      ADD CONSTRAINT fk_cities_created_by
        FOREIGN KEY (created_by) REFERENCES users(id);

    CREATE UNIQUE INDEX idx_city_admin_unique
      ON cities(city_admin_id)
      WHERE city_admin_id IS NOT NULL;

    ALTER TABLE roles
      ADD CONSTRAINT fk_roles_created_by
        FOREIGN KEY (created_by) REFERENCES users(id);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE roles
      DROP CONSTRAINT IF EXISTS fk_roles_created_by;

    DROP INDEX IF EXISTS idx_city_admin_unique;

    ALTER TABLE cities
      DROP CONSTRAINT IF EXISTS fk_cities_created_by,
      DROP CONSTRAINT IF EXISTS fk_cities_city_admin;
  `);
}
