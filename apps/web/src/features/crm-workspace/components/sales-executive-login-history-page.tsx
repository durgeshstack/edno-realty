'use client';

import {
  Activity,
  Building2,
  CalendarCheck,
  LayoutDashboard,
  ListFilter,
  User,
} from 'lucide-react';
import { seAccountApi } from '../api/cc-manager-account.api';
import { CcManagerLoginHistoryPage, type CrmLoginHistoryConfig } from './cc-manager-login-history-page';

const SE_LOGIN_HISTORY_CONFIG: CrmLoginHistoryConfig = {
  workspaceTag: 'Sales',
  roleLabel: 'Sales Executive',
  allowedRoles: ['sales_executive'],
  navItems: [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, href: '/crm/sales' },
    { id: 'my-leads', label: 'My Leads', icon: ListFilter, href: '/crm/sales-executive/leads' },
    { id: 'site-visits', label: 'Site Visits', icon: CalendarCheck, href: '/crm/sales-executive/site-visits' },
    { id: 'bookings', label: 'Bookings', icon: Building2, href: '/crm/sales-executive/bookings' },
    { id: 'activity', label: 'Activity Feed', icon: Activity, href: '/crm/sales-executive/activity' },
    { id: 'account', label: 'My Account', icon: User, href: '/crm/sales-executive/account' },
  ],
  api: seAccountApi,
  queryKeyPrefix: 'se-account',
  backHref: '/crm/sales-executive/account?tab=security',
};

export function SalesExecutiveLoginHistoryPage() {
  return <CcManagerLoginHistoryPage config={SE_LOGIN_HISTORY_CONFIG} />;
}
