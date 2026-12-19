import type { FastifyInstance } from 'fastify';
import { authenticate } from '../../middleware/auth.middleware.js';
import { authController } from './auth.controller.js';

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post('/register', authController.register);
  app.post('/login', authController.login);
  app.post('/refresh', authController.refresh);
  app.post('/logout', authController.logout);
  app.get('/me', { preHandler: [authenticate] }, authController.me);
}
