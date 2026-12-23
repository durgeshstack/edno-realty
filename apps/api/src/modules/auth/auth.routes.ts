import type { FastifyInstance } from 'fastify';
import { authenticate } from '../../middleware/auth.middleware.js';
import { authController } from './auth.controller.js';

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post('/register', authController.register);
  app.post('/login', authController.login);
  app.post('/login-otp/request', authController.requestLoginOtp);
  app.post('/login-otp/verify', authController.verifyLoginOtp);
  app.post('/refresh', authController.refresh);
  app.post('/logout', authController.logout);
  app.post('/forgot-password', authController.forgotPassword);
  app.post('/reset-password', authController.resetPassword);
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
