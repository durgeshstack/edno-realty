import type { FastifyInstance } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { ccExecutiveDashboardController } from './cc-executive-dashboard.controller.js';

export async function ccExecutiveDashboardRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('call_center_executive')];

  app.get('/summary', { preHandler }, ccExecutiveDashboardController.summary);
  app.get('/today-followups', { preHandler }, ccExecutiveDashboardController.todayFollowups);
  app.get('/new-leads', { preHandler }, ccExecutiveDashboardController.newLeads);
  app.get('/status-breakdown', { preHandler }, ccExecutiveDashboardController.statusBreakdown);
  app.get('/sla-monitor', { preHandler }, ccExecutiveDashboardController.slaMonitor);
  app.get('/performance', { preHandler }, ccExecutiveDashboardController.performance);
  app.get('/activity-feed', { preHandler }, ccExecutiveDashboardController.activityFeed);
  app.post('/leads/:id/quick-call', { preHandler }, ccExecutiveDashboardController.quickCall);
}
