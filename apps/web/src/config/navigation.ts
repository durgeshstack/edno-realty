import type { LucideIcon } from 'lucide-react';
import {
  BarChart3,
  Building2,
  Calendar,
  CheckCircle2,
  FolderKanban,
  LayoutDashboard,
  MapPin,
  Package,
  Phone,
  ScrollText,
  Settings,
  ShieldCheck,
  Target,
  User,
  UserPlus,
  Users,
  Wallet,
  Banknote,
  Layers,
  Bell,
  Briefcase,
  Handshake,
} from 'lucide-react';

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon?: LucideIcon;
  roles?: string[];
  permissions?: string[];
  children?: NavItem[];
}

export interface SidebarSection {
  id: string;
  label?: string;
  items: NavItem[];
}

export interface SidebarHeaderConfig {
  title: string;
  subtitle?: string;
  icon: LucideIcon;
}

export interface SidebarConfig {
  header: SidebarHeaderConfig;
  sections: SidebarSection[];
  footerItems: Array<{
    id: string;
    label: string;
    href?: string;
    icon: LucideIcon;
    action?: 'logout';
  }>;
}

/**
 * Resolves the default post-login dashboard path for any role slug.
 */
export function getRoleDashboardPath(role?: string | null): string {
  switch (role) {
    case 'super_admin':
      return '/super-admin/dashboard';
    case 'city_admin':
      return '/city-admin/dashboard';
    case 'call_center_executive':
      return '/crm/call-center';
    case 'call_center_manager':
      return '/crm/call-center-manager';
    case 'sales_executive':
      return '/crm/sales';
    case 'sales_manager':
      return '/crm/sales-manager';
    case 'partner':
      return '/partner/dashboard';
    case 'builder':
      return '/builder/dashboard';
    default:
      return '/dashboard';
  }
}

/**
 * Legacy / default navigation config used by the generic foundation shell.
 */
export const NAVIGATION_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', href: '/dashboard', icon: LayoutDashboard },
  { id: 'super-admin', label: 'Super Admin', href: '/super-admin/dashboard', icon: ShieldCheck },
  { id: 'city-admin', label: 'City Admin', href: '/city-admin/dashboard', icon: Building2 },
  { id: 'foundation', label: 'UI Foundation', href: '/foundation', icon: Layers },
  { id: 'settings', label: 'Settings', href: '/settings', icon: Settings },
];

/**
 * City Admin sidebar configuration (reusable across any city by changing subtitle).
 */
