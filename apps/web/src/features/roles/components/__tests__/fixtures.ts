import type {
  PermissionAction,
  PermissionActionMeta,
  PermissionDiffResult,
  PermissionModuleDef,
  RoleAuditLog,
  RoleRecord,
} from '../../types';

export const STANDARD_ACTIONS: PermissionActionMeta[] = [
  { code: 'view', label: 'View', shortLabel: 'V' },
  { code: 'create', label: 'Create', shortLabel: 'C' },
  { code: 'update', label: 'Update', shortLabel: 'U' },
  { code: 'delete', label: 'Delete', shortLabel: 'D' },
  { code: 'approve', label: 'Approve', shortLabel: 'A' },
  { code: 'assign', label: 'Assign', shortLabel: 'As' },
  { code: 'export', label: 'Export', shortLabel: 'E' },
  { code: 'configure', label: 'Configure', shortLabel: 'Cfg' },
];

export const PERMISSION_MODULES: PermissionModuleDef[] = [
  { module: 'city', label: 'Cities', actions: ['view', 'create', 'update', 'delete', 'assign'] },
  { module: 'user', label: 'Users', actions: ['view', 'create', 'update', 'delete'] },
  {
    module: 'role',
    label: 'Roles',
    actions: ['view', 'create', 'update', 'delete', 'configure'],
  },
  {
    module: 'builder',
    label: 'Builders',
    actions: ['view', 'create', 'update', 'delete', 'approve'],
  },
  {
    module: 'partner',
    label: 'Partners',
    actions: ['view', 'create', 'update', 'delete', 'approve', 'assign'],
  },
  {
    module: 'project',
    label: 'Projects',
    actions: ['view', 'create', 'update', 'delete', 'approve'],
  },
  {
    module: 'unit',
    label: 'Units',
    actions: ['view', 'create', 'update', 'delete', 'approve'],
  },
  {
    module: 'lead',
    label: 'Leads',
    actions: ['view', 'create', 'update', 'delete', 'assign', 'export'],
  },
  {
    module: 'site_visit',
    label: 'Site Visits',
    actions: ['view', 'create', 'update', 'assign'],
  },
  {
    module: 'booking',
    label: 'Bookings',
    actions: ['view', 'create', 'update', 'approve', 'export'],
  },
  {
    module: 'commission_rule',
    label: 'Commission Rules',
    actions: ['view', 'create', 'update', 'delete', 'configure', 'approve'],
  },
  {
    module: 'builder_commission',
    label: 'Builder Commission',
    actions: ['view', 'create', 'update', 'export'],
  },
  {
    module: 'partner_commission',
    label: 'Partner Commission',
    actions: ['view', 'approve', 'export'],
  },
  {
    module: 'partner_payout',
    label: 'Partner Payout',
    actions: ['view', 'create', 'approve', 'export'],
  },
  {
    module: 'finance',
    label: 'Finance',
    actions: ['view', 'create', 'update', 'delete', 'export', 'configure'],
  },
  { module: 'report', label: 'Reports', actions: ['view', 'export'] },
  { module: 'settings', label: 'Settings', actions: ['view', 'update', 'configure'] },
  { module: 'audit', label: 'Audit Logs', actions: ['view', 'export'] },
  { module: 'communication', label: 'Communication', actions: ['view', 'create', 'export'] },
];

export const ALL_PERMISSION_KEYS: string[] = PERMISSION_MODULES.flatMap((mod) =>
  mod.actions.map((action) => `${mod.module}.${action}`),
);

const MODULE_LABEL_MAP = new Map(PERMISSION_MODULES.map((m) => [m.module, m.label]));
const ACTION_LABEL_MAP = new Map(STANDARD_ACTIONS.map((a) => [a.code, a.label]));

export function formatPermissionKey(key: string): string {
  const [mod = '', act = ''] = key.split('.');
  const modLabel = MODULE_LABEL_MAP.get(mod) ?? mod;
  const actLabel = ACTION_LABEL_MAP.get(act as PermissionAction) ?? act;
  return `${modLabel} / ${actLabel}`;
}

export function generateRoleSlug(name: string, existingRoles: RoleRecord[]): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s_]/g, '')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_');

  const taken = new Set(existingRoles.map((r) => r.slug.toLowerCase()));
  if (!taken.has(base)) return base;

  let suffix = 2;
  while (taken.has(`${base}_${suffix}`)) suffix += 1;
  return `${base}_${suffix}`;
}

