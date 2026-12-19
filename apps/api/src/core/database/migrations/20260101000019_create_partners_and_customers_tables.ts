import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE partners (
      id                      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      partner_code            VARCHAR(30) NOT NULL UNIQUE,
      name                    VARCHAR(200) NOT NULL,
      category                VARCHAR(20) NOT NULL,
      pan                     VARCHAR(20),
      pan_verified            BOOLEAN NOT NULL DEFAULT FALSE,
      kyc_documents           JSONB,
      kyc_status              VARCHAR(20) DEFAULT 'pending',
      bank_account_name       VARCHAR(100),
      bank_account_number     VARCHAR(50),
      bank_ifsc               VARCHAR(20),
      bank_name               VARCHAR(100),
      bank_verified           BOOLEAN NOT NULL DEFAULT FALSE,
      email                   VARCHAR(150) UNIQUE,
      mobile                  VARCHAR(20) UNIQUE NOT NULL,
      email_verified          BOOLEAN NOT NULL DEFAULT FALSE,
      mobile_verified         BOOLEAN NOT NULL DEFAULT FALSE,
      password_hash           VARCHAR(255),
      last_login_at           TIMESTAMPTZ,
      last_login_ip           VARCHAR(45),
      failed_login_attempts   INT NOT NULL DEFAULT 0,
      locked_until            TIMESTAMPTZ,
      status                  VARCHAR(20) NOT NULL DEFAULT 'pending',
      approved_by             BIGINT REFERENCES users(id),
      approved_at             TIMESTAMPTZ,
      rejection_reason        TEXT,
      created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      deleted_at              TIMESTAMPTZ
    );

    CREATE INDEX idx_partners_status   ON partners(status);
    CREATE INDEX idx_partners_category ON partners(category);
    CREATE INDEX idx_partners_mobile   ON partners(mobile);

    CREATE TABLE partner_registration_requests (
      id                      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      name                    VARCHAR(200) NOT NULL,
      category                VARCHAR(20) NOT NULL,
      email                   VARCHAR(150),
      mobile                  VARCHAR(20) NOT NULL,
      pan                     VARCHAR(20),
      kyc_documents           JSONB,
      bank_account_name       VARCHAR(100),
      bank_account_number     VARCHAR(50),
      bank_ifsc               VARCHAR(20),
      bank_name               VARCHAR(100),
      otp_verified_at         TIMESTAMPTZ,
      status                  VARCHAR(20) NOT NULL DEFAULT 'pending',
      reviewed_by             BIGINT REFERENCES users(id),
      reviewed_at             TIMESTAMPTZ,
      rejection_reason        TEXT,
      created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_prr_status ON partner_registration_requests(status);

    CREATE TABLE partner_city_mappings (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      partner_id      BIGINT NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
      city_id         BIGINT NOT NULL REFERENCES cities(id),
      status          VARCHAR(20) NOT NULL DEFAULT 'active',
      created_by      BIGINT REFERENCES users(id),
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (partner_id, city_id)
    );

    CREATE INDEX idx_pcm_partner ON partner_city_mappings(partner_id);
    CREATE INDEX idx_pcm_city    ON partner_city_mappings(city_id);

    CREATE TABLE partner_sessions (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      partner_id      BIGINT NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
      token_hash      VARCHAR(255) NOT NULL,
      ip_address      VARCHAR(45),
      user_agent      TEXT,
      expires_at      TIMESTAMPTZ NOT NULL,
      revoked_at      TIMESTAMPTZ,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_partner_sessions_partner ON partner_sessions(partner_id);

    CREATE TABLE customers (
      id                        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      customer_code             VARCHAR(30) NOT NULL UNIQUE,
      first_name                VARCHAR(100),
      last_name                 VARCHAR(100),
      email                     VARCHAR(150) UNIQUE,
      mobile                    VARCHAR(20) UNIQUE,
      email_verified            BOOLEAN NOT NULL DEFAULT FALSE,
      mobile_verified           BOOLEAN NOT NULL DEFAULT FALSE,
      password_hash             VARCHAR(255),
      city_id                   BIGINT REFERENCES cities(id),
      address                   TEXT,
      source                    VARCHAR(50) NOT NULL,
      source_partner_id         BIGINT REFERENCES partners(id),
      source_referral_code      VARCHAR(50),
      attribution_type          VARCHAR(20) DEFAULT 'company',
      attribution_locked_until  TIMESTAMPTZ,
      consent_given             BOOLEAN NOT NULL DEFAULT FALSE,
      consent_at                TIMESTAMPTZ,
      consent_ip                VARCHAR(45),
      status                    VARCHAR(20) NOT NULL DEFAULT 'active',
      last_login_at             TIMESTAMPTZ,
      last_login_ip             VARCHAR(45),
      created_by                BIGINT REFERENCES users(id),
      created_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      deleted_at                TIMESTAMPTZ
    );

    CREATE INDEX idx_customers_mobile   ON customers(mobile);
    CREATE INDEX idx_customers_email    ON customers(email);
    CREATE INDEX idx_customers_city     ON customers(city_id);
    CREATE INDEX idx_customers_source   ON customers(source);
    CREATE INDEX idx_customers_partner  ON customers(source_partner_id);

    CREATE TABLE customer_sessions (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      customer_id     BIGINT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      token_hash      VARCHAR(255) NOT NULL,
      ip_address      VARCHAR(45),
      user_agent      TEXT,
      expires_at      TIMESTAMPTZ NOT NULL,
      revoked_at      TIMESTAMPTZ,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_customer_sessions_customer ON customer_sessions(customer_id);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('customer_sessions');
  await knex.schema.dropTableIfExists('customers');
  await knex.schema.dropTableIfExists('partner_sessions');
  await knex.schema.dropTableIfExists('partner_city_mappings');
  await knex.schema.dropTableIfExists('partner_registration_requests');
  await knex.schema.dropTableIfExists('partners');
}
