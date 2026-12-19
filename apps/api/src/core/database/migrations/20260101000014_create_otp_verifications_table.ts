import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE otp_verifications (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      entity_type     VARCHAR(30) NOT NULL,
      entity_id       BIGINT,
      identifier      VARCHAR(150) NOT NULL,
      otp_hash        VARCHAR(255) NOT NULL,
      purpose         VARCHAR(50) NOT NULL,
      attempts        INT NOT NULL DEFAULT 0,
      expires_at      TIMESTAMPTZ NOT NULL,
      verified_at     TIMESTAMPTZ,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_otp_identifier ON otp_verifications(identifier, purpose);
    CREATE INDEX idx_otp_entity     ON otp_verifications(entity_type, entity_id);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('otp_verifications');
}