export function calculatePermissionDiff(
  role: RoleRecord,
  nextPermissions: string[],
): PermissionDiffResult {
  const currentSet = new Set(role.permissions);
  const nextSet = new Set(nextPermissions);

  const added = nextPermissions.filter((k) => !currentSet.has(k));
  const removed = role.permissions.filter((k) => !nextSet.has(k));
  const unchangedCount = nextPermissions.length - added.length;

  const warnings: string[] = [];

  removed.forEach((key) => {
    const [mod, act] = key.split('.');
    if (act === 'delete') {
      warnings.push(
        `Removing "${key}" — this role will no longer be able to delete ${MODULE_LABEL_MAP.get(mod ?? '') ?? mod} records.`,
      );
    }
    if (role.slug === 'accountant' && mod === 'finance') {
      warnings.push(
        `Critical warning: removing "${key}" from Accountant may impact core finance workflows.`,
      );
    }
  });

  // Check if view was removed while other actions remain, or all actions removed for a module.
  PERMISSION_MODULES.forEach((modDef) => {
    const modPrefix = `${modDef.module}.`;
    const hadActions = role.permissions.filter((k) => k.startsWith(modPrefix));
    const hasActions = nextPermissions.filter((k) => k.startsWith(modPrefix));

    if (hadActions.length > 0 && hasActions.length === 0) {
      warnings.push(`All permissions removed from "${modDef.label}".`);
    } else if (
      currentSet.has(`${modDef.module}.view`) &&
      !nextSet.has(`${modDef.module}.view`) &&
      hasActions.length > 0
    ) {
      warnings.push(
        `Removing "view" from "${modDef.label}" while other actions remain enabled.`,
      );
    }
  });

  return {
    currentCount: role.permissions.length,
    newCount: nextPermissions.length,
    added,
    removed,
    unchangedCount,
    warnings,
  };
}

export function formatISTDateTime(iso: string): string {
  try {
    return `${new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso))} IST`;
  } catch {
    return iso;
  }
}