export function getCityAdminSidebarConfig(cityName = 'Jaipur'): SidebarConfig {
  return {
    header: {
      title: 'City Admin',
      subtitle: `City: ${cityName}`,
      icon: Building2,
    },
    sections: [
      {
        id: 'main',
        items: [
          {
            id: 'dashboard',
            label: 'Dashboard',
            href: '/city-admin/dashboard',
            icon: LayoutDashboard,
          },
        ],
      },
      {
        id: 'team',
        label: 'Team',
        items: [
          {
            id: 'employees',
            label: 'Employees',
            href: '/city-admin/employees',
            icon: Users,
          },
        ],
      },
      {
        id: 'operations',
        label: 'Operations',
        items: [
          {
            id: 'leads',
            label: 'Leads',
            href: '/city-admin/leads',
            icon: Target,
            children: [
              { id: 'all-leads', label: 'All Leads', href: '/city-admin/leads' },
              { id: 'duplicate-queue', label: 'Duplicate Queue', href: '/city-admin/leads/duplicates' },
              {
                id: 'assignment-queue',
                label: 'Assignment Queue',
                href: '/city-admin/leads/assignments',
              },
            ],
          },
          {
            id: 'site-visits',
            label: 'Site Visits',
            href: '/city-admin/site-visits',
            icon: Calendar,
          },
          {
            id: 'bookings',
            label: 'Bookings',
            href: '/city-admin/bookings/verification',
            icon: CheckCircle2,
            children: [
              {
                id: 'booking-verification',
                label: 'Verification Queue',
                href: '/city-admin/bookings/verification',
              },
            ],
          },
          {
            id: 'customers',
            label: 'Customers',
            href: '/city-admin/customers',
            icon: User,
          },
        ],
      },
      {
        id: 'projects-inventory',
        label: 'Projects & Inventory',
        items: [
          {
            id: 'projects',
            label: 'Projects',
            href: '/city-admin/projects',
            icon: FolderKanban,
            children: [
              {
                id: 'project-approvals',
                label: 'Approval Queue',
                href: '/city-admin/projects/approvals',
              },
              { id: 'all-projects', label: 'All Projects', href: '/city-admin/projects' },
            ],
          },
          {
            id: 'inventory',
            label: 'Inventory',
            href: '/city-admin/inventory/verification',
            icon: Package,
            children: [
              {
                id: 'inventory-verification',
                label: 'Verification Queue',
                href: '/city-admin/inventory/verification',
              },
            ],
          },
        ],
      },
      {
        id: 'commission',
        label: 'Commission (View)',
        items: [
          {
            id: 'builder-commission',
            label: 'Builder Commission',
            href: '/city-admin/commissions/builder',
            icon: Wallet,
          },
          {
            id: 'partner-commission',
            label: 'Partner Commission',
            href: '/city-admin/commissions/partner',
            icon: Banknote,
          },
        ],
      },
      {
        id: 'communication',
        label: 'Communication',
        items: [
          {
            id: 'comm-log',
            label: 'Communication Log',
            href: '/city-admin/communications',
            icon: Phone,
          },
        ],
      },
      {
        id: 'reports',
        label: 'Reports',
        items: [
          {
            id: 'reports-center',
            label: 'Reports Center',
            href: '/reports',
            icon: BarChart3,
            children: [
              { id: 'all-reports', label: 'All Reports', href: '/reports' },
              { id: 'lead-report', label: 'Lead Funnel', href: '/reports/lead-funnel' },
              {
                id: 'lead-source-report',
                label: 'Lead Source',
                href: '/reports/lead-source',
              },
              { id: 'booking-report', label: 'Bookings', href: '/reports/booking' },
              {
                id: 'employee-perf',
                label: 'Employee Performance',
                href: '/reports/employee-performance',
              },
              {
                id: 'partner-perf',
                label: 'Partner Performance',
                href: '/reports/partner-performance',
              },
              {
                id: 'export-history',
                label: 'Export History',
                href: '/admin/export-history',
              },
            ],
          },
        ],
      },
      {
        id: 'admin',
        label: 'Admin',
        items: [
          {
            id: 'audit-logs',
            label: 'Audit Logs',
            href: '/admin/audit-logs',
            icon: ScrollText,
          },
          {
            id: 'city-settings',
            label: 'Settings',
            href: '/admin/settings',
            icon: Settings,
          },
        ],
      },
    ],
    footerItems: [
      { id: 'profile', label: 'Profile', href: '/city-admin/profile', icon: User },
      { id: 'logout', label: 'Logout', icon: ShieldCheck, action: 'logout' },
    ],
  };
}

/**
 * Partner Portal sidebar configuration (PP-01 to PP-09).
 */
export function getPartnerSidebarConfig(partnerName = 'Partner Portal', partnerCode?: string): SidebarConfig {
  return {
    header: {
      title: partnerName,
      subtitle: partnerCode ? `Code: ${partnerCode}` : 'Partner Workspace',
      icon: Handshake,
    },
    sections: [
      {
        id: 'partner-overview',
        label: 'Overview',
        items: [
          {
            id: 'partner-dashboard',
            label: 'Dashboard',
            href: '/partner/dashboard',
            icon: LayoutDashboard,
          },
        ],
      },
      {
        id: 'partner-operations',
        label: 'Business',
        items: [
          {
            id: 'partner-leads',
            label: 'Leads',
            href: '/partner/leads',
            icon: Target,
          },
          {
            id: 'partner-projects',
            label: 'Available Projects',
            href: '/partner/projects',
            icon: FolderKanban,
          },
          {
            id: 'partner-bookings',
            label: 'My Bookings',
            href: '/partner/bookings',
            icon: CheckCircle2,
          },
        ],
      },
      {
        id: 'partner-earnings',
        label: 'Earnings',
        items: [
          {
            id: 'partner-commission',
            label: 'My Commission',
            href: '/partner/commissions',
            icon: Wallet,
          },
          {
            id: 'partner-payouts',
            label: 'My Payouts',
            href: '/partner/payouts',
            icon: Banknote,
          },
        ],
      },
      {
        id: 'partner-account',
        label: 'Account',
        items: [
          {
            id: 'partner-profile',
            label: 'Profile',
            href: '/partner/profile',
            icon: Briefcase,
          },
          {
            id: 'partner-security',
            label: 'Security',
            href: '/partner/security',
            icon: ShieldCheck,
          },
          {
            id: 'partner-notifications',
            label: 'Notifications',
            href: '/partner/notifications',
            icon: Bell,
          },
        ],
      },
    ],
    footerItems: [
      { id: 'profile', label: 'Profile', href: '/partner/profile', icon: User },
      { id: 'logout', label: 'Logout', icon: ShieldCheck, action: 'logout' },
    ],
  };
}

