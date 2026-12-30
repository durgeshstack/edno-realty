import type { CrmNavItem } from './crm-shell';

interface CrmGroupSpec {
  label: string;
  itemIds: readonly string[];
}

export interface CrmNavGroup {
  label: string;
  items: CrmNavItem[];
}

const ROLE_GROUP_SPECS: Record<string, readonly CrmGroupSpec[]> = {
  call_center_executive: [
    { label: 'Overview', itemIds: ['dashboard', 'overview'] },
    { label: 'Lead Queues', itemIds: ['my-leads', 'new-leads', 'followups'] },
    { label: 'Activity', itemIds: ['activity'] },
    { label: 'Account', itemIds: ['account'] },
  ],
  call_center_manager: [
    { label: 'Overview', itemIds: ['overview', 'dashboard'] },
    { label: 'Lead Operations', itemIds: ['leads', 'sla', 'followups'] },
    { label: 'Team', itemIds: ['team'] },
    { label: 'Analytics', itemIds: ['reports'] },
    { label: 'Account', itemIds: ['account'] },
  ],
  sales_executive: [
    { label: 'Overview', itemIds: ['dashboard', 'overview'] },
    { label: 'Leads & Visits', itemIds: ['my-leads', 'new-leads', 'today-visits', 'site-visits'] },
    { label: 'Bookings', itemIds: ['bookings'] },
    { label: 'Activity', itemIds: ['activity'] },
    { label: 'Account', itemIds: ['account'] },
  ],
  sales_manager: [
    { label: 'Overview', itemIds: ['dashboard', 'overview'] },
    { label: 'Sales Operations', itemIds: ['leads', 'site-visits', 'bookings'] },
    { label: 'Team', itemIds: ['team'] },
    { label: 'Analytics', itemIds: ['reports'] },
    { label: 'Account', itemIds: ['account'] },
  ],
};

/**
 * Sorts and groups CRM sidebar nav items into a consistent hierarchy per role.
 */
export function groupCrmNavItems(items: CrmNavItem[], role: string): CrmNavGroup[] {
  const specs = ROLE_GROUP_SPECS[role];
  if (!specs) {
    return [{ label: '', items }];
  }

  const byId = new Map<string, CrmNavItem>();
  for (const item of items) {
    byId.set(item.id, item);
  }

  const used = new Set<string>();
  const groups: CrmNavGroup[] = [];

  for (const spec of specs) {
    const groupItems: CrmNavItem[] = [];
    for (const id of spec.itemIds) {
      const found = byId.get(id);
      if (found && !used.has(id)) {
        groupItems.push(found);
        used.add(id);
      }
    }
    if (groupItems.length > 0) {
      groups.push({ label: spec.label, items: groupItems });
    }
  }

  const remaining = items.filter((item) => !used.has(item.id));
  if (remaining.length > 0) {
    groups.push({ label: 'Other', items: remaining });
  }

  return groups;
}
