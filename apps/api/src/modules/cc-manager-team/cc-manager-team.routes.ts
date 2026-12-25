import type { FastifyInstance } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { ccManagerTeamController } from './cc-manager-team.controller.js';

export async function ccManagerTeamRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('call_center_manager')];

  // Static routes MUST be registered before /:executiveId
  app.get('/', { preHandler }, ccManagerTeamController.list);
  app.get('/summary', { preHandler }, ccManagerTeamController.summary);
  app.get('/filters', { preHandler }, ccManagerTeamController.filters);
  app.get('/executives-dropdown', { preHandler }, ccManagerTeamController.executivesDropdown);
  app.get('/export', { preHandler }, ccManagerTeamController.exportExcel);

  // Executive-specific routes
  app.get('/:executiveId', { preHandler }, ccManagerTeamController.detail);
  app.get('/:executiveId/performance', { preHandler }, ccManagerTeamController.performance);
  app.get('/:executiveId/activity', { preHandler }, ccManagerTeamController.activity);
  app.get('/:executiveId/calls', { preHandler }, ccManagerTeamController.calls);
  app.get('/:executiveId/follow-ups', { preHandler }, ccManagerTeamController.followups);
  app.post('/:executiveId/reassign-all-leads', { preHandler }, ccManagerTeamController.reassignAllLeads);
}
