import type {
  PermissionAction,
  PermissionActionMeta,
  PermissionDiffResult,
  PermissionModuleDef,
  RoleAuditLog,
  RoleRecord,
} from '../types';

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

export const INITIAL_ROLES: RoleRecord[] = [];

export const INITIAL_ROLE_AUDIT_LOGS: RoleAuditLog[] = [];
