import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE notifications
      ALTER COLUMN user_id DROP NOT NULL,
      ADD COLUMN IF NOT EXISTS recipient_type VARCHAR(30) NOT NULL DEFAULT 'user',
      ADD COLUMN IF NOT EXISTS recipient_id BIGINT,
      ADD COLUMN IF NOT EXISTS channel VARCHAR(30) NOT NULL DEFAULT 'in_app',
      ADD COLUMN IF NOT EXISTS data JSONB NOT NULL DEFAULT '{}'::jsonb;

    UPDATE notifications
      SET recipient_type = 'user',
          recipient_id = user_id
      WHERE recipient_id IS NULL AND user_id IS NOT NULL;

    CREATE INDEX IF NOT EXISTS idx_notifications_recipient
      ON notifications (recipient_type, recipient_id, is_read, created_at DESC);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    DROP INDEX IF EXISTS idx_notifications_recipient;

    ALTER TABLE notifications
      DROP COLUMN IF EXISTS recipient_type,
      DROP COLUMN IF EXISTS recipient_id,
      DROP COLUMN IF EXISTS channel,
      DROP COLUMN IF EXISTS data;
  `);
}
