import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS review_invitations (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      token           VARCHAR(96) NOT NULL UNIQUE,
      source_type     VARCHAR(20) NOT NULL
                        CHECK (source_type IN ('booking', 'site_visit')),
      source_id       BIGINT NOT NULL,
      project_id      BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      builder_id      BIGINT NOT NULL REFERENCES builders(id) ON DELETE CASCADE,
      city_id         BIGINT NOT NULL REFERENCES cities(id) ON DELETE CASCADE,
      reviewer_type   VARCHAR(20) NOT NULL
                        CHECK (reviewer_type IN ('customer', 'partner')),
      reviewer_id     BIGINT,
      reviewer_name   VARCHAR(120) NOT NULL,
      reviewer_email  VARCHAR(160),
      reviewer_mobile VARCHAR(20),
      email_sent_at   TIMESTAMPTZ,
      whatsapp_sent_at TIMESTAMPTZ,
      used_at         TIMESTAMPTZ,
      expires_at      TIMESTAMPTZ NOT NULL,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (source_type, source_id, reviewer_type)
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      invitation_id     BIGINT NOT NULL UNIQUE REFERENCES review_invitations(id) ON DELETE CASCADE,
      project_id        BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      builder_id        BIGINT NOT NULL REFERENCES builders(id) ON DELETE CASCADE,
      city_id           BIGINT NOT NULL REFERENCES cities(id) ON DELETE CASCADE,
      reviewer_type     VARCHAR(20) NOT NULL
                          CHECK (reviewer_type IN ('customer', 'partner')),
      reviewer_id       BIGINT,
      reviewer_name     VARCHAR(120) NOT NULL,
      source_type       VARCHAR(20) NOT NULL
                          CHECK (source_type IN ('booking', 'site_visit')),
      project_rating    SMALLINT NOT NULL CHECK (project_rating BETWEEN 1 AND 5),
      amenities_rating  SMALLINT NOT NULL CHECK (amenities_rating BETWEEN 1 AND 5),
      builder_rating    SMALLINT NOT NULL CHECK (builder_rating BETWEEN 1 AND 5),
      service_rating    SMALLINT NOT NULL CHECK (service_rating BETWEEN 1 AND 5),
      comment           TEXT,
      is_verified_visit BOOLEAN NOT NULL DEFAULT TRUE,
      status            VARCHAR(20) NOT NULL DEFAULT 'published'
                          CHECK (status IN ('published', 'hidden')),
      created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_reviews_project_status
      ON reviews (project_id, status, created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_reviews_builder_status
      ON reviews (builder_id, status, created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_reviews_city_status
      ON reviews (city_id, status, created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_review_invitations_token
      ON review_invitations (token);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    DROP TABLE IF EXISTS reviews;
    DROP TABLE IF EXISTS review_invitations;
  `);
}
