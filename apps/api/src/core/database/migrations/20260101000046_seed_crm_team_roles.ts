import type { Knex } from 'knex';

const CRM_ROLES = [
  {
    name: 'Call Center Executive',
    slug: 'call_center_executive',
    description: 'First-line calling, qualification, follow-ups, and handoff to sales',
    role_category: 'internal',
    city_id: null,
    created_by: null,
    created_by_type: 'system',
    is_system: true,
    is_active: true,
  },
  {
    name: 'Call Center Manager',
    slug: 'call_center_manager',
    description: 'Call center queues, SLA escalations, lead routing, and team reporting',
    role_category: 'internal',
    city_id: null,
    created_by: null,
    created_by_type: 'system',
    is_system: true,
    is_active: true,
  },
  {
    name: 'Sales Executive',
    slug: 'sales_executive',
    description: 'Site visits, 16-stage sales pipeline, follow-ups, and CRM booking entry',
    role_category: 'internal',
    city_id: null,
    created_by: null,
    created_by_type: 'system',
    is_system: true,
    is_active: true,
  },
  {
    name: 'Sales Manager',
    slug: 'sales_manager',
    description: 'Sales team oversight, conversion tracking, clawback watch, and booking exceptions',
    role_category: 'internal',
    city_id: null,
    created_by: null,
    created_by_type: 'system',
    is_system: true,
    is_active: true,
  },
] as const;

const ROLE_PERMISSION_MAP: Record<string, Array<[string, string]>> = {
  call_center_executive: [
    ['leads', 'read'],
    ['leads', 'manage'],
    ['projects', 'read'],
  ],
  call_center_manager: [
    ['leads', 'read'],
    ['leads', 'manage'],
    ['projects', 'read'],
    ['reports', 'read'],
    ['audit', 'read'],
  ],
  sales_executive: [
    ['leads', 'read'],
    ['leads', 'manage'],
    ['projects', 'read'],
    ['bookings', 'read'],
  ],
  sales_manager: [
    ['leads', 'read'],
    ['leads', 'manage'],
    ['projects', 'read'],
    ['bookings', 'read'],
    ['bookings', 'verify'],
    ['reports', 'read'],
    ['audit', 'read'],
  ],
};

export async function up(knex: Knex): Promise<void> {
  for (const role of CRM_ROLES) {
    await knex('roles').insert(role).onConflict('slug').ignore();
  }

  for (const [roleSlug, pairs] of Object.entries(ROLE_PERMISSION_MAP)) {
    const role = await knex('roles').where({ slug: roleSlug }).select('id').first();
    if (!role) continue;

    for (const [moduleName, actionName] of pairs) {
      await knex('permissions')
        .insert({
          module: moduleName,
          action: actionName,
          description: `${moduleName} ${actionName}`,
        })
        .onConflict(['module', 'action'])
        .ignore();

      const perm = await knex('permissions')
        .where({ module: moduleName, action: actionName })
        .select('id')
        .first();
      if (!perm) continue;

      await knex('role_permissions')
        .insert({ role_id: role.id, permission_id: perm.id })
        .onConflict(['role_id', 'permission_id'])
        .ignore();
    }
  }
}

export async function down(knex: Knex): Promise<void> {
  const slugs = CRM_ROLES.map((r) => r.slug);
  const roles = await knex('roles').whereIn('slug', slugs).select('id');
  const roleIds = roles.map((r) => r.id);

  if (roleIds.length > 0) {
    const usersWithRoles = await knex('users').whereIn('role_id', roleIds).count('* as cnt').first();
    if (Number(usersWithRoles?.cnt ?? 0) === 0) {
      await knex('role_permissions').whereIn('role_id', roleIds).delete();
      await knex('roles').whereIn('id', roleIds).delete();
    }
  }
}
