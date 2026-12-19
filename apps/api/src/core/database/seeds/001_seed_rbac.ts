import type { Knex } from 'knex';

const SYSTEM_ROLES = [
  {
    name: 'Super Admin',
    slug: 'super_admin',
    description: 'Full unrestricted platform access across all cities',
    role_category: 'internal',
    city_id: null,
    created_by: null,
    created_by_type: 'system',
    is_system: true,
  },
  {
    name: 'City Admin',
    slug: 'city_admin',
    description: 'Administrative access scoped to an assigned city',
    role_category: 'internal',
    city_id: null,
    created_by: null,
    created_by_type: 'system',
    is_system: true,
  },
  {
    name: 'Builder',
    slug: 'builder',
    description: 'External builder portal access',
    role_category: 'external',
    city_id: null,
    created_by: null,
    created_by_type: 'system',
    is_system: true,
  },
  {
    name: 'Partner',
    slug: 'partner',
    description: 'External broker / referral partner portal access',
    role_category: 'external',
    city_id: null,
    created_by: null,
    created_by_type: 'system',
    is_system: true,
  },
  {
    name: 'Customer',
    slug: 'customer',
    description: 'External customer portal access',
    role_category: 'external',
    city_id: null,
    created_by: null,
    created_by_type: 'system',
    is_system: true,
  },
];

const FOUNDATION_PERMISSIONS = [
  { module: 'system', action: 'health_read', description: 'View detailed system health' },
  { module: 'audit', action: 'read', description: 'View audit logs' },
  { module: 'jobs', action: 'read', description: 'Inspect background jobs' },
  { module: 'jobs', action: 'manage', description: 'Retry or cancel background jobs' },
  { module: 'files', action: 'upload', description: 'Upload files to storage' },
  { module: 'files', action: 'read', description: 'Download or inspect file metadata' },
  { module: 'files', action: 'delete', description: 'Delete stored files' },
  { module: 'users', action: 'manage', description: 'Manage internal users and roles' },
  { module: 'cities', action: 'manage', description: 'Manage states and cities' },
  { module: 'projects', action: 'read', description: 'View projects and inventory' },
  { module: 'projects', action: 'approve', description: 'Approve or reject projects' },
  { module: 'leads', action: 'read', description: 'View leads and queues' },
  { module: 'leads', action: 'manage', description: 'Assign and update leads' },
  { module: 'bookings', action: 'read', description: 'View bookings' },
  { module: 'bookings', action: 'verify', description: 'Verify bookings' },
  { module: 'commissions', action: 'read', description: 'View builder and partner commissions' },
  { module: 'reports', action: 'read', description: 'Access Reports Center' },
];

export async function seed(knex: Knex): Promise<void> {
  for (const role of SYSTEM_ROLES) {
    await knex('roles').insert(role).onConflict('slug').ignore();
  }

  for (const permission of FOUNDATION_PERMISSIONS) {
    await knex('permissions').insert(permission).onConflict(['module', 'action']).ignore();
  }

  const superAdminRole = await knex('roles').where({ slug: 'super_admin' }).first();
  const cityAdminRole = await knex('roles').where({ slug: 'city_admin' }).first();
  const allPermissions = await knex('permissions').select('id', 'module', 'action');

  if (superAdminRole) {
    for (const perm of allPermissions) {
      await knex('role_permissions')
        .insert({ role_id: superAdminRole.id, permission_id: perm.id })
        .onConflict(['role_id', 'permission_id'])
        .ignore();
    }
  }

  const cityAdminModules = new Set([
    'audit',
    'projects',
    'leads',
    'bookings',
    'commissions',
    'reports',
    'files',
  ]);
  if (cityAdminRole) {
    for (const perm of allPermissions) {
      if (!cityAdminModules.has(perm.module)) continue;
      await knex('role_permissions')
        .insert({ role_id: cityAdminRole.id, permission_id: perm.id })
        .onConflict(['role_id', 'permission_id'])
        .ignore();
    }
  }
}
