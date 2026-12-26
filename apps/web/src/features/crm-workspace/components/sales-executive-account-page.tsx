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
import { CcManagerAccountPage, type CrmAccountPageConfig } from './cc-manager-account-page';

const SE_ACCOUNT_PAGE_CONFIG: CrmAccountPageConfig = {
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
  loginHistoryHref: '/crm/sales-executive/account/login-history',
  defaultManagerLabel: 'Sales Manager',
  notificationCategories: [
    { value: 'leads', label: 'Leads' },
    { value: 'site_visits', label: 'Site Visits' },
    { value: 'bookings', label: 'Bookings' },
    { value: 'account', label: 'Account' },
  ],
};

export function SalesExecutiveAccountPage() {
  return <CcManagerAccountPage config={SE_ACCOUNT_PAGE_CONFIG} />;
}
