import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('property_alert_subscriptions', (table) => {
    table.bigIncrements('id').primary();
    table.bigInteger('customer_id').nullable().references('id').inTable('customers').onDelete('SET NULL');
    table.string('email', 255).notNullable();
    table.string('name', 150).nullable();
    table.bigInteger('city_id').notNullable().references('id').inTable('cities').onDelete('CASCADE');
    table.string('property_type', 60).nullable();
    table.string('locality', 150).nullable();
    table.decimal('budget_min', 15, 2).nullable();
    table.decimal('budget_max', 15, 2).nullable();
    table.string('unsubscribe_token', 64).notNullable().unique();
    table.boolean('is_active').notNullable().defaultTo(true);
    table.timestamp('unsubscribed_at', { useTz: true }).nullable();
    table.timestamps(true, true);

    table.index(['city_id', 'is_active'], 'idx_prop_alerts_city_active');
    table.index(['email', 'city_id'], 'idx_prop_alerts_email_city');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('property_alert_subscriptions');
}
