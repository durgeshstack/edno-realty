import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { hashToken } from '../../core/security/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import {
  ccmAccountIdParamSchema,
  ccmChangePasswordSchema,
  ccmConfirm2faSchema,
  ccmDisable2faSchema,
  ccmEmailSendOtpSchema,
  ccmEmailVerifyOtpSchema,
  ccmLoginHistoryQuerySchema,
  ccmMobileSendOtpSchema,
  ccmMobileVerifyOtpSchema,
  ccmNotificationsQuerySchema,
  ccmRegenerateBackupCodesSchema,
  ccmUpdateBasicProfileSchema,
} from '../cc-manager-account/cc-manager-account.schema.js';
import { CcManagerAccountService } from '../cc-manager-account/cc-manager-account.service.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import { getSmAuditMeta, getSmScopeFromRequest } from '../sales-manager-dashboard/sales-manager-scope.js';

export const SM_NOTIFICATION_TYPES = [
  { value: 'lead_assigned', label: 'Lead Assigned', category: 'leads' },
  { value: 'lead_escalated', label: 'Lead Escalated', category: 'leads' },
  { value: 'site_visit_scheduled', label: 'Site Visit Scheduled', category: 'site_visits' },
  { value: 'booking_created', label: 'Booking Created', category: 'bookings' },
  { value: 'booking_builder_confirmed', label: 'Builder Confirmed Booking', category: 'bookings' },
  { value: 'booking_cancelled', label: 'Booking Cancelled', category: 'bookings' },
  { value: 'account_email_changed', label: 'Email Changed', category: 'account' },
  { value: 'welcome', label: 'Welcome', category: 'account' },
] as const;

export const SM_NOTIFICATION_CATEGORIES = [
  { value: 'leads', label: 'Leads' },
  { value: 'site_visits', label: 'Site Visits' },
  { value: 'bookings', label: 'Bookings' },
  { value: 'account', label: 'Account' },
] as const;

export const salesManagerAccountService = new CcManagerAccountService({
  notificationTypes: SM_NOTIFICATION_TYPES,
  notificationCategories: SM_NOTIFICATION_CATEGORIES,
  notificationTypeDisplay: Object.fromEntries(SM_NOTIFICATION_TYPES.map((t) => [t.value, t.label])),
  leadLinkPrefix: '/crm/sales-manager/leads',
  siteVisitLinkPrefix: '/crm/sales-manager/site-visits',
  accountNotificationsLink: '/crm/sales-manager/account?tab=notifications',
  defaultRoleName: 'Sales Manager',
  defaultManagerRoleName: 'City Admin',
});

function getCurrentTokenHash(request: FastifyRequest): string | null {
  const cookieToken = request.cookies?.refreshToken ?? request.cookies?.refresh_token ?? null;
  return typeof cookieToken === 'string' && cookieToken.trim() ? hashToken(cookieToken.trim()) : null;
}

