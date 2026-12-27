import type { FastifyInstance } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { ccManagerLeadsController } from './cc-manager-leads.controller.js';

export async function ccManagerLeadsRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('call_center_manager')];

  // Static routes MUST be registered before /:id
  app.get('/', { preHandler }, ccManagerLeadsController.list);
  app.get('/filters', { preHandler }, ccManagerLeadsController.filters);
  app.get('/team-executives', { preHandler }, ccManagerLeadsController.teamExecutives);
  app.get('/export', { preHandler }, ccManagerLeadsController.exportExcel);
  app.post('/bulk-assign', { preHandler }, ccManagerLeadsController.bulkAssign);

  // Lead-specific routes
  app.get('/:id', { preHandler }, ccManagerLeadsController.detail);
  app.patch('/:id/assign', { preHandler }, ccManagerLeadsController.assign);
  app.patch('/:id/reassign', { preHandler }, ccManagerLeadsController.reassign);
  app.post('/:id/reassign-cce', { preHandler }, ccManagerLeadsController.reassignCce);
  app.patch('/:id/status', { preHandler }, ccManagerLeadsController.overrideStatus);
  app.post('/:id/transfer-to-sales', { preHandler }, ccManagerLeadsController.transferToSales);
  app.post('/:id/escalate', { preHandler }, ccManagerLeadsController.escalate);
  app.get('/:id/calls', { preHandler }, ccManagerLeadsController.calls);
  app.get('/:id/follow-ups', { preHandler }, ccManagerLeadsController.followups);
  app.get('/:id/timeline', { preHandler }, ccManagerLeadsController.timeline);
}
