import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE builder_sessions (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      builder_id      BIGINT NOT NULL REFERENCES builders(id) ON DELETE CASCADE,
      token_hash      VARCHAR(255) NOT NULL,
      ip_address      VARCHAR(45),
      user_agent      TEXT,
      expires_at      TIMESTAMPTZ NOT NULL,
      revoked_at      TIMESTAMPTZ,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_builder_sessions_builder ON builder_sessions(builder_id);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('builder_sessions');
}
