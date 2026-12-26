'use client';

import {
  BarChart3,
  Building2,
  CalendarCheck,
  LayoutDashboard,
  ListChecks,
  User,
  Users,
} from 'lucide-react';
import type { CrmNavItem } from './crm-shell';

export const SM_ALLOWED_ROLES = ['sales_manager'] as const;

export const SM_NAV_ITEMS: CrmNavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, href: '/crm/sales-manager' },
  { id: 'leads', label: 'Sales Queue', icon: ListChecks, href: '/crm/sales-manager/leads' },
  { id: 'team', label: 'Sales Team', icon: Users, href: '/crm/sales-manager/team' },
  { id: 'site-visits', label: 'Site Visits', icon: CalendarCheck, href: '/crm/sales-manager/site-visits' },
  { id: 'bookings', label: 'Bookings', icon: Building2, href: '/crm/sales-manager/bookings' },
  { id: 'reports', label: 'Reports', icon: BarChart3, href: '/crm/sales-manager/reports' },
  { id: 'account', label: 'My Account', icon: User, href: '/crm/sales-manager/account' },
];
