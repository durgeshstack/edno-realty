import { CcManagerAccountService } from '../cc-manager-account/cc-manager-account.service.js';
import {
  SE_NOTIFICATION_CATEGORIES,
  SE_NOTIFICATION_TYPE_DISPLAY,
  SE_NOTIFICATION_TYPES,
} from './sales-executive-account.constants.js';

export const salesExecutiveAccountService = new CcManagerAccountService({
  notificationTypes: SE_NOTIFICATION_TYPES,
  notificationCategories: SE_NOTIFICATION_CATEGORIES,
  notificationTypeDisplay: SE_NOTIFICATION_TYPE_DISPLAY,
  leadLinkPrefix: '/crm/sales-executive/leads',
  siteVisitLinkPrefix: '/crm/sales-executive/site-visits',
  accountNotificationsLink: '/crm/sales-executive/account?tab=notifications',
  defaultRoleName: 'Sales Executive',
  defaultManagerRoleName: 'Sales Manager',
});
