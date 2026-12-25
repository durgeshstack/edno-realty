'use client';

import {
  Activity,
  CalendarClock,
  LayoutDashboard,
  ListFilter,
  Phone,
  User,
} from 'lucide-react';
import { cceAccountApi } from '../api/cc-manager-account.api';
import { CcManagerLoginHistoryPage, type CrmLoginHistoryConfig } from './cc-manager-login-history-page';

const CCE_LOGIN_HISTORY_CONFIG: CrmLoginHistoryConfig = {
  workspaceTag: 'CC Exec',
  roleLabel: 'CC Executive',
  allowedRoles: ['call_center_executive'],
  navItems: [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, href: '/crm/call-center' },
    { id: 'my-leads', label: 'My Leads', icon: ListFilter, href: '/crm/cc-executive/leads' },
    { id: 'followups', label: "Today's Follow-ups", icon: CalendarClock, href: '/crm/cc-executive/leads?followup_due=today' },
    { id: 'new-leads', label: 'First Call Queue', icon: Phone, href: '/crm/cc-executive/leads?status=assigned' },
    { id: 'activity', label: 'My Activity', icon: Activity, href: '/crm/cc-executive/activity' },
    { id: 'account', label: 'My Account', icon: User, href: '/crm/cc-executive/account' },
  ],
  api: cceAccountApi,
  queryKeyPrefix: 'cce-account',
  backHref: '/crm/cc-executive/account?tab=security',
};

export function CcExecutiveLoginHistoryPage() {
  return <CcManagerLoginHistoryPage config={CCE_LOGIN_HISTORY_CONFIG} />;
}
