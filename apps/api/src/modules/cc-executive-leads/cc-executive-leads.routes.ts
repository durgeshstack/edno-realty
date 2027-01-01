import type { FastifyInstance } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { ccExecutiveLeadsController } from './cc-executive-leads.controller.js';

export async function ccExecutiveLeadsRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('call_center_executive')];

  // Static routes BEFORE /:id
  app.get('/', { preHandler }, ccExecutiveLeadsController.list);
  app.get('/pool', { preHandler }, ccExecutiveLeadsController.pool);
  app.get('/filters', { preHandler }, ccExecutiveLeadsController.filters);
  app.get('/export', { preHandler }, ccExecutiveLeadsController.exportExcel);

  app.get('/:id', { preHandler }, ccExecutiveLeadsController.detail);
  app.post('/:id/claim', { preHandler }, ccExecutiveLeadsController.claim);
  app.post('/:id/call', { preHandler }, ccExecutiveLeadsController.logCall);
  app.patch('/:id/status', { preHandler }, ccExecutiveLeadsController.updateStatus);
  app.post('/:id/schedule-followup', { preHandler }, ccExecutiveLeadsController.scheduleFollowup);
  app.post('/:id/escalate', { preHandler }, ccExecutiveLeadsController.escalate);
  app.get('/:id/sales-executives', { preHandler }, ccExecutiveLeadsController.salesExecutives);
  app.post('/:id/transfer-to-sales', { preHandler }, ccExecutiveLeadsController.transferToSales);
  app.post('/:id/transfer-to-builder', { preHandler }, ccExecutiveLeadsController.transferToBuilder);
  app.get('/:id/calls', { preHandler }, ccExecutiveLeadsController.calls);
  app.get('/:id/follow-ups', { preHandler }, ccExecutiveLeadsController.followups);
  app.get('/:id/site-visits', { preHandler }, ccExecutiveLeadsController.siteVisits);
  app.post('/:id/schedule-site-visit', { preHandler }, ccExecutiveLeadsController.scheduleSiteVisit);
  app.get('/:id/timeline', { preHandler }, ccExecutiveLeadsController.timeline);
}
