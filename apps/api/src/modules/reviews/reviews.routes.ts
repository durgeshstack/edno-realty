import type { FastifyInstance } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import {
  deleteAdminReviewHandler,
  getInviteContextHandler,
  getPublicBuilderReviewsHandler,
  getPublicProjectReviewsHandler,
  listAdminReviewsHandler,
  moderateAdminReviewHandler,
  submitTokenizedReviewHandler,
} from './reviews.controller.js';

export async function reviewsPublicRoutes(app: FastifyInstance): Promise<void> {
  app.get('/projects/:projectId/reviews', getPublicProjectReviewsHandler);
  app.get('/builders/:builderId/reviews', getPublicBuilderReviewsHandler);
  app.get('/reviews/invite/:token', getInviteContextHandler);
  app.post('/reviews/invite/:token', submitTokenizedReviewHandler);
}

export async function reviewsAdminRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);
  app.addHook('preHandler', requireRoles('super_admin', 'city_admin'));

  app.get('/', listAdminReviewsHandler);
  app.patch('/:id', moderateAdminReviewHandler);
  app.delete('/:id', deleteAdminReviewHandler);
}
