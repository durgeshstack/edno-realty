import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('files', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.string('category', 50).notNullable().defaultTo('temporary');
    table.string('original_name', 255).notNullable();
    table.string('stored_name', 255).notNullable().unique();
    table.string('mime_type', 120).notNullable();
    table.bigInteger('size_bytes').notNullable();
    table.string('storage_driver', 30).notNullable().defaultTo('local');
    table.string('storage_path', 512).notNullable();
    table.string('checksum_sha256', 64).nullable();
    table.uuid('uploaded_by').nullable();
    table.jsonb('metadata').notNullable().defaultTo('{}');
    table.timestamp('deleted_at', { useTz: true }).nullable();
    table.timestamps(true, true);

    table.index(['category', 'deleted_at'], 'idx_files_category_deleted');
    table.index(['uploaded_by'], 'idx_files_uploaded_by');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('files');
}
