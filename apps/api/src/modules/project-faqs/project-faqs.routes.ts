import type { FastifyInstance } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import {
  answerAdminFaqHandler,
  answerBuilderFaqHandler,
  getPublicFaqsHandler,
  listAdminFaqsHandler,
  listBuilderFaqsHandler,
  submitPublicQuestionHandler,
  updateAdminFaqHandler,
  updateBuilderFaqHandler,
} from './project-faqs.controller.js';

export async function projectFaqsPublicRoutes(app: FastifyInstance): Promise<void> {
  app.get('/projects/:projectId/faqs', getPublicFaqsHandler);
  app.post('/projects/:projectId/faqs', submitPublicQuestionHandler);
}

export async function projectFaqsBuilderRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);
  app.addHook('preHandler', requireRoles('builder'));

  app.get('/', listBuilderFaqsHandler);
  app.post('/:id/answer', answerBuilderFaqHandler);
  app.patch('/:id', updateBuilderFaqHandler);
}

export async function projectFaqsAdminRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);
  app.addHook('preHandler', requireRoles('city_admin', 'super_admin'));

  app.get('/', listAdminFaqsHandler);
  app.post('/:id/answer', answerAdminFaqHandler);
  app.patch('/:id', updateAdminFaqHandler);
}
