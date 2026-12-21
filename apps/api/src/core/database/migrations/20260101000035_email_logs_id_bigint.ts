import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE email_logs
      ADD COLUMN IF NOT EXISTS id_bigint BIGINT GENERATED ALWAYS AS IDENTITY;

    ALTER TABLE email_logs
      DROP CONSTRAINT IF EXISTS email_logs_pkey;

    ALTER TABLE email_logs
      DROP COLUMN IF EXISTS id;

    ALTER TABLE email_logs
      RENAME COLUMN id_bigint TO id;

    ALTER TABLE email_logs
      ADD CONSTRAINT email_logs_pkey PRIMARY KEY (id);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE email_logs
      ADD COLUMN IF NOT EXISTS id_uuid UUID DEFAULT gen_random_uuid() NOT NULL;

    ALTER TABLE email_logs
      DROP CONSTRAINT IF EXISTS email_logs_pkey;

    ALTER TABLE email_logs
      DROP COLUMN IF EXISTS id;

    ALTER TABLE email_logs
      RENAME COLUMN id_uuid TO id;

    ALTER TABLE email_logs
      ADD CONSTRAINT email_logs_pkey PRIMARY KEY (id);
  `);
}
