import type { FastifyInstance } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { ccManagerAccountController } from './cc-manager-account.controller.js';

export async function ccManagerAccountRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('call_center_manager')];

  // Profile (6)
  app.get('/profile', { preHandler }, ccManagerAccountController.getProfile);
  app.patch('/profile/basic', { preHandler }, ccManagerAccountController.updateBasicProfile);
  app.post('/profile/email/send-otp', { preHandler }, ccManagerAccountController.sendEmailOtp);
  app.post('/profile/email/verify-otp', { preHandler }, ccManagerAccountController.verifyEmailOtp);
  app.post('/profile/mobile/send-otp', { preHandler }, ccManagerAccountController.sendMobileOtp);
  app.post('/profile/mobile/verify-otp', { preHandler }, ccManagerAccountController.verifyMobileOtp);

  // Security (10)
  app.get('/security/overview', { preHandler }, ccManagerAccountController.securityOverview);
  app.post('/security/change-password', { preHandler }, ccManagerAccountController.changePassword);
  app.post('/security/2fa/setup', { preHandler }, ccManagerAccountController.setup2fa);
  app.post('/security/2fa/confirm', { preHandler }, ccManagerAccountController.confirm2fa);
  app.post('/security/2fa/disable', { preHandler }, ccManagerAccountController.disable2fa);
  app.post(
    '/security/2fa/regenerate-backup-codes',
    { preHandler },
    ccManagerAccountController.regenerateBackupCodes,
  );
  app.get('/security/sessions', { preHandler }, ccManagerAccountController.listSessions);
  app.post('/security/sessions/logout-all', { preHandler }, ccManagerAccountController.logoutAllSessions);
  app.post('/security/sessions/:id/logout', { preHandler }, ccManagerAccountController.logoutSession);
  app.get('/security/login-history', { preHandler }, ccManagerAccountController.loginHistory);

  // Notifications (8) — static routes before /:id
  app.get('/notifications', { preHandler }, ccManagerAccountController.listNotifications);
  app.get('/notifications/recent', { preHandler }, ccManagerAccountController.recentNotifications);
  app.get('/notifications/unread-count', { preHandler }, ccManagerAccountController.unreadCount);
  app.get('/notifications/filters', { preHandler }, ccManagerAccountController.notificationFilters);
  app.post('/notifications/mark-all-read', { preHandler }, ccManagerAccountController.markAllRead);
  app.get('/notifications/:id', { preHandler }, ccManagerAccountController.notificationDetail);
  app.patch('/notifications/:id/read', { preHandler }, ccManagerAccountController.markRead);
  app.patch('/notifications/:id/unread', { preHandler }, ccManagerAccountController.markUnread);
}
