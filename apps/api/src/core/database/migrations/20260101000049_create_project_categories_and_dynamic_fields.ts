import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // 1. Master tables
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS project_categories (
      id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      code        VARCHAR(30) NOT NULL UNIQUE,
      name        VARCHAR(100) NOT NULL,
      is_active   BOOLEAN NOT NULL DEFAULT TRUE,
      sort_order  INT NOT NULL DEFAULT 0,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS project_sub_categories (
      id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      category_id   BIGINT NOT NULL REFERENCES project_categories(id) ON DELETE CASCADE,
      code          VARCHAR(60) NOT NULL,
      name          VARCHAR(120) NOT NULL,
      field_config  JSONB NOT NULL DEFAULT '{"visible":["total_floors","parking","amenities"],"required":[]}'::jsonb,
      is_active     BOOLEAN NOT NULL DEFAULT TRUE,
      sort_order    INT NOT NULL DEFAULT 0,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (category_id, code)
    );
  `);

  // 2. Junction tables
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS project_category_map (
      project_id   BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      category_id  BIGINT NOT NULL REFERENCES project_categories(id) ON DELETE CASCADE,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (project_id, category_id)
    );

    CREATE TABLE IF NOT EXISTS project_sub_category_map (
      project_id       BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      sub_category_id  BIGINT NOT NULL REFERENCES project_sub_categories(id) ON DELETE CASCADE,
      created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (project_id, sub_category_id)
    );

    CREATE INDEX IF NOT EXISTS idx_pcm_category      ON project_category_map(category_id);
    CREATE INDEX IF NOT EXISTS idx_pscm_sub_category ON project_sub_category_map(sub_category_id);
  `);

  // 3. Dynamic attributes & unit overrides
  await knex.raw(`
    ALTER TABLE projects
      ADD COLUMN IF NOT EXISTS attributes JSONB NOT NULL DEFAULT '{}'::jsonb;

    ALTER TABLE units
      ADD COLUMN IF NOT EXISTS attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
      ADD COLUMN IF NOT EXISTS category_id BIGINT REFERENCES project_categories(id),
      ADD COLUMN IF NOT EXISTS sub_category_id BIGINT REFERENCES project_sub_categories(id);

    CREATE INDEX IF NOT EXISTS idx_projects_attributes_gin ON projects USING GIN (attributes);
    CREATE INDEX IF NOT EXISTS idx_units_category          ON units(category_id);
    CREATE INDEX IF NOT EXISTS idx_units_sub_category      ON units(sub_category_id);
  `);

  // 4. City geo-bounds columns
  await knex.raw(`
    ALTER TABLE cities
      ADD COLUMN IF NOT EXISTS center_lat DECIMAL(10,7),
      ADD COLUMN IF NOT EXISTS center_lng DECIMAL(10,7),
      ADD COLUMN IF NOT EXISTS radius_km  INT NOT NULL DEFAULT 100;

    UPDATE cities SET center_lat = 26.9124, center_lng = 75.7873, radius_km = 100
      WHERE LOWER(name) = 'jaipur' AND center_lat IS NULL;
    UPDATE cities SET center_lat = 26.8467, center_lng = 80.9462, radius_km = 100
      WHERE LOWER(name) = 'lucknow' AND center_lat IS NULL;
    UPDATE cities SET center_lat = 27.1333, center_lng = 81.9667, radius_km = 100
      WHERE LOWER(name) = 'gonda' AND center_lat IS NULL;
  `);

  // 5. Seed 3 categories & 16 sub-categories with complete field_config
  await knex.raw(`
    INSERT INTO project_categories (code, name, sort_order) VALUES
      ('RESIDENTIAL', 'Residential', 1),
      ('COMMERCIAL',  'Commercial',  2),
      ('INDUSTRIAL',  'Industrial',  3)
    ON CONFLICT (code) DO NOTHING;

    INSERT INTO project_sub_categories (category_id, code, name, sort_order, field_config)
    SELECT c.id, v.code, v.name, v.sort_order, v.field_config::jsonb
    FROM project_categories c
    JOIN (VALUES
      ('APARTMENT',               'Apartment',                 1, '{"visible":["total_floors","parking","amenities"],"required":["total_floors","parking"]}'),
      ('VILLA_INDEPENDENT_HOUSE', 'Villa & Independent House', 2, '{"visible":["total_floors","parking","amenities","dimensions"],"required":["parking"]}'),
      ('PLOT',                    'Plot',                      3, '{"visible":["amenities","dimensions","road_width_ft"],"required":["dimensions"]}'),
      ('PENTHOUSE',               'Penthouse',                 4, '{"visible":["total_floors","parking","amenities"],"required":["total_floors"]}')
    ) AS v(code, name, sort_order, field_config) ON TRUE
    WHERE c.code = 'RESIDENTIAL'
    ON CONFLICT (category_id, code) DO UPDATE
    SET name = EXCLUDED.name, sort_order = EXCLUDED.sort_order, field_config = EXCLUDED.field_config;

    INSERT INTO project_sub_categories (category_id, code, name, sort_order, field_config)
    SELECT c.id, v.code, v.name, v.sort_order, v.field_config::jsonb
    FROM project_categories c
    JOIN (VALUES
      ('OFFICE',          'Office',          1, '{"visible":["total_floors","parking","amenities"],"required":["total_floors","parking"]}'),
      ('SHOP',            'Shop',            2, '{"visible":["total_floors","parking","amenities"],"required":["total_floors"]}'),
      ('SHOWROOM',        'Showroom',        3, '{"visible":["total_floors","parking","amenities"],"required":["total_floors","parking"]}'),
      ('MALL',            'Mall',            4, '{"visible":["total_floors","parking","amenities"],"required":["total_floors","parking"]}'),
      ('WAREHOUSE',       'Warehouse',       5, '{"visible":["parking","amenities","power_kva"],"required":["parking"]}'),
      ('HOSPITALITY',     'Hospitality',     6, '{"visible":["total_floors","parking","amenities"],"required":["total_floors","parking"]}'),
      ('INSTITUTIONAL',   'Institutional',   7, '{"visible":["total_floors","parking","amenities"],"required":["total_floors","parking"]}'),
      ('COMMERCIAL_PLOT', 'Commercial Plot', 8, '{"visible":["amenities","dimensions","road_width_ft"],"required":["dimensions"]}')
    ) AS v(code, name, sort_order, field_config) ON TRUE
    WHERE c.code = 'COMMERCIAL'
    ON CONFLICT (category_id, code) DO UPDATE
    SET name = EXCLUDED.name, sort_order = EXCLUDED.sort_order, field_config = EXCLUDED.field_config;

    INSERT INTO project_sub_categories (category_id, code, name, sort_order, field_config)
    SELECT c.id, v.code, v.name, v.sort_order, v.field_config::jsonb
    FROM project_categories c
    JOIN (VALUES
      ('FACTORY',         'Factory',         1, '{"visible":["total_floors","parking","amenities","power_kva"],"required":["power_kva"]}'),
      ('INDUSTRIAL_SHED', 'Industrial Shed', 2, '{"visible":["parking","amenities","power_kva"],"required":["power_kva"]}'),
      ('INDUSTRIAL_PLOT', 'Industrial Plot', 3, '{"visible":["amenities","dimensions","road_width_ft","power_kva"],"required":["dimensions"]}'),
      ('LOGISTICS_PARK',  'Logistics Park',  4, '{"visible":["parking","amenities","road_width_ft"],"required":["parking"]}')
    ) AS v(code, name, sort_order, field_config) ON TRUE
    WHERE c.code = 'INDUSTRIAL'
    ON CONFLICT (category_id, code) DO UPDATE
    SET name = EXCLUDED.name, sort_order = EXCLUDED.sort_order, field_config = EXCLUDED.field_config;
  `);

  // 6. Backfill existing projects.project_type (keeps legacy column until verified)
  await knex.raw(`
    INSERT INTO project_category_map (project_id, category_id)
    SELECT p.id, c.id
    FROM projects p
    JOIN project_categories c ON UPPER(c.code) = UPPER(p.project_type)
    WHERE p.project_type IS NOT NULL
    ON CONFLICT DO NOTHING;

    INSERT INTO project_sub_category_map (project_id, sub_category_id)
    SELECT p.id, sc.id
    FROM projects p
    JOIN project_categories c ON UPPER(c.code) = UPPER(p.project_type)
    JOIN project_sub_categories sc ON sc.category_id = c.id AND sc.code = 'APARTMENT'
    WHERE UPPER(p.project_type) = 'RESIDENTIAL'
    ON CONFLICT DO NOTHING;
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    DROP INDEX IF EXISTS idx_units_sub_category;
    DROP INDEX IF EXISTS idx_units_category;
    DROP INDEX IF EXISTS idx_projects_attributes_gin;
    ALTER TABLE units
      DROP COLUMN IF EXISTS sub_category_id,
      DROP COLUMN IF EXISTS category_id,
      DROP COLUMN IF EXISTS attributes;
    ALTER TABLE projects
      DROP COLUMN IF EXISTS attributes;
    ALTER TABLE cities
      DROP COLUMN IF EXISTS radius_km,
      DROP COLUMN IF EXISTS center_lng,
      DROP COLUMN IF EXISTS center_lat;
    DROP TABLE IF EXISTS project_sub_category_map;
    DROP TABLE IF EXISTS project_category_map;
    DROP TABLE IF EXISTS project_sub_categories;
    DROP TABLE IF EXISTS project_categories;
  `);
}
