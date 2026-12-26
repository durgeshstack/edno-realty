import type { Knex } from 'knex';

const MOBILE_CONSTRAINTS: Array<{ table: string; column: string; name: string }> = [
  { table: 'builders', column: 'contact_mobile', name: 'chk_builders_contact_mobile_format' },
  { table: 'users', column: 'mobile', name: 'chk_users_mobile_format' },
  { table: 'partners', column: 'mobile', name: 'chk_partners_mobile_format' },
  {
    table: 'partner_registration_requests',
    column: 'mobile',
    name: 'chk_partner_reg_requests_mobile_format',
  },
  { table: 'customers', column: 'mobile', name: 'chk_customers_mobile_format' },
];

export async function up(knex: Knex): Promise<void> {
  for (const { table, column, name } of MOBILE_CONSTRAINTS) {
    const exists = await knex.schema.hasTable(table);
    if (!exists) continue;
    await knex.raw(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = '${name}'
        ) THEN
          ALTER TABLE "${table}"
          ADD CONSTRAINT "${name}"
          CHECK ("${column}" IS NULL OR "${column}" ~ '^[6-9][0-9]{9}$');
        END IF;
      END $$;
    `);
  }
}

export async function down(knex: Knex): Promise<void> {
  for (const { table, name } of MOBILE_CONSTRAINTS) {
    const exists = await knex.schema.hasTable(table);
    if (!exists) continue;
    await knex.raw(`ALTER TABLE "${table}" DROP CONSTRAINT IF EXISTS "${name}";`);
  }
}
