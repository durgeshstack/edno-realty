import type { Knex } from 'knex';

/**
 * Migration 37: Create customer_edit_history table for City Admin limited edits
 * (RESPONSIBILITY-CA-06).
 */
export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE IF NOT EXISTS customer_edit_history (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      customer_id     BIGINT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      field_name      VARCHAR(50) NOT NULL,
      old_value       TEXT,
      new_value       TEXT,
      edit_reason     TEXT NOT NULL,
      edited_by       BIGINT REFERENCES users(id),
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_ceh_customer ON customer_edit_history(customer_id);
    CREATE INDEX IF NOT EXISTS idx_ceh_edited_by ON customer_edit_history(edited_by);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('customer_edit_history');
}
