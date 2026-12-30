import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS advertisements (
      id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      title            VARCHAR(180) NOT NULL,
      subtitle         TEXT,
      ad_type          VARCHAR(20) NOT NULL DEFAULT 'carousel'
                         CHECK (ad_type IN ('carousel', 'video')),
      builder_id       BIGINT REFERENCES builders(id) ON DELETE SET NULL,
      project_id       BIGINT REFERENCES projects(id) ON DELETE SET NULL,
      city_id          BIGINT REFERENCES cities(id) ON DELETE SET NULL,
      cta_label        VARCHAR(60),
      cta_url          TEXT,
      video_url        TEXT,
      video_poster_url TEXT,
      status           VARCHAR(30) NOT NULL DEFAULT 'draft'
                         CHECK (status IN ('draft', 'pending_approval', 'approved', 'rejected')),
      rejection_reason TEXT,
      is_active        BOOLEAN NOT NULL DEFAULT TRUE,
      priority         INT NOT NULL DEFAULT 0,
      starts_at        TIMESTAMPTZ,
      ends_at          TIMESTAMPTZ,
      created_by       BIGINT REFERENCES users(id) ON DELETE SET NULL,
      approved_by      BIGINT REFERENCES users(id) ON DELETE SET NULL,
      approved_at      TIMESTAMPTZ,
      created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS advertisement_slides (
      id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      advertisement_id BIGINT NOT NULL REFERENCES advertisements(id) ON DELETE CASCADE,
      image_url        TEXT NOT NULL,
      caption          VARCHAR(200),
      cta_label        VARCHAR(60),
      cta_url          TEXT,
      sort_order       INT NOT NULL DEFAULT 0,
      created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_advertisements_active_public
      ON advertisements (status, is_active, city_id, priority DESC, updated_at DESC);

    CREATE INDEX IF NOT EXISTS idx_advertisements_builder
      ON advertisements (builder_id, status, updated_at DESC);

    CREATE INDEX IF NOT EXISTS idx_advertisement_slides_ad_order
      ON advertisement_slides (advertisement_id, sort_order ASC, id ASC);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    DROP TABLE IF EXISTS advertisement_slides;
    DROP TABLE IF EXISTS advertisements;
  `);
}
