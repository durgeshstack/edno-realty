import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('email_logs', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('to_email', 255).notNullable();
    table.string('from_email', 255).notNullable();
    table.string('subject', 255).notNullable();
    table.string('template_name', 100).nullable();
    table
      .string('status', 20)
      .notNullable()
      .defaultTo('queued')
      .checkIn(['queued', 'sent', 'failed']);
    table.string('provider', 30).notNullable().defaultTo('resend');
    table.string('provider_message_id', 120).nullable();
    table.text('error_message').nullable();
    table.jsonb('metadata').notNullable().defaultTo('{}');
    table.timestamp('sent_at', { useTz: true }).nullable();
    table.timestamps(true, true);

    table.index(['to_email'], 'idx_email_logs_to_email');
    table.index(['status', 'created_at'], 'idx_email_logs_status_created');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('email_logs');
}
