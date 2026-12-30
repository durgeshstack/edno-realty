import type { LucideIcon } from 'lucide-react';
import {
  BarChart3,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  CreditCard,
  FileText,
  FolderKanban,
  Landmark,
  LayoutDashboard,
  MapPin,
  Package,
  Palette,
  Phone,
  RotateCcw,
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
  Megaphone,
  MessageCircleQuestion,
  Star,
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
    case 'accountant':
      return '/accountant/dashboard';
    case 'customer':
      return '/account';
    default:
      return '/dashboard';
  }
}

/**
 * Resolves the role-appropriate login portal path for redirects on logout or 401.
 */
export function getRoleLoginPath(role?: string | null): string {
  switch (role) {
    case 'builder':
      return '/builders';
    case 'partner':
      return '/partners';
    case 'customer':
      return '/login';
    case 'super_admin':
    case 'city_admin':
    case 'accountant':
    case 'sales_executive':
    case 'sales_manager':
    case 'call_center_executive':
    case 'call_center_manager':
      return '/staff/login';
    default:
      return '/staff/login';
  }
}

export function getLoginPathForPathname(pathname?: string | null): string {
  if (!pathname) return '/staff/login';
  if (pathname === '/builder' || pathname.startsWith('/builder/')) {
    return '/builders';
  }
  if (pathname === '/partner' || pathname.startsWith('/partner/')) {
    return '/partners';
  }
  if (pathname === '/account' || pathname.startsWith('/account/')) {
    return '/login';
  }
  return '/staff/login';
}

/**
 * Legacy / default navigation config used by the generic foundation shell.
 */
