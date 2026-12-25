import type { FastifyInstance } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import {
  ALL_CRM_ROLES,
  CALL_CENTER_MANAGER_ROLES,
  CALL_CENTER_ROLES,
  SALES_MANAGER_ROLES,
  SALES_ROLES,
} from './crm-workspace.constants.js';
import { crmWorkspaceController } from './crm-workspace.controller.js';

export async function crmWorkspaceRoutes(app: FastifyInstance): Promise<void> {
  const anyCrm = [authenticate, requireRoles(...ALL_CRM_ROLES)];
  const ccAccess = [authenticate, requireRoles(...CALL_CENTER_ROLES)];
  const ccMgr = [authenticate, requireRoles(...CALL_CENTER_MANAGER_ROLES)];
  const salesAccess = [authenticate, requireRoles(...SALES_ROLES)];
  const salesMgr = [authenticate, requireRoles(...SALES_MANAGER_ROLES)];

  app.get('/me', { preHandler: anyCrm }, crmWorkspaceController.me);
  app.get('/team', { preHandler: anyCrm }, crmWorkspaceController.team);

  app.get('/call-center/workspace', { preHandler: ccAccess }, crmWorkspaceController.callCenterWorkspace);
  app.get(
    '/call-center/manager-dashboard',
    { preHandler: ccMgr },
    crmWorkspaceController.callCenterManagerDashboard,
  );

  app.get('/sales/workspace', { preHandler: salesAccess }, crmWorkspaceController.salesWorkspace);
  app.get(
    '/sales/manager-dashboard',
    { preHandler: salesMgr },
    crmWorkspaceController.salesManagerDashboard,
  );

  app.patch('/leads/:id/status', { preHandler: anyCrm }, crmWorkspaceController.changeLeadStatus);
  app.post(
    '/leads/:id/communications',
    { preHandler: anyCrm },
    crmWorkspaceController.logCommunication,
  );
  app.post('/leads/:id/handoff', { preHandler: ccAccess }, crmWorkspaceController.handoff);
  app.post(
    '/leads/:id/assign',
    { preHandler: [authenticate, requireRoles('call_center_manager', 'sales_manager', 'city_admin', 'super_admin')] },
    crmWorkspaceController.assign,
  );

  app.post(
    '/site-visits/:id/status',
    { preHandler: salesAccess },
    crmWorkspaceController.updateSiteVisitStatus,
  );
  app.post('/bookings', { preHandler: salesAccess }, crmWorkspaceController.createBooking);
  app.post(
    '/bookings/:id/crm-verify',
    { preHandler: [authenticate, requireRoles(...SALES_MANAGER_ROLES, 'sales_executive')] },
    crmWorkspaceController.crmVerifyBooking,
  );
}