export async function salesManagerAccountRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('sales_manager')];

  // Profile (6)
  app.get('/profile', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) =>
    sendSuccess(reply, await salesManagerAccountService.getProfile(await getSmScopeFromRequest(req)), 'Profile retrieved'));
  app.patch('/profile/basic', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const res = await salesManagerAccountService.updateBasicProfile(await getSmScopeFromRequest(req), parseOrThrow(ccmUpdateBasicProfileSchema, req.body ?? {}), getSmAuditMeta(req));
    return sendSuccess(reply, res, res.message);
  });
  app.post('/profile/email/send-otp', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const res = await salesManagerAccountService.sendEmailChangeOtp(await getSmScopeFromRequest(req), parseOrThrow(ccmEmailSendOtpSchema, req.body ?? {}).new_email);
    return sendSuccess(reply, res, res.message);
  });
  app.post('/profile/email/verify-otp', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const res = await salesManagerAccountService.verifyEmailChangeOtp(await getSmScopeFromRequest(req), parseOrThrow(ccmEmailVerifyOtpSchema, req.body ?? {}), getSmAuditMeta(req));
    return sendSuccess(reply, res, res.message);
  });
  app.post('/profile/mobile/send-otp', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const res = await salesManagerAccountService.sendMobileChangeOtp(await getSmScopeFromRequest(req), parseOrThrow(ccmMobileSendOtpSchema, req.body ?? {}).new_mobile);
    return sendSuccess(reply, res, res.message);
  });
  app.post('/profile/mobile/verify-otp', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const res = await salesManagerAccountService.verifyMobileChangeOtp(await getSmScopeFromRequest(req), parseOrThrow(ccmMobileVerifyOtpSchema, req.body ?? {}), getSmAuditMeta(req));
    return sendSuccess(reply, res, res.message);
  });

  // Security (10)
  app.get('/security/overview', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) =>
    sendSuccess(reply, await salesManagerAccountService.getSecurityOverview(await getSmScopeFromRequest(req)), 'Security overview retrieved'));
  app.post('/security/change-password', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const res = await salesManagerAccountService.changePassword(await getSmScopeFromRequest(req), getCurrentTokenHash(req), parseOrThrow(ccmChangePasswordSchema, req.body ?? {}), getSmAuditMeta(req));
    return sendSuccess(reply, res, res.message);
  });
  app.post('/security/2fa/setup', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) =>
    sendSuccess(reply, await salesManagerAccountService.setup2fa(await getSmScopeFromRequest(req)), '2FA setup initialized'));
  app.post('/security/2fa/confirm', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const res = await salesManagerAccountService.confirm2fa(await getSmScopeFromRequest(req), parseOrThrow(ccmConfirm2faSchema, req.body ?? {}).code, getSmAuditMeta(req));
    return sendSuccess(reply, res, res.message);
  });
  app.post('/security/2fa/disable', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const res = await salesManagerAccountService.disable2fa(await getSmScopeFromRequest(req), parseOrThrow(ccmDisable2faSchema, req.body ?? {}), getSmAuditMeta(req));
    return sendSuccess(reply, res, res.message);
  });
  app.post('/security/2fa/regenerate-backup-codes', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const res = await salesManagerAccountService.regenerateBackupCodes(await getSmScopeFromRequest(req), parseOrThrow(ccmRegenerateBackupCodesSchema, req.body ?? {}).password, getSmAuditMeta(req));
    return sendSuccess(reply, res, res.message);
  });
  app.get('/security/sessions', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) =>
    sendSuccess(reply, await salesManagerAccountService.listSessions(await getSmScopeFromRequest(req), getCurrentTokenHash(req)), 'Active sessions retrieved'));
  app.post('/security/sessions/logout-all', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const res = await salesManagerAccountService.logoutAllOtherSessions(await getSmScopeFromRequest(req), getCurrentTokenHash(req), getSmAuditMeta(req));
    return sendSuccess(reply, res, res.message);
  });
  app.post('/security/sessions/:id/logout', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const res = await salesManagerAccountService.logoutSession(await getSmScopeFromRequest(req), parseOrThrow(ccmAccountIdParamSchema, req.params).id, getCurrentTokenHash(req), getSmAuditMeta(req));
    return sendSuccess(reply, res, res.message);
  });
  app.get('/security/login-history', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) =>
    sendSuccess(reply, await salesManagerAccountService.listLoginHistory(await getSmScopeFromRequest(req), parseOrThrow(ccmLoginHistoryQuerySchema, req.query ?? {})), 'Login history retrieved'));

  // Notifications (8) — static before /:id
  app.get('/notifications', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) =>
    sendSuccess(reply, await salesManagerAccountService.listNotifications(await getSmScopeFromRequest(req), parseOrThrow(ccmNotificationsQuerySchema, req.query ?? {})), 'Notifications retrieved'));
  app.get('/notifications/recent', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) =>
    sendSuccess(reply, await salesManagerAccountService.getRecentNotifications(await getSmScopeFromRequest(req)), 'Recent notifications retrieved'));
  app.get('/notifications/unread-count', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) =>
    sendSuccess(reply, await salesManagerAccountService.getUnreadCount(await getSmScopeFromRequest(req)), 'Unread count retrieved'));
  app.get('/notifications/filters', { preHandler }, async (_req: FastifyRequest, reply: FastifyReply) =>
    sendSuccess(reply, salesManagerAccountService.getNotificationFilters(), 'Notification filters retrieved'));
  app.post('/notifications/mark-all-read', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const res = await salesManagerAccountService.markAllNotificationsRead(await getSmScopeFromRequest(req));
    return sendSuccess(reply, res, res.message);
  });
  app.get('/notifications/:id', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) =>
    sendSuccess(reply, await salesManagerAccountService.getNotificationDetail(await getSmScopeFromRequest(req), parseOrThrow(ccmAccountIdParamSchema, req.params).id), 'Notification retrieved'));
  app.patch('/notifications/:id/read', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) =>
    sendSuccess(reply, await salesManagerAccountService.markNotificationReadState(await getSmScopeFromRequest(req), parseOrThrow(ccmAccountIdParamSchema, req.params).id, true), 'Notification marked as read'));
  app.patch('/notifications/:id/unread', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) =>
    sendSuccess(reply, await salesManagerAccountService.markNotificationReadState(await getSmScopeFromRequest(req), parseOrThrow(ccmAccountIdParamSchema, req.params).id, false), 'Notification marked as unread'));
}
