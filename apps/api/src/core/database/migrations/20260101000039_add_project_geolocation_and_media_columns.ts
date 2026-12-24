import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE projects
      ADD COLUMN IF NOT EXISTS latitude DECIMAL(10, 8),
      ADD COLUMN IF NOT EXISTS longitude DECIMAL(11, 8),
      ADD COLUMN IF NOT EXISTS place_id VARCHAR(255),
      ADD COLUMN IF NOT EXISTS total_floors INT,
      ADD COLUMN IF NOT EXISTS amenities TEXT,
      ADD COLUMN IF NOT EXISTS parking VARCHAR(100);

    CREATE INDEX IF NOT EXISTS idx_projects_lat_lng
      ON projects (latitude, longitude)
      WHERE status = 'published' AND deleted_at IS NULL;

    ALTER TABLE project_media
      ADD COLUMN IF NOT EXISTS is_primary BOOLEAN NOT NULL DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS file_id UUID,
      ADD COLUMN IF NOT EXISTS file_size_bytes BIGINT,
      ADD COLUMN IF NOT EXISTS mime_type VARCHAR(100),
      ADD COLUMN IF NOT EXISTS uploaded_by BIGINT;
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    DROP INDEX IF EXISTS idx_projects_lat_lng;

    ALTER TABLE projects
      DROP COLUMN IF EXISTS latitude,
      DROP COLUMN IF EXISTS longitude,
      DROP COLUMN IF EXISTS place_id,
      DROP COLUMN IF EXISTS total_floors,
      DROP COLUMN IF EXISTS amenities,
      DROP COLUMN IF EXISTS parking;

    ALTER TABLE project_media
      DROP COLUMN IF EXISTS is_primary,
      DROP COLUMN IF EXISTS file_id,
      DROP COLUMN IF EXISTS file_size_bytes,
      DROP COLUMN IF EXISTS mime_type,
      DROP COLUMN IF EXISTS uploaded_by;
  `);
}
