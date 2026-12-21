import type { Knex } from 'knex';

/**
 * Migration 32: Add slug & soft-delete support (deleted_at) to cities table.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE cities
      ADD COLUMN IF NOT EXISTS slug VARCHAR(120),
      ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

    UPDATE cities
    SET slug = LOWER(REGEXP_REPLACE(TRIM(name), '[^a-zA-Z0-9]+', '-', 'g'))
    WHERE slug IS NULL;

    CREATE INDEX IF NOT EXISTS idx_cities_deleted_at ON cities(deleted_at);
    CREATE INDEX IF NOT EXISTS idx_cities_slug ON cities(slug);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    DROP INDEX IF EXISTS idx_cities_slug;
    DROP INDEX IF EXISTS idx_cities_deleted_at;
    ALTER TABLE cities
      DROP COLUMN IF EXISTS deleted_at,
      DROP COLUMN IF EXISTS slug;
  `);
}
