import type { Knex } from 'knex';

const DEFAULT_COLLECTIONS = [
  {
    slug: 'edno-select',
    name: 'Edno Select',
    description: 'Handpicked high-value projects.',
    sort_order: 1,
  },
  {
    slug: 'spotlight',
    name: 'Spotlight',
    description: 'Priority-promoted listings at the top of home/search.',
    sort_order: 2,
  },
  {
    slug: 'high-demand',
    name: 'High Demand',
    description: 'Hot projects seeing strong buyer inquiries.',
    sort_order: 3,
  },
  {
    slug: 'edno-originals',
    name: 'Edno Originals',
    description: 'Exclusive mandates marketed only through Edno Realty.',
    sort_order: 4,
  },
  {
    slug: 'prime-verdict',
    name: 'Prime Verdict',
    description: 'Best-in-class construction, location, or ROI.',
    sort_order: 5,
  },
  {
    slug: 'first-look',
    name: 'First Look',
    description: 'Newly launched & pre-launch opportunities.',
    sort_order: 6,
  },
];

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS curated_collections (
      id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      slug        VARCHAR(60) NOT NULL UNIQUE,
      name        VARCHAR(80) NOT NULL,
      description TEXT NOT NULL,
      sort_order  INT NOT NULL DEFAULT 0,
      is_active   BOOLEAN NOT NULL DEFAULT TRUE,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS curated_collection_projects (
      id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      collection_id BIGINT NOT NULL REFERENCES curated_collections(id) ON DELETE CASCADE,
      city_id       BIGINT NOT NULL REFERENCES cities(id) ON DELETE CASCADE,
      project_id    BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      display_order INT NOT NULL DEFAULT 0,
      is_active     BOOLEAN NOT NULL DEFAULT TRUE,
      assigned_by   BIGINT,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT uq_curated_collection_city_project UNIQUE (collection_id, city_id, project_id)
    );

    CREATE INDEX IF NOT EXISTS idx_curated_cp_city_collection_order
      ON curated_collection_projects (city_id, collection_id, display_order);
  `);

  for (const col of DEFAULT_COLLECTIONS) {
    await knex('curated_collections')
      .insert(col)
      .onConflict('slug')
      .ignore();
  }
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    DROP INDEX IF EXISTS idx_curated_cp_city_collection_order;
    DROP TABLE IF EXISTS curated_collection_projects;
    DROP TABLE IF EXISTS curated_collections;
  `);
}
