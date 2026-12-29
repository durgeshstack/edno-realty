import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE project_configurations
      ADD COLUMN IF NOT EXISTS super_builtup_area_sqft NUMERIC(10,2),
      ADD COLUMN IF NOT EXISTS carpet_area_sqft        NUMERIC(10,2),
      ADD COLUMN IF NOT EXISTS total_price             NUMERIC(15,2);

    UPDATE project_configurations
    SET
      super_builtup_area_sqft = COALESCE(super_builtup_area_sqft, area_max_sqft, area_min_sqft),
      carpet_area_sqft        = COALESCE(carpet_area_sqft, area_min_sqft),
      total_price             = COALESCE(total_price, price_min, price_max);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE project_configurations
      DROP COLUMN IF EXISTS total_price,
      DROP COLUMN IF EXISTS carpet_area_sqft,
      DROP COLUMN IF EXISTS super_builtup_area_sqft;
  `);
}
