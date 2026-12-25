import type { FastifyInstance } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { salesExecutiveAccountController } from './sales-executive-account.controller.js';

export async function salesExecutiveAccountRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('sales_executive')];

  // Profile (6)
  app.get('/profile', { preHandler }, salesExecutiveAccountController.getProfile);
  app.patch('/profile/basic', { preHandler }, salesExecutiveAccountController.updateBasicProfile);
  app.post('/profile/email/send-otp', { preHandler }, salesExecutiveAccountController.sendEmailOtp);
  app.post('/profile/email/verify-otp', { preHandler }, salesExecutiveAccountController.verifyEmailOtp);
  app.post('/profile/mobile/send-otp', { preHandler }, salesExecutiveAccountController.sendMobileOtp);
  app.post('/profile/mobile/verify-otp', { preHandler }, salesExecutiveAccountController.verifyMobileOtp);

  // Security (10)
  app.get('/security/overview', { preHandler }, salesExecutiveAccountController.securityOverview);
  app.post('/security/change-password', { preHandler }, salesExecutiveAccountController.changePassword);
  app.post('/security/2fa/setup', { preHandler }, salesExecutiveAccountController.setup2fa);
  app.post('/security/2fa/confirm', { preHandler }, salesExecutiveAccountController.confirm2fa);
  app.post('/security/2fa/disable', { preHandler }, salesExecutiveAccountController.disable2fa);
  app.post(
    '/security/2fa/regenerate-backup-codes',
    { preHandler },
    salesExecutiveAccountController.regenerateBackupCodes,
  );
  app.get('/security/sessions', { preHandler }, salesExecutiveAccountController.listSessions);
  app.post('/security/sessions/logout-all', { preHandler }, salesExecutiveAccountController.logoutAllSessions);
  app.post('/security/sessions/:id/logout', { preHandler }, salesExecutiveAccountController.logoutSession);
  app.get('/security/login-history', { preHandler }, salesExecutiveAccountController.loginHistory);

  // Notifications (8) — static routes before /:id
  app.get('/notifications', { preHandler }, salesExecutiveAccountController.listNotifications);
  app.get('/notifications/recent', { preHandler }, salesExecutiveAccountController.recentNotifications);
  app.get('/notifications/unread-count', { preHandler }, salesExecutiveAccountController.unreadCount);
  app.get('/notifications/filters', { preHandler }, salesExecutiveAccountController.notificationFilters);
  app.post('/notifications/mark-all-read', { preHandler }, salesExecutiveAccountController.markAllRead);
  app.get('/notifications/:id', { preHandler }, salesExecutiveAccountController.notificationDetail);
  app.patch('/notifications/:id/read', { preHandler }, salesExecutiveAccountController.markRead);
  app.patch('/notifications/:id/unread', { preHandler }, salesExecutiveAccountController.markUnread);
}
