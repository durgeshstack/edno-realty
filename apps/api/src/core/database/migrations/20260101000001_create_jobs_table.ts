import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw('CREATE EXTENSION IF NOT EXISTS "pgcrypto"');

  await knex.schema.createTable('jobs', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('job_type', 120).notNullable();
    table.jsonb('payload').notNullable().defaultTo('{}');
    table
      .string('status', 20)
      .notNullable()
      .defaultTo('pending')
      .checkIn(['pending', 'processing', 'completed', 'failed', 'cancelled']);
    table.integer('priority').notNullable().defaultTo(0);
    table.integer('attempts').notNullable().defaultTo(0);
    table.integer('max_attempts').notNullable().defaultTo(3);
    table.timestamp('scheduled_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp('started_at', { useTz: true }).nullable();
    table.timestamp('completed_at', { useTz: true }).nullable();
    table.timestamp('failed_at', { useTz: true }).nullable();
    table.text('last_error').nullable();
    table.timestamp('locked_at', { useTz: true }).nullable();
    table.string('locked_by', 120).nullable();
    table.timestamps(true, true);

    table.index(['status', 'scheduled_at', 'priority'], 'idx_jobs_claimable');
    table.index(['job_type', 'status'], 'idx_jobs_type_status');
    table.index(['locked_at'], 'idx_jobs_locked_at');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('jobs');
}
