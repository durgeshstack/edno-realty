import type { FastifyInstance } from 'fastify';
import { authenticate } from '../../middleware/auth.middleware.js';
import { authController } from './auth.controller.js';

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post(
    '/register',
    { config: { rateLimit: { max: 10, timeWindow: '15 minutes' } } },
    authController.register,
  );
  app.post(
    '/login',
    { config: { rateLimit: { max: 15, timeWindow: '15 minutes' } } },
    authController.login,
  );
  app.post(
    '/login-otp/request',
    { config: { rateLimit: { max: 5, timeWindow: '15 minutes' } } },
    authController.requestLoginOtp,
  );
  app.post(
    '/login-otp/verify',
    { config: { rateLimit: { max: 10, timeWindow: '15 minutes' } } },
    authController.verifyLoginOtp,
  );
  app.post('/refresh', authController.refresh);
  app.post('/logout', authController.logout);
  app.post(
    '/forgot-password',
    { config: { rateLimit: { max: 5, timeWindow: '15 minutes' } } },
    authController.forgotPassword,
  );
  app.post(
    '/reset-password',
    { config: { rateLimit: { max: 10, timeWindow: '15 minutes' } } },
    authController.resetPassword,
  );
  app.get('/me', { preHandler: [authenticate] }, authController.me);
  app.post('/change-password', { preHandler: [authenticate] }, authController.changePassword);
  app.post(
    '/change-email/request',
    { preHandler: [authenticate] },
    authController.requestEmailChange,
  );
  app.post(
    '/change-email/confirm',
    { preHandler: [authenticate] },
    authController.confirmEmailChange,
  );
}