export function getBuilderSidebarConfig(builderName = 'Builder Portal'): SidebarConfig {
  return {
    header: {
      title: 'Builder Portal',
      subtitle: builderName,
      icon: Building2,
    },
    sections: [
      {
        id: 'builder-main',
        label: 'Overview',
        items: [
          {
            id: 'builder-dashboard',
            label: 'Dashboard',
            href: '/builder/dashboard',
            icon: LayoutDashboard,
          },
        ],
      },
      {
        id: 'builder-projects-section',
        label: 'Projects',
        items: [
          {
            id: 'builder-projects',
            label: 'Projects',
            href: '/builder/projects',
            icon: FolderKanban,
          },
          {
            id: 'builder-inventory',
            label: 'Inventory',
            href: '/builder/inventory',
            icon: Package,
          },
        ],
      },
      {
        id: 'builder-sales-section',
        label: 'Sales',
        items: [
          {
            id: 'builder-bookings',
            label: 'Bookings',
            href: '/builder/bookings',
            icon: CheckCircle2,
          },
          {
            id: 'builder-commission',
            label: 'Commission',
            href: '/builder/commissions',
            icon: Wallet,
          },
        ],
      },
      {
        id: 'builder-account-section',
        label: 'Account',
        items: [
          {
            id: 'builder-profile',
            label: 'Profile',
            href: '/builder/profile',
            icon: User,
          },
          {
            id: 'builder-security',
            label: 'Security',
            href: '/builder/security',
            icon: ShieldCheck,
          },
          {
            id: 'builder-notifications',
            label: 'Notifications',
            href: '/builder/notifications',
            icon: Bell,
          },
        ],
      },
    ],
    footerItems: [
      { id: 'profile', label: 'Profile', href: '/builder/profile', icon: User },
      { id: 'logout', label: 'Logout', icon: ShieldCheck, action: 'logout' },
    ],
  };
}

/**
 * Super Admin sidebar configuration reusing the exact same AppSidebar component.
 */
