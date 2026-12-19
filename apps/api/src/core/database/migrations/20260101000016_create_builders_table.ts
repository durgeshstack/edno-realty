import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE builders (
      id                      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      builder_code            VARCHAR(30) NOT NULL UNIQUE,
      name                    VARCHAR(200) NOT NULL,
      type                    VARCHAR(20) NOT NULL,
      gstin                   VARCHAR(20),
      pan                     VARCHAR(20),
      rera_number             VARCHAR(50),
      authorized_contact      VARCHAR(100),
      contact_mobile          VARCHAR(20),
      contact_email           VARCHAR(150),
      login_email             VARCHAR(150) NOT NULL UNIQUE,
      password_hash           VARCHAR(255) NOT NULL,
      email_verified_at       TIMESTAMPTZ,
      last_login_at           TIMESTAMPTZ,
      last_login_ip           VARCHAR(45),
      failed_login_attempts   INT NOT NULL DEFAULT 0,
      locked_until            TIMESTAMPTZ,
      agreement_document_url  TEXT,
      agreement_signed_at     TIMESTAMPTZ,
      status                  VARCHAR(20) NOT NULL DEFAULT 'pending',
      onboarded_by            BIGINT REFERENCES users(id),
      created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      deleted_at              TIMESTAMPTZ
    );

    CREATE INDEX idx_builders_status ON builders(status);
    CREATE INDEX idx_builders_type   ON builders(type);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('builders');
}
