import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE projects (
      id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      project_code        VARCHAR(30) NOT NULL UNIQUE,
      builder_id          BIGINT NOT NULL REFERENCES builders(id),
      city_id             BIGINT NOT NULL REFERENCES cities(id),
      name                VARCHAR(200) NOT NULL,
      description         TEXT,
      project_type        VARCHAR(20) NOT NULL,
      location            TEXT,
      rera_number         VARCHAR(50),
      status              VARCHAR(20) NOT NULL DEFAULT 'draft',
      created_by          BIGINT REFERENCES users(id),
      approved_by         BIGINT REFERENCES users(id),
      approved_at         TIMESTAMPTZ,
      rejection_reason    TEXT,
      created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      deleted_at          TIMESTAMPTZ
    );

    CREATE INDEX idx_projects_builder ON projects(builder_id);
    CREATE INDEX idx_projects_city    ON projects(city_id);
    CREATE INDEX idx_projects_status  ON projects(status);

    CREATE TABLE project_media (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      project_id      BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      media_type      VARCHAR(30) NOT NULL,
      url             TEXT NOT NULL,
      sort_order      INT NOT NULL DEFAULT 0,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_project_media_project ON project_media(project_id);

    CREATE TABLE units (
      id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      unit_code           VARCHAR(30) NOT NULL UNIQUE,
      project_id          BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      unit_number         VARCHAR(50) NOT NULL,
      floor               VARCHAR(20),
      unit_type           VARCHAR(50),
      area_sqft           DECIMAL(10,2),
      price               DECIMAL(15,2),
      status              VARCHAR(20) NOT NULL DEFAULT 'available',
      last_verified_at    TIMESTAMPTZ,
      verified_by         BIGINT REFERENCES users(id),
      updated_by          BIGINT REFERENCES users(id),
      created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (project_id, unit_number)
    );

    CREATE INDEX idx_units_project ON units(project_id);
    CREATE INDEX idx_units_status  ON units(status);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('units');
  await knex.schema.dropTableIfExists('project_media');
  await knex.schema.dropTableIfExists('projects');
}
