import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS festival_posters (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      title           VARCHAR(150) NOT NULL,
      subtitle        TEXT,
      image_file_id   VARCHAR(120),
      image_url       TEXT,
      cta_label       VARCHAR(60),
      cta_url         TEXT,
      display_type    VARCHAR(20) NOT NULL DEFAULT 'modal'
                        CHECK (display_type IN ('modal', 'banner', 'both')),
      is_active       BOOLEAN NOT NULL DEFAULT FALSE,
      starts_at       TIMESTAMPTZ,
      ends_at         TIMESTAMPTZ,
      created_by      BIGINT REFERENCES users(id) ON DELETE SET NULL,
      updated_by      BIGINT REFERENCES users(id) ON DELETE SET NULL,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      deleted_at      TIMESTAMPTZ
    );

    CREATE INDEX IF NOT EXISTS idx_festival_posters_active
      ON festival_posters (is_active, deleted_at)
      WHERE deleted_at IS NULL;

    CREATE UNIQUE INDEX IF NOT EXISTS uq_festival_posters_single_active
      ON festival_posters (is_active)
      WHERE is_active = TRUE AND deleted_at IS NULL;
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    DROP TABLE IF EXISTS festival_posters;
  `);
}
