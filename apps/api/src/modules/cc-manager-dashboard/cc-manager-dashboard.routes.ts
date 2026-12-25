import type { FastifyInstance } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { ccManagerDashboardController } from './cc-manager-dashboard.controller.js';

export async function ccManagerDashboardRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('call_center_manager')];

  app.get('/summary', { preHandler }, ccManagerDashboardController.summary);
  app.get('/lead-queue', { preHandler }, ccManagerDashboardController.leadQueue);
  app.get('/team-performance', { preHandler }, ccManagerDashboardController.teamPerformance);
  app.get('/team-capacity', { preHandler }, ccManagerDashboardController.teamCapacity);
  app.get('/top-performers', { preHandler }, ccManagerDashboardController.topPerformers);
  app.get('/followup-status', { preHandler }, ccManagerDashboardController.followupStatus);
  app.get('/activity-feed', { preHandler }, ccManagerDashboardController.activityFeed);
  app.post('/leads/:id/assign', { preHandler }, ccManagerDashboardController.quickAssign);
}
