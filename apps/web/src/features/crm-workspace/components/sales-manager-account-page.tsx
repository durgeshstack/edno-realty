'use client';

import { smAccountApi } from '../api/cc-manager-account.api';
import { CcManagerAccountPage, type CrmAccountPageConfig } from './cc-manager-account-page';
import { SM_ALLOWED_ROLES, SM_NAV_ITEMS } from './sm-nav';

const SM_ACCOUNT_CONFIG: CrmAccountPageConfig = {
  workspaceTag: 'Sales Mgr',
  roleLabel: 'Sales Manager',
  allowedRoles: SM_ALLOWED_ROLES,
  navItems: SM_NAV_ITEMS,
  api: smAccountApi,
  queryKeyPrefix: 'sm-account',
  loginHistoryHref: '/crm/sales-manager/account/login-history',
  defaultManagerLabel: 'City Admin',
  notificationCategories: [
    { value: 'leads', label: 'Leads' },
    { value: 'site_visits', label: 'Site Visits' },
    { value: 'bookings', label: 'Bookings' },
    { value: 'account', label: 'Account' },
  ],
};

export function SalesManagerAccountPage() {
  return <CcManagerAccountPage config={SM_ACCOUNT_CONFIG} />;
}
