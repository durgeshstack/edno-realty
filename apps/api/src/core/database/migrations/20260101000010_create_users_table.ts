import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE users (
      id                      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      employee_code           VARCHAR(30) NOT NULL UNIQUE,
      first_name              VARCHAR(100) NOT NULL,
      last_name               VARCHAR(100),
      email                   VARCHAR(150) NOT NULL UNIQUE,
      mobile                  VARCHAR(20) NOT NULL UNIQUE,
      password_hash           VARCHAR(255) NOT NULL,
      role_id                 BIGINT NOT NULL REFERENCES roles(id),
      role_slug               VARCHAR(60) NOT NULL,
      role_category           VARCHAR(20) NOT NULL,
      role_city_id            BIGINT REFERENCES cities(id),
      city_id                 BIGINT REFERENCES cities(id),
      manager_id              BIGINT REFERENCES users(id),
      status                  VARCHAR(20) NOT NULL DEFAULT 'active',
      twofa_enabled           BOOLEAN NOT NULL DEFAULT FALSE,
      twofa_secret            VARCHAR(255),
      email_verified_at       TIMESTAMPTZ,
      mobile_verified_at      TIMESTAMPTZ,
      last_login_at           TIMESTAMPTZ,
      last_login_ip           VARCHAR(45),
      failed_login_attempts   INT NOT NULL DEFAULT 0,
      locked_until            TIMESTAMPTZ,
      password_changed_at     TIMESTAMPTZ,
      created_by              BIGINT REFERENCES users(id),
      updated_by              BIGINT REFERENCES users(id),
      created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      deleted_at              TIMESTAMPTZ,
      CONSTRAINT chk_users_role_category CHECK (role_category IN ('external', 'internal'))
    );

    CREATE INDEX idx_users_role          ON users(role_id);
    CREATE INDEX idx_users_role_slug     ON users(role_slug);
    CREATE INDEX idx_users_role_category ON users(role_category);
    CREATE INDEX idx_users_role_city     ON users(role_city_id);
    CREATE INDEX idx_users_city          ON users(city_id);
    CREATE INDEX idx_users_manager       ON users(manager_id);
    CREATE INDEX idx_users_status        ON users(status);
    CREATE INDEX idx_users_deleted_at    ON users(deleted_at);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('users');
}