export function getSuperAdminSidebarConfig(): SidebarConfig {
  return {
    header: {
      title: 'Super Admin',
      subtitle: 'All Cities',
      icon: ShieldCheck,
    },
    sections: [
      {
        id: 'main',
        items: [
          {
            id: 'sa-dashboard',
            label: 'Dashboard',
            href: '/super-admin/dashboard',
            icon: LayoutDashboard,
          },
        ],
      },
      {
        id: 'platform',
        label: 'Platform',
        items: [
          { id: 'cities', label: 'Cities', href: '/super-admin/cities', icon: MapPin },
          { id: 'builders', label: 'Builders', href: '/super-admin/builders', icon: Building2 },
          { id: 'sa-projects', label: 'Projects', href: '/super-admin/projects', icon: FolderKanban },
          {
            id: 'sa-project-approvals',
            label: 'Project Approvals',
            href: '/super-admin/projects/pending-approval',
            icon: CheckCircle2,
          },
          {
            id: 'sa-inventory-verification',
            label: 'Inventory Verification',
            href: '/super-admin/inventory/pending',
            icon: Package,
          },
          {
            id: 'sa-bookings',
            label: 'Bookings',
            href: '/super-admin/bookings',
            icon: CheckCircle2,
          },
          {
            id: 'sa-commission-rules',
            label: 'Commission Rules',
            href: '/super-admin/commission-rules',
            icon: Wallet,
          },
          {
            id: 'sa-campaign-bonuses',
            label: 'Campaign Bonuses',
            href: '/super-admin/campaign-bonuses',
            icon: Banknote,
          },
          { id: 'sa-leads', label: 'Leads', href: '/super-admin/leads', icon: UserPlus },
          { id: 'partners', label: 'Partners', href: '/super-admin/partners', icon: Users },
          {
            id: 'partner-approvals',
            label: 'Partner Approvals',
            href: '/super-admin/partners/pending',
            icon: CheckCircle2,
          },
          { id: 'roles', label: 'Roles & Permissions', href: '/super-admin/roles', icon: ShieldCheck },
          {
            id: 'city-admins',
            label: 'City Admins',
            href: '/super-admin/users/city-admins',
            icon: Users,
          },
          {
            id: 'external-users',
            label: 'External Users',
            href: '/super-admin/users/external',
            icon: Users,
          },
        ],
      },
      {
        id: 'finance',
        label: 'Finance & Accounting',
        items: [
          {
            id: 'sa-finance-overview',
            label: 'Finance Overview',
            href: '/super-admin/finance',
            icon: Wallet,
          },
          {
            id: 'sa-payouts',
            label: 'Payout Requests',
            href: '/super-admin/finance/payouts',
            icon: Banknote,
          },
          {
            id: 'sa-builder-commissions',
            label: 'Builder Commissions',
            href: '/super-admin/finance/builder-commissions',
            icon: Building2,
          },
          {
            id: 'sa-clawbacks',
            label: 'Clawbacks',
            href: '/super-admin/finance/clawbacks',
            icon: ScrollText,
          },
          {
            id: 'sa-transactions',
            label: 'Transactions & COA',
            href: '/super-admin/finance/transactions',
            icon: Layers,
          },
          {
            id: 'sa-financial-reports',
            label: 'Financial Reports',
            href: '/super-admin/finance/reports',
            icon: BarChart3,
          },
        ],
      },
      {
        id: 'sa-reports',
        label: 'Reports Center',
        items: [
          {
            id: 'sa-reports-hub',
            label: 'Reports Center',
            href: '/reports',
            icon: BarChart3,
          },
          {
            id: 'sa-export-history',
            label: 'Export History',
            href: '/admin/export-history',
            icon: ScrollText,
          },
        ],
      },
      {
        id: 'system',
        label: 'System',
        items: [
          { id: 'sa-audit', label: 'Audit Logs', href: '/admin/audit-logs', icon: ScrollText },
          { id: 'sa-login-history', label: 'Login History', href: '/admin/login-history', icon: ShieldCheck },
          { id: 'sa-settings', label: 'Settings', href: '/admin/settings', icon: Settings },
        ],
      },
    ],
    footerItems: [
      { id: 'sa-profile', label: 'Profile', href: '/super-admin/profile', icon: User },
      { id: 'sa-logout', label: 'Logout', icon: ShieldCheck, action: 'logout' },
    ],
  };
}

export function filterNavigation(
  items: NavItem[],
  user?: { role: string; permissions: string[] } | null,
): NavItem[] {
  return items
    .filter((item) => {
      if (!item.roles && !item.permissions) return true;
      if (!user) return true;
      if (user.role === 'super_admin') return true;
      if (item.roles && !item.roles.includes(user.role)) return false;
      if (item.permissions && !item.permissions.every((p) => user.permissions.includes(p))) {
        return false;
      }
      return true;
    })
    .map((item) => ({
      ...item,
      children: item.children ? filterNavigation(item.children, user) : undefined,
    }));
}

export function buildBreadcrumbs(pathname: string): Array<{ label: string; href: string }> {
  const segments = pathname.split('/').filter(Boolean);
  return segments.map((segment, index) => {
    const href = `/${segments.slice(0, index + 1).join('/')}`;
    const label = segment.replace(/-/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
    return { label, href };
  });
}
