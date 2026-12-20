import type { Knex } from 'knex';
import { NOTIFICATION_TEMPLATE_SEEDS, SETTINGS_DEFINITIONS } from '@real-estate/shared';

/**
 * Migration 31: Responsibility #16 — Settings, Sequences, History & Templates
 * - Aligns settings and notification_templates tables with Responsibility #16
 * - Creates sequences (yearly reset + global) and settings_history tables
 * - Seeds all default settings, 21 notification templates, and settings permissions idempotently
 */
export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    -- 1. Align settings table
    ALTER TABLE settings
      ADD COLUMN IF NOT EXISTS value_type VARCHAR(20) NOT NULL DEFAULT 'string',
      ADD COLUMN IF NOT EXISTS is_encrypted BOOLEAN NOT NULL DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS is_critical BOOLEAN NOT NULL DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS default_value JSONB;

    CREATE INDEX IF NOT EXISTS idx_settings_category ON settings(category);
    CREATE INDEX IF NOT EXISTS idx_settings_key ON settings(key);

    -- 2. Align notification_templates table
    ALTER TABLE notification_templates
      ADD COLUMN IF NOT EXISTS is_system BOOLEAN NOT NULL DEFAULT FALSE;

    -- 3. Numbering Sequences table (per entity per year or GLOBAL)
    CREATE TABLE IF NOT EXISTS sequences (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      entity_type     VARCHAR(50) NOT NULL,
      period          VARCHAR(10) NOT NULL,
      current_value   BIGINT NOT NULL DEFAULT 0,
      updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (entity_type, period)
    );

    CREATE INDEX IF NOT EXISTS idx_sequences_entity ON sequences(entity_type);

    -- 4. Settings History table
    CREATE TABLE IF NOT EXISTS settings_history (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      setting_id      BIGINT NOT NULL REFERENCES settings(id) ON DELETE CASCADE,
      setting_key     VARCHAR(100) NOT NULL,
      old_value       JSONB,
      new_value       JSONB,
      changed_by      BIGINT REFERENCES users(id),
      ip_address      VARCHAR(45),
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_sh_setting ON settings_history(setting_key);
    CREATE INDEX IF NOT EXISTS idx_sh_changed ON settings_history(changed_by);
    CREATE INDEX IF NOT EXISTS idx_sh_created ON settings_history(created_at DESC);

    -- 5. Seed settings permissions idempotently
    INSERT INTO permissions (module, action, description) VALUES
      ('settings', 'view', 'View platform settings and configuration'),
      ('settings', 'update', 'Update platform settings, templates, and integrations')
    ON CONFLICT (module, action) DO NOTHING;
  `);

  // Seed all default settings idempotently from shared single source of truth
  for (const def of SETTINGS_DEFINITIONS) {
    await knex('settings')
      .insert({
        category: def.category,
        key: def.key,
        value: JSON.stringify(def.default_value),
        value_type: def.value_type,
        is_encrypted: def.is_encrypted,
        is_critical: def.is_critical,
        default_value: JSON.stringify(def.default_value),
        description: def.description,
      })
      .onConflict('key')
      .ignore();
  }

  // Seed all 21 notification templates idempotently
  for (const tpl of NOTIFICATION_TEMPLATE_SEEDS) {
    await knex('notification_templates')
      .insert({
        code: tpl.code,
        channel: tpl.channel,
        subject: tpl.subject,
        body: tpl.body,
        variables: JSON.stringify(tpl.variables),
        is_active: tpl.is_active,
        is_system: tpl.is_system,
      })
      .onConflict('code')
      .ignore();
  }
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    DROP TABLE IF EXISTS settings_history;
    DROP TABLE IF EXISTS sequences;
    ALTER TABLE notification_templates DROP COLUMN IF EXISTS is_system;
    ALTER TABLE settings
      DROP COLUMN IF EXISTS default_value,
      DROP COLUMN IF EXISTS is_critical,
      DROP COLUMN IF EXISTS is_encrypted,
      DROP COLUMN IF EXISTS value_type;
  `);
}
