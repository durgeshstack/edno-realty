import type { Knex } from 'knex';

/**
 * Migration 30: Responsibility #15 — Audit Logs Hardening (Phase 1)
 * - Adds impersonator_id, city_id, and entity_label to existing audit_logs table
 * - Adds missing partial/lookup indexes on audit_logs and login_history
 * - Enforces DB-level immutability via BEFORE UPDATE OR DELETE + BEFORE TRUNCATE triggers
 * - Revokes UPDATE/DELETE/TRUNCATE on audit_logs from real_estate_app when present
 * - Seeds audit.view and audit.export permissions idempotently
 */
export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    -- 1. Align audit_logs columns with Responsibility #15
    ALTER TABLE audit_logs
      ADD COLUMN IF NOT EXISTS impersonator_id BIGINT REFERENCES users(id),
      ADD COLUMN IF NOT EXISTS city_id BIGINT REFERENCES cities(id),
      ADD COLUMN IF NOT EXISTS entity_label VARCHAR(150);

    CREATE INDEX IF NOT EXISTS idx_audit_impersonator
      ON audit_logs(impersonator_id)
      WHERE impersonator_id IS NOT NULL;

    CREATE INDEX IF NOT EXISTS idx_audit_city
      ON audit_logs(city_id)
      WHERE city_id IS NOT NULL;

    CREATE INDEX IF NOT EXISTS idx_login_status
      ON login_history(status);

    -- 2. DB-level immutability triggers on audit_logs
    CREATE OR REPLACE FUNCTION prevent_audit_modification()
    RETURNS TRIGGER AS $$
    BEGIN
      RAISE EXCEPTION 'audit_logs is immutable. Cannot % %.', TG_OP, TG_TABLE_NAME;
    END;
    $$ LANGUAGE plpgsql;

    DROP TRIGGER IF EXISTS trg_audit_immutable ON audit_logs;
    CREATE TRIGGER trg_audit_immutable
      BEFORE UPDATE OR DELETE ON audit_logs
      FOR EACH ROW EXECUTE FUNCTION prevent_audit_modification();

    DROP TRIGGER IF EXISTS trg_audit_no_truncate ON audit_logs;
    CREATE TRIGGER trg_audit_no_truncate
      BEFORE TRUNCATE ON audit_logs
      FOR EACH STATEMENT EXECUTE FUNCTION prevent_audit_modification();

    -- 3. Defense-in-depth privilege revocation for non-superuser app role
    DO $$
    BEGIN
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'real_estate_app') THEN
        REVOKE UPDATE, DELETE, TRUNCATE ON audit_logs FROM real_estate_app;
      END IF;
    END $$;

    -- 4. Seed audit permissions idempotently
    INSERT INTO permissions (module, action, description) VALUES
      ('audit', 'view', 'View audit logs and login history'),
      ('audit', 'export', 'Export audit logs and login history to Excel')
    ON CONFLICT (module, action) DO NOTHING;
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    DROP TRIGGER IF EXISTS trg_audit_no_truncate ON audit_logs;
    DROP TRIGGER IF EXISTS trg_audit_immutable ON audit_logs;
    DROP FUNCTION IF EXISTS prevent_audit_modification();

    DROP INDEX IF EXISTS idx_login_status;
    DROP INDEX IF EXISTS idx_audit_city;
    DROP INDEX IF EXISTS idx_audit_impersonator;

    ALTER TABLE audit_logs
      DROP COLUMN IF EXISTS entity_label,
      DROP COLUMN IF EXISTS city_id,
      DROP COLUMN IF EXISTS impersonator_id;
  `);
}
