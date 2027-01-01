import crypto from 'node:crypto';
import Fastify, { type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import { HTTP_STATUS } from '@real-estate/shared';
import { env } from './config/env.js';
import { checkDatabaseHealth } from './core/database/index.js';
import { loggerOptions } from './core/logger/index.js';
import { checkRedisHealth } from './core/redis/index.js';
import { verifyAccessToken } from './core/security/index.js';
import { financeRoutes } from './modules/accounting/finance.routes.js';
import { accountantDashboardRoutes } from './modules/accountant-dashboard/accountant-dashboard.routes.js';
import { financeErpRoutes } from './modules/accounting/finance-erp.routes.js';
import { accountantReportsRoutes } from './modules/accounting/accountant-reports.routes.js';
import { accountantAccountRoutes } from './modules/accounting/accountant-account.routes.js';
import { cityAdminsRoutes, externalUsersRoutes } from './modules/admin-users/admin-users.routes.js';
import { superAdminUsersRoutes } from './modules/admin-users/super-admin-users.routes.js';
import { auditRoutes } from './modules/audit/audit.routes.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { bookingsRoutes } from './modules/bookings/bookings.routes.js';
import { buildersRoutes } from './modules/builders/builders.routes.js';
import { citiesRoutes } from './modules/cities/cities.routes.js';
import { cityCommissionsRoutes } from './modules/city-commissions/city-commissions.routes.js';
import { cityCommunicationsRoutes } from './modules/city-communications/city-communications.routes.js';
import { cityAuditRoutes } from './modules/city-audit/city-audit.routes.js';
import { citySettingsRoutes } from './modules/city-settings/city-settings.routes.js';
import { partnerDashboardRoutes } from './modules/partner-dashboard/partner-dashboard.routes.js';
import { partnerLeadsRoutes } from './modules/partner-leads/partner-leads.routes.js';
import { partnerProjectsRoutes } from './modules/partner-projects/partner-projects.routes.js';
import { partnerBookingsRoutes } from './modules/partner-bookings/partner-bookings.routes.js';
import { partnerCommissionRoutes } from './modules/partner-commission/partner-commission.routes.js';
import { partnerPayoutsRoutes } from './modules/partner-payouts/partner-payouts.routes.js';
import { partnerProfileRoutes } from './modules/partner-profile/partner-profile.routes.js';
import { partnerSecurityRoutes } from './modules/partner-security/partner-security.routes.js';
import { partnerNotificationsRoutes } from './modules/partner-notifications/partner-notifications.routes.js';
import { builderBookingsRoutes } from './modules/builder-bookings/builder-bookings.routes.js';
import { builderCommissionRoutes } from './modules/builder-commission/builder-commission.routes.js';
import { builderCommissionRulesRoutes } from './modules/builder-commission-rules/builder-commission-rules.routes.js';
import { builderLeadSalesRoutes } from './modules/builder-lead-sales/builder-lead-sales.routes.js';
import { partnerCommissionRulesRoutes } from './modules/partner-commission-rules/partner-commission-rules.routes.js';
import { projectConfigurationsRoutes } from './modules/project-configurations/project-configurations.routes.js';
import { festivalPostersRoutes } from './modules/festival-posters/festival-posters.routes.js';
import {
  festiveCampaignsAdminRoutes,
  festiveCampaignsPublicRoutes,
} from './modules/festive-campaigns/festive-campaigns.routes.js';
import {
  advertisementsAdminRoutes,
  advertisementsBuilderRoutes,
  advertisementsPublicRoutes,
} from './modules/advertisements/advertisements.routes.js';
import {
  projectFaqsAdminRoutes,
  projectFaqsBuilderRoutes,
  projectFaqsPublicRoutes,
} from './modules/project-faqs/project-faqs.routes.js';
import {
  reviewsAdminRoutes,
  reviewsPublicRoutes,
} from './modules/reviews/reviews.routes.js';
import { publicNewsRoutes } from './modules/news/news.routes.js';
import {
  curatedCollectionsAdminRoutes,
  curatedCollectionsPublicRoutes,
} from './modules/curated-collections/curated-collections.routes.js';
import { propertyAlertsPublicRoutes } from './modules/property-alerts/property-alerts.routes.js';
import { builderDashboardRoutes } from './modules/builder-dashboard/builder-dashboard.routes.js';
import { builderInventoryRoutes } from './modules/builder-inventory/builder-inventory.routes.js';
import { builderNotificationsRoutes } from './modules/builder-notifications/builder-notifications.routes.js';
import { builderProfileRoutes } from './modules/builder-profile/builder-profile.routes.js';
import { builderProjectsRoutes } from './modules/builder-projects/builder-projects.routes.js';
import { builderSecurityRoutes } from './modules/builder-security/builder-security.routes.js';
import { mapsRoutes } from './modules/maps/maps.routes.js';
import { notificationsRoutes } from './modules/notifications/notifications.routes.js';
import { cityReportsRoutes } from './modules/city-reports/city-reports.routes.js';
import { cityExternalRoutes } from './modules/city-external/city-external.routes.js';
import { commissionRulesRoutes } from './modules/commission-rules/commission-rules.routes.js';
import { customersRoutes } from './modules/customers/customers.routes.js';
import { superAdminCustomersRoutes } from './modules/customers/super-admin-customers.routes.js';
import {
  customerDiscoveryRoutes,
  customerMapsRoutes,
} from './modules/customer-discovery/customer-discovery.routes.js';
import { customerProjectsRoutes } from './modules/customer-projects/customer-projects.routes.js';
import { customerEnquiryRoutes } from './modules/customer-enquiry/customer-enquiry.routes.js';
import { customerAccountRoutes } from './modules/customer-account/customer-account.routes.js';
import { ccExecutiveAccountRoutes } from './modules/cc-executive-account/cc-executive-account.routes.js';
import { ccExecutiveDashboardRoutes } from './modules/cc-executive-dashboard/cc-executive-dashboard.routes.js';
import { ccExecutiveLeadsRoutes } from './modules/cc-executive-leads/cc-executive-leads.routes.js';
import { salesExecutiveAccountRoutes } from './modules/sales-executive-account/sales-executive-account.routes.js';
import { salesExecutiveDashboardRoutes } from './modules/sales-executive-dashboard/sales-executive-dashboard.routes.js';
import { salesExecutiveLeadsRoutes } from './modules/sales-executive-leads/sales-executive-leads.routes.js';
import { salesExecutiveSiteVisitsRoutes } from './modules/sales-executive-site-visits/sales-executive-site-visits.routes.js';
import { salesManagerAccountRoutes } from './modules/sales-manager-account/sales-manager-account.routes.js';
import { salesManagerBookingsRoutes } from './modules/sales-manager-bookings/sales-manager-bookings.routes.js';
import { salesManagerDashboardRoutes } from './modules/sales-manager-dashboard/sales-manager-dashboard.routes.js';
import { salesManagerLeadsRoutes } from './modules/sales-manager-leads/sales-manager-leads.routes.js';
import { salesManagerReportsRoutes } from './modules/sales-manager-reports/sales-manager-reports.routes.js';
import { salesManagerSiteVisitsRoutes } from './modules/sales-manager-site-visits/sales-manager-site-visits.routes.js';
import { salesManagerTeamRoutes } from './modules/sales-manager-team/sales-manager-team.routes.js';
import { ccManagerAccountRoutes } from './modules/cc-manager-account/cc-manager-account.routes.js';
import { ccManagerDashboardRoutes } from './modules/cc-manager-dashboard/cc-manager-dashboard.routes.js';
import { ccManagerLeadsRoutes } from './modules/cc-manager-leads/cc-manager-leads.routes.js';
import { ccManagerReportsRoutes } from './modules/cc-manager-reports/cc-manager-reports.routes.js';
import { ccManagerTeamRoutes } from './modules/cc-manager-team/cc-manager-team.routes.js';
import { crmWorkspaceRoutes } from './modules/crm-workspace/crm-workspace.routes.js';
import { dashboardRoutes } from './modules/dashboard/dashboard.routes.js';
import { employeesRoutes } from './modules/employees/employees.routes.js';
import { impersonationRoutes } from './modules/impersonation/impersonation.routes.js';
import { inventoryRoutes } from './modules/inventory/inventory.routes.js';
import { invitesRoutes } from './modules/invites/invites.routes.js';
import { leadsRoutes } from './modules/leads/leads.routes.js';
import { superAdminLeadsRoutes } from './modules/leads/super-admin-leads.routes.js';
import { partnersRoutes } from './modules/partners/partners.routes.js';
import { projectCategoriesRoutes } from './modules/project-categories/project-categories.routes.js';
import { projectsRoutes } from './modules/projects/projects.routes.js';
import { publicRoutes } from './modules/public/public.routes.js';
import { reportsRoutes } from './modules/reports/reports.routes.js';
import { rolesRoutes } from './modules/roles/roles.routes.js';
import { settingsRoutes } from './modules/settings/settings.routes.js';
import { siteVisitsRoutes } from './modules/site-visits/site-visits.routes.js';
import errorHandlerPlugin from './plugins/error-handler.js';
import { sendSuccess } from './utils/response.js';

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: loggerOptions,
    genReqId: (req) => {
      const headerId = req.headers['x-request-id'];
      return typeof headerId === 'string' && headerId.trim()
        ? headerId.trim()
        : crypto.randomUUID();
    },
    trustProxy: true,
  });

  // Security headers
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'none'"],
      },
    },
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
    },
    referrerPolicy: {
      policy: 'strict-origin-when-cross-origin',
    },
    xContentTypeOptions: true,
    xFrameOptions: { action: 'deny' },
  });

  // CORS
  const allowedOrigins = env.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  if (env.NODE_ENV === 'production' && allowedOrigins.includes('*')) {
    throw new Error('CORS_ORIGIN cannot contain wildcard "*" when credentials are enabled in production.');
  }
  await app.register(cors, {
    origin: allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  // Cookies
  await app.register(cookie, {
    secret: env.COOKIE_SECRET,
  });

  // Rate limiting — scope authenticated requests by verified user so multiple portals/users
  // behind the same browser or office NAT do not share a single IP bucket.
  await app.register(rateLimit, {
    max: env.RATE_LIMIT_MAX,
    timeWindow: env.RATE_LIMIT_WINDOW_MS,
    keyGenerator: async (request) => {
      // Skip JWT verification on public/health routes that don't require auth
      const urlPath = request.url.split('?')[0] ?? request.url;
      if (urlPath === '/health' || urlPath === `${env.API_PREFIX}/health` || urlPath.startsWith(`${env.API_PREFIX}/public/`)) {
        return `ip:${request.ip}`;
      }
      const authHeader = request.headers.authorization;
      const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
      const cookieToken = request.cookies?.access_token ?? null;
      const token = bearerToken ?? cookieToken;
      if (token) {
        try {
          const payload = await verifyAccessToken(token);
          if (payload?.sub) {
            return `user:${payload.role}:${payload.sub}`;
          }
        } catch {
          // Fall back to IP key on invalid/expired/spoofed tokens
        }
      }
      return `ip:${request.ip}`;
    },
  });

  // Multipart uploads
  await app.register(multipart, {
    limits: {
      fileSize: env.STORAGE_MAX_FILE_SIZE_MB * 1024 * 1024,
    },
  });

  // Propagate request id in response headers
  app.addHook('onSend', async (request, reply) => {
    reply.header('x-request-id', request.id);
  });

  // Centralized error & 404 handling
  await app.register(errorHandlerPlugin);

  // Health endpoints (with response schemas for fast-json-stringify)
  app.get(
    '/health',
    {
      schema: {
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              message: { type: 'string' },
              data: {
                type: 'object',
                properties: {
                  status: { type: 'string' },
                  uptime: { type: 'number' },
                },
              },
            },
          },
        },
      },
    },
    async (_request, reply) => {
      return sendSuccess(reply, { status: 'ok', uptime: process.uptime() }, 'Service is healthy');
    },
  );

  const healthDetailSchema = {
    type: 'object',
    properties: {
      success: { type: 'boolean' },
      message: { type: 'string' },
      data: {
        type: 'object',
        properties: {
          status: { type: 'string' },
          uptime: { type: 'number' },
          timestamp: { type: 'string' },
          dependencies: {
            type: 'object',
            properties: {
              database: {
                type: 'object',
                properties: {
                  ok: { type: 'boolean' },
                  latencyMs: { type: 'number' },
                  error: { type: 'string' },
                },
              },
              redis: {
                type: 'object',
                properties: {
                  ok: { type: 'boolean' },
                  latencyMs: { type: 'number' },
                  error: { type: 'string' },
                },
              },
            },
          },
        },
      },
    },
  };

  app.get(
    `${env.API_PREFIX}/health`,
    {
      schema: {
        response: {
          200: healthDetailSchema,
          503: healthDetailSchema,
        },
      },
    },
    async (_request, reply) => {
      const [database, redis] = await Promise.all([checkDatabaseHealth(), checkRedisHealth()]);
      const allHealthy = database.ok && redis.ok;
      return sendSuccess(
        reply,
        {
          status: allHealthy ? 'ok' : 'degraded',
          uptime: process.uptime(),
          timestamp: new Date().toISOString(),
          dependencies: {
            database,
            redis,
          },
        },
        allHealthy ? 'All dependencies healthy' : 'One or more dependencies degraded',
        allHealthy ? HTTP_STATUS.OK : HTTP_STATUS.SERVICE_UNAVAILABLE,
      );
    },
  );

  // Foundation & Super Admin modules
  await app.register(authRoutes, { prefix: `${env.API_PREFIX}/auth` });
  await app.register(invitesRoutes, { prefix: `${env.API_PREFIX}/invites` });
  await app.register(publicRoutes, { prefix: `${env.API_PREFIX}/public` });
  await app.register(dashboardRoutes, { prefix: `${env.API_PREFIX}/dashboard` });
  await app.register(citiesRoutes, { prefix: `${env.API_PREFIX}/cities` });
  await app.register(rolesRoutes, { prefix: `${env.API_PREFIX}/roles` });
  await app.register(cityAdminsRoutes, { prefix: `${env.API_PREFIX}/city-admins` });
  await app.register(externalUsersRoutes, { prefix: `${env.API_PREFIX}/external-users` });
  await app.register(superAdminUsersRoutes, { prefix: `${env.API_PREFIX}/super-admin/users` });
  await app.register(employeesRoutes, { prefix: `${env.API_PREFIX}/employees` });
  await app.register(leadsRoutes, { prefix: `${env.API_PREFIX}/leads` });
  await app.register(superAdminLeadsRoutes, { prefix: `${env.API_PREFIX}/super-admin/leads` });
  await app.register(siteVisitsRoutes, { prefix: `${env.API_PREFIX}/site-visits` });
  await app.register(customersRoutes, { prefix: `${env.API_PREFIX}/customers` });
  await app.register(superAdminCustomersRoutes, {
    prefix: `${env.API_PREFIX}/super-admin/customers`,
  });
  await app.register(customerDiscoveryRoutes, { prefix: `${env.API_PREFIX}/customer/discovery` });
  await app.register(customerMapsRoutes, { prefix: `${env.API_PREFIX}/customer/maps` });
  await app.register(customerProjectsRoutes, { prefix: `${env.API_PREFIX}/customer/projects` });
  await app.register(customerEnquiryRoutes, { prefix: `${env.API_PREFIX}/customer` });
  await app.register(customerAccountRoutes, { prefix: `${env.API_PREFIX}/customer` });
  await app.register(crmWorkspaceRoutes, { prefix: `${env.API_PREFIX}/crm` });
  await app.register(ccManagerDashboardRoutes, {
    prefix: `${env.API_PREFIX}/crm/cc-manager/dashboard`,
  });
  await app.register(ccManagerLeadsRoutes, {
    prefix: `${env.API_PREFIX}/crm/cc-manager/leads`,
  });
  await app.register(ccManagerTeamRoutes, {
    prefix: `${env.API_PREFIX}/crm/cc-manager/team`,
  });
  await app.register(ccManagerReportsRoutes, {
    prefix: `${env.API_PREFIX}/crm/cc-manager/reports`,
  });
  await app.register(ccManagerAccountRoutes, {
    prefix: `${env.API_PREFIX}/crm/cc-manager/account`,
  });
  await app.register(ccExecutiveDashboardRoutes, {
    prefix: `${env.API_PREFIX}/crm/cc-executive/dashboard`,
  });
  await app.register(ccExecutiveLeadsRoutes, {
    prefix: `${env.API_PREFIX}/crm/cc-executive/leads`,
  });
  await app.register(ccExecutiveAccountRoutes, {
    prefix: `${env.API_PREFIX}/crm/cc-executive/account`,
  });
  await app.register(salesExecutiveDashboardRoutes, {
    prefix: `${env.API_PREFIX}/crm/sales-executive/dashboard`,
  });
  await app.register(salesExecutiveSiteVisitsRoutes, {
    prefix: `${env.API_PREFIX}/crm/sales-executive`,
  });
  await app.register(salesExecutiveLeadsRoutes, {
    prefix: `${env.API_PREFIX}/crm/sales-executive`,
  });
  await app.register(salesExecutiveAccountRoutes, {
    prefix: `${env.API_PREFIX}/crm/sales-executive/account`,
  });
  await app.register(salesManagerDashboardRoutes, {
    prefix: `${env.API_PREFIX}/crm/sales-manager/dashboard`,
  });
  await app.register(salesManagerLeadsRoutes, {
    prefix: `${env.API_PREFIX}/crm/sales-manager/leads`,
  });
  await app.register(salesManagerTeamRoutes, {
    prefix: `${env.API_PREFIX}/crm/sales-manager/team`,
  });
  await app.register(salesManagerSiteVisitsRoutes, {
    prefix: `${env.API_PREFIX}/crm/sales-manager/site-visits`,
  });
  await app.register(salesManagerBookingsRoutes, {
    prefix: `${env.API_PREFIX}/crm/sales-manager/bookings`,
  });
  await app.register(salesManagerReportsRoutes, {
    prefix: `${env.API_PREFIX}/crm/sales-manager/reports`,
  });
  await app.register(salesManagerAccountRoutes, {
    prefix: `${env.API_PREFIX}/crm/sales-manager/account`,
  });
  await app.register(cityExternalRoutes, { prefix: `${env.API_PREFIX}/city` });
  await app.register(cityCommissionsRoutes, { prefix: `${env.API_PREFIX}/city` });
  await app.register(cityCommunicationsRoutes, { prefix: `${env.API_PREFIX}/city` });
  await app.register(cityReportsRoutes, { prefix: `${env.API_PREFIX}/city` });
  await app.register(cityAuditRoutes, { prefix: `${env.API_PREFIX}/city` });
  await app.register(citySettingsRoutes, { prefix: `${env.API_PREFIX}/city` });
  await app.register(partnerDashboardRoutes, { prefix: `${env.API_PREFIX}/partner/dashboard` });
  await app.register(partnerLeadsRoutes, { prefix: `${env.API_PREFIX}/partner/leads` });
  await app.register(partnerProjectsRoutes, { prefix: `${env.API_PREFIX}/partner/projects` });
  await app.register(partnerBookingsRoutes, { prefix: `${env.API_PREFIX}/partner/bookings` });
  await app.register(partnerCommissionRoutes, { prefix: `${env.API_PREFIX}/partner/commission` });
  await app.register(partnerPayoutsRoutes, { prefix: `${env.API_PREFIX}/partner/payouts` });
  await app.register(partnerProfileRoutes, { prefix: `${env.API_PREFIX}/partner/profile` });
  await app.register(partnerSecurityRoutes, { prefix: `${env.API_PREFIX}/partner/security` });
  await app.register(partnerNotificationsRoutes, { prefix: `${env.API_PREFIX}/partner/notifications` });
  await app.register(builderBookingsRoutes, { prefix: `${env.API_PREFIX}/builder/bookings` });
  await app.register(builderCommissionRoutes, { prefix: `${env.API_PREFIX}/builder/commission` });
  await app.register(builderCommissionRulesRoutes, {
    prefix: `${env.API_PREFIX}/builder-commission-rules`,
  });
  await app.register(builderLeadSalesRoutes, {
    prefix: `${env.API_PREFIX}/builder-lead-sales`,
  });
  await app.register(partnerCommissionRulesRoutes, {
    prefix: `${env.API_PREFIX}/partner-commission-rules`,
  });
  await app.register(projectConfigurationsRoutes, {
    prefix: `${env.API_PREFIX}/project-configurations`,
  });
  await app.register(festivalPostersRoutes, {
    prefix: `${env.API_PREFIX}/festival-posters`,
  });
  await app.register(festiveCampaignsPublicRoutes, {
    prefix: `${env.API_PREFIX}/public`,
  });
  await app.register(advertisementsPublicRoutes, {
    prefix: `${env.API_PREFIX}/public`,
  });
  await app.register(projectFaqsPublicRoutes, {
    prefix: `${env.API_PREFIX}/public`,
  });
  await app.register(reviewsPublicRoutes, {
    prefix: `${env.API_PREFIX}/public`,
  });
  await app.register(publicNewsRoutes, {
    prefix: `${env.API_PREFIX}/public`,
  });
  await app.register(curatedCollectionsPublicRoutes, {
    prefix: `${env.API_PREFIX}/public`,
  });
  await app.register(propertyAlertsPublicRoutes, {
    prefix: `${env.API_PREFIX}/public`,
  });
  await app.register(curatedCollectionsAdminRoutes, {
    prefix: `${env.API_PREFIX}/curated-collections`,
  });
  await app.register(festiveCampaignsAdminRoutes, {
    prefix: `${env.API_PREFIX}/super-admin/festive-campaigns`,
  });
  await app.register(advertisementsAdminRoutes, {
    prefix: `${env.API_PREFIX}/super-admin/advertisements`,
  });
  await app.register(advertisementsBuilderRoutes, {
    prefix: `${env.API_PREFIX}/builder/advertisements`,
  });
  await app.register(projectFaqsBuilderRoutes, {
    prefix: `${env.API_PREFIX}/builder/faqs`,
  });
  await app.register(projectFaqsAdminRoutes, {
    prefix: `${env.API_PREFIX}/admin/faqs`,
  });
  await app.register(reviewsAdminRoutes, {
    prefix: `${env.API_PREFIX}/admin/reviews`,
  });
  await app.register(builderDashboardRoutes, { prefix: `${env.API_PREFIX}/builder/dashboard` });
  await app.register(builderInventoryRoutes, { prefix: `${env.API_PREFIX}/builder/inventory` });
  await app.register(builderNotificationsRoutes, { prefix: `${env.API_PREFIX}/builder/notifications` });
  await app.register(builderProfileRoutes, { prefix: `${env.API_PREFIX}/builder/profile` });
  await app.register(builderProjectsRoutes, { prefix: `${env.API_PREFIX}/builder/projects` });
  await app.register(builderSecurityRoutes, { prefix: `${env.API_PREFIX}/builder/security` });
  await app.register(mapsRoutes, { prefix: `${env.API_PREFIX}/maps` });
  await app.register(notificationsRoutes, { prefix: `${env.API_PREFIX}/notifications` });
  await app.register(impersonationRoutes, { prefix: `${env.API_PREFIX}/impersonation` });
  await app.register(buildersRoutes, { prefix: `${env.API_PREFIX}/builders` });
  await app.register(partnersRoutes, { prefix: `${env.API_PREFIX}/partners` });
  await app.register(projectsRoutes, { prefix: `${env.API_PREFIX}/projects` });
  await app.register(projectCategoriesRoutes, { prefix: `${env.API_PREFIX}/project-categories` });
  await app.register(inventoryRoutes, { prefix: `${env.API_PREFIX}/inventory` });
  await app.register(bookingsRoutes, { prefix: `${env.API_PREFIX}/bookings` });
  await app.register(commissionRulesRoutes, { prefix: `${env.API_PREFIX}/commission-rules` });
  await app.register(financeRoutes, { prefix: `${env.API_PREFIX}/finance` });
  await app.register(accountantDashboardRoutes, { prefix: `${env.API_PREFIX}/finance/dashboard` });
  await app.register(financeErpRoutes, { prefix: `${env.API_PREFIX}/finance/erp` });
  await app.register(accountantReportsRoutes, { prefix: `${env.API_PREFIX}/finance/reports` });
  await app.register(accountantAccountRoutes, { prefix: `${env.API_PREFIX}/finance/account` });
  await app.register(reportsRoutes, { prefix: `${env.API_PREFIX}/reports` });
  await app.register(auditRoutes, { prefix: `${env.API_PREFIX}/audit` });
  await app.register(settingsRoutes, { prefix: `${env.API_PREFIX}/settings` });

  return app;
}
