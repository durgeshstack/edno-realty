import type { FastifyInstance } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { salesExecutiveLeadsController } from './sales-executive-leads.controller.js';

export async function salesExecutiveLeadsRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('sales_executive')];

  // Static routes BEFORE /leads/:id
  app.get('/leads', { preHandler }, salesExecutiveLeadsController.list);
  app.get('/leads/filters', { preHandler }, salesExecutiveLeadsController.filters);
  app.get('/leads/export', { preHandler }, salesExecutiveLeadsController.exportExcel);
  app.get('/projects/:id/available-units', { preHandler }, salesExecutiveLeadsController.availableUnits);

  app.get('/leads/:id', { preHandler }, salesExecutiveLeadsController.detail);
  app.post('/leads/:id/call', { preHandler }, salesExecutiveLeadsController.logCall);
  app.patch('/leads/:id/status', { preHandler }, salesExecutiveLeadsController.updateStatus);
  app.post('/leads/:id/schedule-followup', { preHandler }, salesExecutiveLeadsController.scheduleFollowup);
  app.post('/leads/:id/schedule-site-visit', { preHandler }, salesExecutiveLeadsController.scheduleSiteVisit);
  app.post('/leads/:id/site-visits/:svId/complete', { preHandler }, salesExecutiveLeadsController.completeSiteVisit);
  app.post('/leads/:id/site-visits/:svId/reschedule', { preHandler }, salesExecutiveLeadsController.rescheduleSiteVisit);
  app.post('/leads/:id/create-booking', { preHandler }, salesExecutiveLeadsController.createBooking);
  app.patch('/leads/:id/bookings/:bookingId', { preHandler }, salesExecutiveLeadsController.editBooking);
  app.post('/leads/:id/escalate', { preHandler }, salesExecutiveLeadsController.escalate);
  app.get('/leads/:id/calls', { preHandler }, salesExecutiveLeadsController.calls);
  app.get('/leads/:id/follow-ups', { preHandler }, salesExecutiveLeadsController.followups);
  app.get('/leads/:id/site-visits', { preHandler }, salesExecutiveLeadsController.siteVisits);
  app.get('/leads/:id/bookings', { preHandler }, salesExecutiveLeadsController.bookings);
  app.get('/leads/:id/timeline', { preHandler }, salesExecutiveLeadsController.timeline);
}