export const NAVIGATION_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', href: '/dashboard', icon: LayoutDashboard },
  { id: 'super-admin', label: 'Super Admin', href: '/super-admin/dashboard', icon: ShieldCheck },
  { id: 'city-admin', label: 'City Admin', href: '/city-admin/dashboard', icon: Building2 },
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
        label: 'Overview',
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
        id: 'projects-inventory',
        label: 'Projects & Inventory',
        items: [
          {
            id: 'projects',
            label: 'Projects',
            href: '/city-admin/projects',
            icon: FolderKanban,
            children: [
              { id: 'all-projects', label: 'All Projects', href: '/city-admin/projects' },
              {
                id: 'project-approvals',
                label: 'Approval Queue',
                href: '/city-admin/projects/approvals',
              },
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
          {
            id: 'city-curated-collections',
            label: 'Curated Collections',
            href: '/city-admin/curated-collections',
            icon: Layers,
          },
        ],
      },
      {
        id: 'operations',
        label: 'CRM & Sales',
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
          {
            id: 'city-project-faqs',
            label: 'Project FAQs',
            href: '/city-admin/faqs',
            icon: MessageCircleQuestion,
          },
          {
            id: 'city-reviews',
            label: 'Reviews & Ratings',
            href: '/city-admin/reviews',
            icon: Star,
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
        label: 'System',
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
            id: 'partner-commission-rule',
            label: 'Commission Rule',
            href: '/partner/commission-rules',
            icon: ScrollText,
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
          {
            id: 'builder-commission-rule',
            label: 'Commission Rule',
            href: '/builder/commission-rules',
            icon: ScrollText,
          },
          {
            id: 'builder-lead-charges',
            label: 'My Lead',
            href: '/builder/lead-charges',
            icon: Banknote,
          },
          {
            id: 'builder-advertisements',
            label: 'Advertisement Management',
            href: '/builder/advertisements',
            icon: Megaphone,
          },
          {
            id: 'builder-project-faqs',
            label: 'Project FAQs',
            href: '/builder/faqs',
            icon: MessageCircleQuestion,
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
        label: 'Overview',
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
        id: 'platform-masters',
        label: 'Platform & Masters',
        items: [
          { id: 'cities', label: 'Cities', href: '/super-admin/cities', icon: MapPin },
          { id: 'builders', label: 'Builders', href: '/super-admin/builders', icon: Building2 },
          { id: 'partners', label: 'Partners', href: '/super-admin/partners', icon: Users },
          {
            id: 'partner-approvals',
            label: 'Partner Approvals',
            href: '/super-admin/partners/pending',
            icon: CheckCircle2,
          },
        ],
      },
      {
        id: 'projects-merchandising',
        label: 'Projects & Merchandising',
        items: [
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
            id: 'sa-curated-collections',
            label: 'Curated Collections',
            href: '/super-admin/curated-collections',
            icon: Layers,
          },
          {
            id: 'sa-festive-themes',
            label: 'Festive Themes',
            href: '/super-admin/festive-themes',
            icon: Palette,
          },
          {
            id: 'sa-advertisements',
            label: 'Advertisement Management',
            href: '/super-admin/advertisements',
            icon: Megaphone,
          },
        ],
      },
      {
        id: 'crm-sales',
        label: 'CRM & Sales',
        items: [
          { id: 'sa-leads', label: 'Leads', href: '/super-admin/leads', icon: UserPlus },
          { id: 'sa-customers', label: 'Customers', href: '/super-admin/customers', icon: Users },
          {
            id: 'sa-bookings',
            label: 'Bookings',
            href: '/super-admin/bookings',
            icon: CheckCircle2,
          },
          {
            id: 'sa-project-faqs',
            label: 'Project FAQs',
            href: '/super-admin/faqs',
            icon: MessageCircleQuestion,
          },
          {
            id: 'sa-reviews',
            label: 'Reviews & Ratings',
            href: '/super-admin/reviews',
            icon: Star,
          },
        ],
      },
      {
        id: 'commission-rules',
        label: 'Commission Rules',
        items: [
          {
            id: 'sa-builder-commission-rules',
            label: 'Builder Commission Rule',
            href: '/super-admin/builder-commission-rules',
            icon: ScrollText,
          },
          {
            id: 'sa-partner-commission-rules',
            label: 'Partner Commission Rule',
            href: '/super-admin/partner-commission-rules',
            icon: Handshake,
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
            id: 'sa-builder-commissions',
            label: 'Builder Commissions',
            href: '/super-admin/finance/builder-commissions',
            icon: Building2,
          },
          {
            id: 'sa-lead-sales',
            label: 'Lead Sales',
            href: '/super-admin/finance/lead-sales',
            icon: Banknote,
          },
          {
            id: 'sa-payouts',
            label: 'Payout Requests',
            href: '/super-admin/finance/payouts',
            icon: Banknote,
          },
          {
            id: 'sa-clawbacks',
            label: 'Clawbacks',
            href: '/super-admin/finance/clawbacks',
            icon: RotateCcw,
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
        label: 'Reports',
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
        label: 'Access & System',
        items: [
          {
            id: 'sa-users',
            label: 'Users',
            href: '/super-admin/users',
            icon: Users,
          },
          { id: 'roles', label: 'Roles & Permissions', href: '/super-admin/roles', icon: ShieldCheck },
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

/**
 * Accountant Portal sidebar configuration.
 */
export function getAccountantSidebarConfig(subtitle = 'Finance Portal'): SidebarConfig {
  return {
    header: {
      title: 'Accountant',
      subtitle,
      icon: Wallet,
    },
    sections: [
      {
        id: 'acc-main',
        label: 'Overview',
        items: [
          {
            id: 'acc-dashboard',
            label: 'Dashboard',
            href: '/accountant/dashboard',
            icon: LayoutDashboard,
          },
        ],
      },
      {
        id: 'acc-commission',
        label: 'Commissions & Payouts',
        items: [
          {
            id: 'acc-builder-commission',
            label: 'Builder Commission',
            href: '/accountant/builder-commissions',
            icon: Wallet,
          },
          {
            id: 'acc-builder-commission-rule',
            label: 'Builder Commission Rule',
            href: '/accountant/builder-commission-rules',
            icon: ScrollText,
          },
          {
            id: 'acc-lead-sales',
            label: 'Lead Sales',
            href: '/accountant/lead-sales',
            icon: Banknote,
          },
          {
            id: 'acc-partner-commission',
            label: 'Partner Commission',
            href: '/accountant/partner-commissions',
            icon: Handshake,
          },
          {
            id: 'acc-partner-commission-rule',
            label: 'Partner Commission Rule',
            href: '/accountant/partner-commission-rules',
            icon: ScrollText,
          },
          {
            id: 'acc-partner-payouts',
            label: 'Partner Payouts',
            href: '/accountant/partner-payouts',
            icon: Banknote,
          },
          {
            id: 'acc-clawbacks',
            label: 'Clawbacks',
            href: '/accountant/clawbacks',
            icon: RotateCcw,
          },
        ],
      },
      {
        id: 'acc-finance-erp',
        label: 'Accounting & ERP',
        items: [
          {
            id: 'acc-invoices',
            label: 'Invoices',
            href: '/accountant/invoices',
            icon: FileText,
          },
          {
            id: 'acc-expenses',
            label: 'Expenses',
            href: '/accountant/expenses',
            icon: CreditCard,
          },
          {
            id: 'acc-gst-tds',
            label: 'GST / TDS',
            href: '/accountant/gst-tds',
            icon: Landmark,
          },
          {
            id: 'acc-bank-transactions',
            label: 'Bank Transactions',
            href: '/accountant/bank-transactions',
            icon: Building2,
          },
          {
            id: 'acc-journal-entries',
            label: 'Journal Entries (View)',
            href: '/accountant/journal-entries',
            icon: BookOpen,
          },
        ],
      },
      {
        id: 'acc-reports',
        label: 'Reports',
        items: [
          {
            id: 'acc-reports-center',
            label: 'Reports Center',
            href: '/accountant/reports',
            icon: BarChart3,
            children: [
              { id: 'acc-rep-trial-balance', label: 'Trial Balance', href: '/accountant/reports/trial-balance' },
              { id: 'acc-rep-balance-sheet', label: 'Balance Sheet', href: '/accountant/reports/balance-sheet' },
              { id: 'acc-rep-profit-loss', label: 'Profit & Loss', href: '/accountant/reports/profit-loss' },
              { id: 'acc-rep-party-ledger', label: 'Party Ledger', href: '/accountant/reports/party-ledger' },
              { id: 'acc-rep-receivable-aging', label: 'Receivable Aging', href: '/accountant/reports/receivable-aging' },
              { id: 'acc-rep-payable-aging', label: 'Payable Aging', href: '/accountant/reports/payable-aging' },
              { id: 'acc-rep-gst', label: 'GST Reports', href: '/accountant/reports/gst-reports' },
              { id: 'acc-rep-tds', label: 'TDS Reports', href: '/accountant/reports/tds-reports' },
              { id: 'acc-rep-builder-comm', label: 'Builder Commission Report', href: '/accountant/reports/builder-commission' },
              { id: 'acc-rep-partner-payout', label: 'Partner Payout Report', href: '/accountant/reports/partner-payout' },
            ],
          },
        ],
      },
      {
        id: 'acc-admin',
        label: 'Account',
        items: [
          {
            id: 'acc-account',
            label: 'Account',
            href: '/accountant/account',
            icon: User,
            children: [
              { id: 'acc-account-profile', label: 'Profile', href: '/accountant/account/profile' },
              { id: 'acc-account-security', label: 'Security', href: '/accountant/account/security' },
              { id: 'acc-account-notifications', label: 'Notifications', href: '/accountant/account/notifications' },
            ],
          },
        ],
      },
    ],
    footerItems: [
      {
        id: 'acc-footer-notifications',
        label: 'Notifications',
        href: '/accountant/account/notifications',
        icon: Bell,
      },
      { id: 'acc-logout', label: 'Logout', icon: ShieldCheck, action: 'logout' },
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
