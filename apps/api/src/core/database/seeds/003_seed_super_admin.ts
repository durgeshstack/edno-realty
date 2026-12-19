import type { Knex } from 'knex';
import { hashPassword } from '../../security/index.js';

const SUPER_ADMIN_EMAIL = process.env.SUPER_ADMIN_EMAIL ?? 'superadmin@ednorealty.com';
const SUPER_ADMIN_MOBILE = process.env.SUPER_ADMIN_MOBILE ?? '9999999999';
const SUPER_ADMIN_PASSWORD = process.env.SUPER_ADMIN_PASSWORD ?? '1234qwer@@##';

export async function seed(knex: Knex): Promise<void> {
  const superAdminRole = await knex('roles').where({ slug: 'super_admin' }).first();
  if (!superAdminRole) {
    throw new Error('super_admin role not found. Run 001_seed_rbac.ts before 003_seed_super_admin.ts');
  }

  const existing = await knex('users').where({ email: SUPER_ADMIN_EMAIL }).first();
  if (existing) {
    return;
  }

  const passwordHash = await hashPassword(SUPER_ADMIN_PASSWORD);

  await knex('users')
    .insert({
      employee_code: 'EMP-SA-0001',
      first_name: 'Super',
      last_name: 'Admin',
      email: SUPER_ADMIN_EMAIL,
      mobile: SUPER_ADMIN_MOBILE,
      password_hash: passwordHash,
      role_id: superAdminRole.id,
      role_slug: superAdminRole.slug,
      role_category: superAdminRole.role_category,
      role_city_id: null,
      city_id: null,
      status: 'active',
      email_verified_at: new Date(),
      mobile_verified_at: new Date(),
      password_changed_at: new Date(),
    })
    .onConflict('email')
    .ignore();
}