export const INITIAL_ROLES: RoleRecord[] = [
  // External Roles (5 system + 1 custom)
  {
    id: 1,
    name: 'Super Admin',
    slug: 'super_admin',
    description: 'Full platform control across all cities, modules, and settings',
    role_category: 'external',
    created_by_type: 'system',
    is_system: true,
    is_active: true,
    permissions: [...ALL_PERMISSION_KEYS],
    users: [
      {
        id: 1,
        employee_code: 'EMP0001',
        name: 'Durgesh Sharma',
        email: 'admin@ednorealty.com',
        city_name: null,
        status: 'active',
        last_login_at: '2026-12-20T10:00:00Z',
      },
      {
        id: 2,
        employee_code: 'EMP0002',
        name: 'Ananya Verma',
        email: 'ananya@ednorealty.com',
        city_name: null,
        status: 'active',
        last_login_at: '2026-12-20T08:45:00Z',
      },
    ],
    created_at: '2026-10-01T00:00:00Z',
    updated_at: '2026-12-20T10:00:00Z',
  },
  {
    id: 2,
    name: 'City Admin',
    slug: 'city_admin',
    description: 'Manages city operations, internal teams, leads, visits, and project approvals',
    role_category: 'external',
    created_by_type: 'system',
    is_system: true,
    is_active: true,
    permissions: [
      'city.view',
      'user.view',
      'user.create',
      'user.update',
      'role.view',
      'role.create',
      'role.update',
      'builder.view',
      'partner.view',
      'partner.approve',
      'partner.assign',
      'project.view',
      'project.approve',
      'unit.view',
      'unit.approve',
      'lead.view',
      'lead.create',
      'lead.update',
      'lead.assign',
      'lead.export',
      'site_visit.view',
      'site_visit.create',
      'site_visit.update',
      'site_visit.assign',
      'booking.view',
      'booking.approve',
      'booking.export',
      'builder_commission.view',
      'partner_commission.view',
      'report.view',
      'report.export',
      'audit.view',
      'communication.view',
      'communication.create',
    ],
    users: [
      {
        id: 10,
        employee_code: 'EMP0010',
        name: 'Rahul Sharma',
        email: 'rahul@ednorealty.com',
        city_name: 'Jaipur',
        status: 'active',
        last_login_at: '2026-12-20T09:30:00Z',
      },
      {
        id: 11,
        employee_code: 'EMP0011',
        name: 'Priya Singh',
        email: 'priya@ednorealty.com',
        city_name: 'Delhi',
        status: 'active',
        last_login_at: '2026-12-20T09:15:00Z',
      },
      {
        id: 12,
        employee_code: 'EMP0012',
        name: 'Amit Verma',
        email: 'amit@ednorealty.com',
        city_name: 'Ahmedabad',
        status: 'active',
        last_login_at: '2026-12-19T18:10:00Z',
      },
    ],
    created_at: '2026-10-01T00:00:00Z',
    updated_at: '2026-12-15T12:00:00Z',
  },
  {
    id: 3,
    name: 'Accountant',
    slug: 'accountant',
    description: 'Finance, invoices, builder/partner commissions, and payout records',
    role_category: 'external',
    created_by_type: 'system',
    is_system: true,
    is_active: true,
    permissions: [
      'city.view',
      'builder.view',
      'partner.view',
      'project.view',
      'booking.view',
      'booking.export',
      'commission_rule.view',
      'commission_rule.configure',
      'builder_commission.view',
      'builder_commission.create',
      'builder_commission.update',
      'builder_commission.export',
      'partner_commission.view',
      'partner_commission.approve',
      'partner_commission.export',
      'partner_payout.view',
      'partner_payout.create',
      'partner_payout.approve',
      'partner_payout.export',
      'finance.view',
      'finance.create',
      'finance.update',
      'finance.delete',
      'finance.export',
      'finance.configure',
      'report.view',
      'report.export',
      'audit.view',
    ],
    users: [
      {
        id: 20,
        employee_code: 'EMP0020',
        name: 'Rajesh Kumar',
        email: 'rajesh@ednorealty.com',
        city_name: null,
        status: 'active',
        last_login_at: '2026-12-20T09:00:00Z',
      },
      {
        id: 21,
        employee_code: 'EMP0021',
        name: 'Sunita Sharma',
        email: 'sunita@ednorealty.com',
        city_name: null,
        status: 'active',
        last_login_at: '2026-12-19T17:40:00Z',
      },
    ],
    created_at: '2026-10-01T00:00:00Z',
    updated_at: '2026-12-20T09:00:00Z',
  },
  {
    id: 4,
    name: 'Marketing',
    slug: 'marketing',
    description: 'Campaign tracking, lead acquisition sources, and marketing reports',
    role_category: 'external',
    created_by_type: 'system',
    is_system: true,
    is_active: true,
    permissions: [
      'city.view',
      'project.view',
      'lead.view',
      'lead.create',
      'lead.export',
      'report.view',
      'report.export',
      'communication.view',
      'communication.create',
      'communication.export',
    ],
    users: [
      {
        id: 30,
        employee_code: 'EMP0030',
        name: 'Karan Malhotra',
        email: 'karan@ednorealty.com',
        city_name: null,
        status: 'active',
        last_login_at: '2026-12-20T08:30:00Z',
      },
    ],
    created_at: '2026-10-01T00:00:00Z',
    updated_at: '2026-12-10T11:00:00Z',
  },
  {
    id: 5,
    name: 'HR Manager',
    slug: 'hr_manager',
    description: 'Internal employee onboarding, profiles, and user lifecycle management',
    role_category: 'external',
    created_by_type: 'system',
    is_system: true,
    is_active: true,
    permissions: [
      'city.view',
      'user.view',
      'user.create',
      'user.update',
      'role.view',
      'report.view',
      'audit.view',
    ],
    users: [
      {
        id: 40,
        employee_code: 'EMP0040',
        name: 'Meera Nair',
        email: 'meera@ednorealty.com',
        city_name: null,
        status: 'active',
        last_login_at: '2026-12-20T09:10:00Z',
      },
    ],
    created_at: '2026-10-01T00:00:00Z',
    updated_at: '2026-12-08T10:30:00Z',
  },
  {
    id: 10,
    name: 'Finance Manager',
    slug: 'finance_manager',
    description: 'Custom external role for regional finance approvals and exports',
    role_category: 'external',
    created_by_type: 'super_admin',
    is_system: false,
    is_active: true,
    permissions: [
      'city.view',
      'finance.view',
      'finance.export',
      'builder_commission.view',
      'builder_commission.export',
      'partner_commission.view',
      'partner_payout.view',
      'report.view',
      'report.export',
    ],
    users: [],
    created_at: '2026-12-15T10:00:00Z',
    updated_at: '2026-12-15T10:00:00Z',
  },

  // Internal Roles (4 system — Super Admin view only)
  {
    id: 6,
    name: 'Call Center Manager',
    slug: 'call_center_manager',
    description: 'Oversees call center team, lead qualification, and SLA escalation',
    role_category: 'internal',
    created_by_type: 'system',
    is_system: true,
    is_active: true,
    permissions: [
      'lead.view',
      'lead.update',
      'lead.assign',
      'lead.export',
      'site_visit.view',
      'site_visit.create',
      'communication.view',
      'communication.create',
      'report.view',
    ],
    users: [
      {
        id: 50,
        employee_code: 'EMP0050',
        name: 'Neha Desai',
        email: 'neha.d@ednorealty.com',
        city_name: 'Surat',
        status: 'active',
        last_login_at: '2026-12-20T09:50:00Z',
      },
    ],
    created_at: '2026-10-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  },
  {
    id: 7,
    name: 'Call Center Executive',
    slug: 'call_center_executive',
    description: 'First-call qualification, follow-ups, and site visit scheduling',
    role_category: 'internal',
    created_by_type: 'system',
    is_system: true,
    is_active: true,
    permissions: [
      'project.view',
      'lead.view',
      'lead.update',
      'site_visit.view',
      'site_visit.create',
      'communication.view',
      'communication.create',
    ],
    users: [
      {
        id: 60,
        employee_code: 'EMP0060',
        name: 'Priya Singh',
        email: 'priya.cc@ednorealty.com',
        city_name: 'Pune',
        status: 'active',
        last_login_at: '2026-12-20T10:12:00Z',
      },
    ],
    created_at: '2026-10-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  },
  {
    id: 8,
    name: 'Sales Manager',
    slug: 'sales_manager',
    description: 'Leads field sales executives, site visits, and booking closures',
    role_category: 'internal',
    created_by_type: 'system',
    is_system: true,
    is_active: true,
    permissions: [
      'project.view',
      'unit.view',
      'lead.view',
      'lead.update',
      'lead.assign',
      'site_visit.view',
      'site_visit.create',
      'site_visit.update',
      'site_visit.assign',
      'booking.view',
      'booking.create',
      'booking.update',
      'report.view',
    ],
    users: [
      {
        id: 70,
        employee_code: 'EMP0070',
        name: 'Rohan Patel',
        email: 'rohan@ednorealty.com',
        city_name: 'Mumbai',
        status: 'active',
        last_login_at: '2026-12-20T09:42:00Z',
      },
    ],
    created_at: '2026-10-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  },
  {
    id: 9,
    name: 'Sales Executive',
    slug: 'sales_executive',
    description: 'Conducts site visits and assists buyers through booking completion',
    role_category: 'internal',
    created_by_type: 'system',
    is_system: true,
    is_active: true,
    permissions: [
      'project.view',
      'unit.view',
      'lead.view',
      'lead.update',
      'site_visit.view',
      'site_visit.update',
      'booking.view',
      'booking.create',
    ],
    users: [
      {
        id: 80,
        employee_code: 'EMP0080',
        name: 'Amit Kumar',
        email: 'amit.k@ednorealty.com',
        city_name: 'Ahmedabad',
        status: 'active',
        last_login_at: '2026-12-20T10:05:00Z',
      },
    ],
    created_at: '2026-10-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  },
];

export const INITIAL_ROLE_AUDIT_LOGS: RoleAuditLog[] = [
  {
    id: 'ra-1',
    role_id: 3,
    action: 'permission_update',
    summary: 'Permission updated (27 → 28)',
    actor: 'Super Admin',
    timestamp: '2026-12-20T09:00:00Z',
    added: ['report.export'],
    removed: [],
  },
  {
    id: 'ra-2',
    role_id: 3,
    action: 'create',
    summary: 'System role seeded: Accountant',
    actor: 'System',
    timestamp: '2026-10-01T00:00:00Z',
  },
  {
    id: 'ra-3',
    role_id: 10,
    action: 'create',
    summary: 'Custom external role created: Finance Manager (9 permissions)',
    actor: 'Super Admin',
    timestamp: '2026-12-15T10:00:00Z',
  },
];
