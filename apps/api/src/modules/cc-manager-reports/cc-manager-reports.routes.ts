import type { FastifyInstance } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { ccManagerReportsController } from './cc-manager-reports.controller.js';

export async function ccManagerReportsRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('call_center_manager')];

  // Static routes MUST be registered before /:reportCode
  app.get('/catalog', { preHandler }, ccManagerReportsController.catalog);
  app.get('/filters', { preHandler }, ccManagerReportsController.filters);

  app.get('/:reportCode', { preHandler }, ccManagerReportsController.getReport);
  app.get('/:reportCode/export', { preHandler }, ccManagerReportsController.exportExcel);
}
