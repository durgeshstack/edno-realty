import { CcManagerAccountService } from '../cc-manager-account/cc-manager-account.service.js';
import {
  CCE_NOTIFICATION_CATEGORIES,
  CCE_NOTIFICATION_TYPE_DISPLAY,
  CCE_NOTIFICATION_TYPES,
} from './cc-executive-account.constants.js';

export const ccExecutiveAccountService = new CcManagerAccountService({
  notificationTypes: CCE_NOTIFICATION_TYPES,
  notificationCategories: CCE_NOTIFICATION_CATEGORIES,
  notificationTypeDisplay: CCE_NOTIFICATION_TYPE_DISPLAY,
  leadLinkPrefix: '/crm/cc-executive/leads',
  accountNotificationsLink: '/crm/cc-executive/account?tab=notifications',
  defaultRoleName: 'Call Center Executive',
  defaultManagerRoleName: 'Call Center Manager',
});
