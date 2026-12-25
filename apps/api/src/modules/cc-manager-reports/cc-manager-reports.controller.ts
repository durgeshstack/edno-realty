import type { FastifyReply, FastifyRequest } from 'fastify';
import { UnauthorizedError } from '../../core/errors/index.js';
import { ccManagerDashboardService } from '../cc-manager-dashboard/cc-manager-dashboard.service.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import { ccmReportCodeParamSchema, ccmReportQuerySchema } from './cc-manager-reports.schema.js';
import { ccManagerReportsService } from './cc-manager-reports.service.js';

async function getScope(request: FastifyRequest) {
  if (!request.authUser?.sub || !request.authUser?.role) {
    throw new UnauthorizedError('Authentication required');
  }
  return ccManagerDashboardService.resolveScope({
    sub: request.authUser.sub,
    role: request.authUser.role,
  });
}

export const ccManagerReportsController = {
  async catalog(request: FastifyRequest, reply: FastifyReply) {
    await getScope(request);
    return sendSuccess(reply, ccManagerReportsService.getCatalog(), 'Reports catalog retrieved');
  },

  async filters(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    return sendSuccess(
      reply,
      await ccManagerReportsService.getFilters(scope),
      'Report filters retrieved',
    );
  },

  async getReport(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { reportCode } = parseOrThrow(ccmReportCodeParamSchema, request.params);
    const query = parseOrThrow(ccmReportQuerySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await ccManagerReportsService.getReport(reportCode, scope, query),
      'Report retrieved',
    );
  },

  async exportExcel(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { reportCode } = parseOrThrow(ccmReportCodeParamSchema, request.params);
    const query = parseOrThrow(ccmReportQuerySchema, request.query ?? {});
    const exp = await ccManagerReportsService.exportReportExcel(reportCode, scope, query, {
      ipAddress: request.ip ?? null,
      userAgent: request.headers['user-agent'] ?? null,
    });
    return reply
      .header('Content-Type', exp.contentType)
      .header('Content-Disposition', `attachment; filename="${exp.fileName}"`)
      .send(exp.buffer);
  },
};
