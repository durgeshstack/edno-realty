import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE role_permissions (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      role_id         BIGINT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
      permission_id   BIGINT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (role_id, permission_id)
    );

    CREATE INDEX idx_role_permissions_role ON role_permissions(role_id);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('role_permissions');
}
