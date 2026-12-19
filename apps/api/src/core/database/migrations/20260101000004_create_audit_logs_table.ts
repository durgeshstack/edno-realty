import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('audit_logs', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('actor_id').nullable();
    table.string('actor_email', 255).nullable();
    table.string('action', 120).notNullable();
    table.string('resource_type', 80).notNullable();
    table.string('resource_id', 120).nullable();
    table.string('ip_address', 64).nullable();
    table.text('user_agent').nullable();
    table.string('request_id', 80).nullable();
    table.jsonb('metadata').notNullable().defaultTo('{}');
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());

    table.index(['actor_id', 'created_at'], 'idx_audit_logs_actor_created');
    table.index(['resource_type', 'resource_id'], 'idx_audit_logs_resource');
    table.index(['action', 'created_at'], 'idx_audit_logs_action_created');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('audit_logs');
}
