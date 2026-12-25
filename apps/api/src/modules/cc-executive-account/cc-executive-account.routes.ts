import type { FastifyInstance } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { ccExecutiveAccountController } from './cc-executive-account.controller.js';

export async function ccExecutiveAccountRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('call_center_executive')];

  // Profile (6)
  app.get('/profile', { preHandler }, ccExecutiveAccountController.getProfile);
  app.patch('/profile/basic', { preHandler }, ccExecutiveAccountController.updateBasicProfile);
  app.post('/profile/email/send-otp', { preHandler }, ccExecutiveAccountController.sendEmailOtp);
  app.post('/profile/email/verify-otp', { preHandler }, ccExecutiveAccountController.verifyEmailOtp);
  app.post('/profile/mobile/send-otp', { preHandler }, ccExecutiveAccountController.sendMobileOtp);
  app.post('/profile/mobile/verify-otp', { preHandler }, ccExecutiveAccountController.verifyMobileOtp);

  // Security (10)
  app.get('/security/overview', { preHandler }, ccExecutiveAccountController.securityOverview);
  app.post('/security/change-password', { preHandler }, ccExecutiveAccountController.changePassword);
  app.post('/security/2fa/setup', { preHandler }, ccExecutiveAccountController.setup2fa);
  app.post('/security/2fa/confirm', { preHandler }, ccExecutiveAccountController.confirm2fa);
  app.post('/security/2fa/disable', { preHandler }, ccExecutiveAccountController.disable2fa);
  app.post(
    '/security/2fa/regenerate-backup-codes',
    { preHandler },
    ccExecutiveAccountController.regenerateBackupCodes,
  );
  app.get('/security/sessions', { preHandler }, ccExecutiveAccountController.listSessions);
  app.post('/security/sessions/logout-all', { preHandler }, ccExecutiveAccountController.logoutAllSessions);
  app.post('/security/sessions/:id/logout', { preHandler }, ccExecutiveAccountController.logoutSession);
  app.get('/security/login-history', { preHandler }, ccExecutiveAccountController.loginHistory);

  // Notifications (8) — static routes before /:id
  app.get('/notifications', { preHandler }, ccExecutiveAccountController.listNotifications);
  app.get('/notifications/recent', { preHandler }, ccExecutiveAccountController.recentNotifications);
  app.get('/notifications/unread-count', { preHandler }, ccExecutiveAccountController.unreadCount);
  app.get('/notifications/filters', { preHandler }, ccExecutiveAccountController.notificationFilters);
  app.post('/notifications/mark-all-read', { preHandler }, ccExecutiveAccountController.markAllRead);
  app.get('/notifications/:id', { preHandler }, ccExecutiveAccountController.notificationDetail);
  app.patch('/notifications/:id/read', { preHandler }, ccExecutiveAccountController.markRead);
  app.patch('/notifications/:id/unread', { preHandler }, ccExecutiveAccountController.markUnread);
}
