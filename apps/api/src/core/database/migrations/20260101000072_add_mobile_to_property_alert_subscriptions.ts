import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('property_alert_subscriptions', (table) => {
    table.string('mobile', 20).nullable();
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('property_alert_subscriptions', (table) => {
    table.dropColumn('mobile');
  });
}
