'use client';

import { smAccountApi } from '../api/cc-manager-account.api';
import { CcManagerLoginHistoryPage, type CrmLoginHistoryConfig } from './cc-manager-login-history-page';
import { SM_ALLOWED_ROLES, SM_NAV_ITEMS } from './sm-nav';

const SM_LOGIN_HISTORY_CONFIG: CrmLoginHistoryConfig = {
  workspaceTag: 'Sales Mgr',
  roleLabel: 'Sales Manager',
  allowedRoles: SM_ALLOWED_ROLES,
  navItems: SM_NAV_ITEMS,
  api: smAccountApi,
  queryKeyPrefix: 'sm-account',
  backHref: '/crm/sales-manager/account?tab=security',
};

export function SalesManagerLoginHistoryPage() {
  return <CcManagerLoginHistoryPage config={SM_LOGIN_HISTORY_CONFIG} />;
}
