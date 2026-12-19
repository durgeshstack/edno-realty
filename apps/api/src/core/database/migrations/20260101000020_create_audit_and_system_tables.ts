import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE audit_logs (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      user_type       VARCHAR(30) NOT NULL,
      user_id         BIGINT,
      entity_type     VARCHAR(50) NOT NULL,
      entity_id       BIGINT NOT NULL,
      action          VARCHAR(50) NOT NULL,
      old_value       JSONB,
      new_value       JSONB,
      ip_address      VARCHAR(45),
      user_agent      TEXT,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_audit_user     ON audit_logs(user_type, user_id);
    CREATE INDEX idx_audit_entity   ON audit_logs(entity_type, entity_id);
    CREATE INDEX idx_audit_created  ON audit_logs(created_at DESC);
    CREATE INDEX idx_audit_action   ON audit_logs(action);

    CREATE TABLE login_history (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      user_type       VARCHAR(30) NOT NULL,
      user_id         BIGINT NOT NULL,
      ip_address      VARCHAR(45),
      user_agent      TEXT,
      status          VARCHAR(20) NOT NULL,
      failure_reason  VARCHAR(100),
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_login_history_user ON login_history(user_type, user_id, created_at DESC);

    CREATE TABLE notifications (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type            VARCHAR(50) NOT NULL,
      title           VARCHAR(200) NOT NULL,
      message         TEXT,
      reference_type  VARCHAR(50),
      reference_id    BIGINT,
      is_read         BOOLEAN NOT NULL DEFAULT FALSE,
      read_at         TIMESTAMPTZ,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_notifications_user   ON notifications(user_id);
    CREATE INDEX idx_notifications_unread ON notifications(user_id) WHERE is_read = FALSE;

    CREATE TABLE notification_templates (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      code            VARCHAR(50) NOT NULL UNIQUE,
      channel         VARCHAR(20) NOT NULL,
      subject         VARCHAR(200),
      body            TEXT NOT NULL,
      variables       JSONB,
      is_active       BOOLEAN NOT NULL DEFAULT TRUE,
      updated_by      BIGINT REFERENCES users(id),
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE settings (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      category        VARCHAR(50) NOT NULL,
      key             VARCHAR(100) NOT NULL UNIQUE,
      value           JSONB NOT NULL,
      description     TEXT,
      updated_by      BIGINT REFERENCES users(id),
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('settings');
  await knex.schema.dropTableIfExists('notification_templates');
  await knex.schema.dropTableIfExists('notifications');
  await knex.schema.dropTableIfExists('login_history');
  await knex.schema.dropTableIfExists('audit_logs');
}
