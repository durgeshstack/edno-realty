import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS project_faqs (
      id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      project_id       BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      city_id          BIGINT NOT NULL REFERENCES cities(id) ON DELETE CASCADE,
      builder_id       BIGINT NOT NULL REFERENCES builders(id) ON DELETE CASCADE,
      customer_id      BIGINT REFERENCES customers(id) ON DELETE SET NULL,
      asker_name       VARCHAR(120) NOT NULL,
      asker_email      VARCHAR(160) NOT NULL,
      asker_mobile     VARCHAR(20),
      question         TEXT NOT NULL,
      answer           TEXT,
      answered_by_type VARCHAR(30)
                         CHECK (answered_by_type IN ('builder', 'city_admin', 'super_admin')),
      answered_by_id   BIGINT,
      answered_by_name VARCHAR(160),
      answered_at      TIMESTAMPTZ,
      status           VARCHAR(20) NOT NULL DEFAULT 'pending'
                         CHECK (status IN ('pending', 'answered', 'hidden')),
      is_public        BOOLEAN NOT NULL DEFAULT TRUE,
      created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_project_faqs_public
      ON project_faqs (project_id, status, is_public, created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_project_faqs_builder
      ON project_faqs (builder_id, status, created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_project_faqs_city
      ON project_faqs (city_id, status, created_at DESC);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`DROP TABLE IF EXISTS project_faqs;`);
}
