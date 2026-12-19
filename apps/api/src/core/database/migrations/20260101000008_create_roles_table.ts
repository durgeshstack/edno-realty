import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE roles (
      id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      name                VARCHAR(50) NOT NULL,
      slug                VARCHAR(60) NOT NULL UNIQUE,
      description         TEXT,
      role_category       VARCHAR(20) NOT NULL,
      city_id             BIGINT REFERENCES cities(id),
      created_by          BIGINT,  -- FK added Phase 4
      created_by_type     VARCHAR(20) NOT NULL DEFAULT 'system',
      is_system           BOOLEAN NOT NULL DEFAULT FALSE,
      created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT chk_role_category CHECK (role_category IN ('external', 'internal')),
      CONSTRAINT chk_created_by_type CHECK (created_by_type IN ('system', 'super_admin', 'city_admin')),
      CONSTRAINT chk_external_no_city CHECK (role_category <> 'external' OR city_id IS NULL),
      CONSTRAINT chk_city_admin_role_unique UNIQUE (city_id, name, created_by_type)
    );

    CREATE INDEX idx_roles_category   ON roles(role_category);
    CREATE INDEX idx_roles_city       ON roles(city_id);
    CREATE INDEX idx_roles_created_by ON roles(created_by);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('roles');
}
