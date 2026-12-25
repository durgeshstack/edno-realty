import type { FastifyReply, FastifyRequest } from 'fastify';
import { UnauthorizedError } from '../../core/errors/index.js';
import { hashToken } from '../../core/security/index.js';
import {
  ccmAccountIdParamSchema,
  ccmChangePasswordSchema,
  ccmConfirm2faSchema,
  ccmDisable2faSchema,
  ccmEmailSendOtpSchema,
  ccmEmailVerifyOtpSchema,
  ccmLoginHistoryQuerySchema,
  ccmMobileSendOtpSchema,
  ccmMobileVerifyOtpSchema,
  ccmNotificationsQuerySchema,
  ccmRegenerateBackupCodesSchema,
  ccmUpdateBasicProfileSchema,
} from '../cc-manager-account/cc-manager-account.schema.js';
import type { CcmScope } from '../cc-manager-dashboard/cc-manager-dashboard.types.js';
import { salesExecutiveDashboardService } from '../sales-executive-dashboard/sales-executive-dashboard.service.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import { salesExecutiveAccountService } from './sales-executive-account.service.js';

async function getScope(request: FastifyRequest): Promise<CcmScope> {
  if (!request.authUser?.sub || !request.authUser?.role) {
    throw new UnauthorizedError('Authentication required');
  }
  const s = await salesExecutiveDashboardService.resolveScope({
    sub: request.authUser.sub,
    role: request.authUser.role,
  });
  return {
    managerId: s.execId,
    managerName: s.name,
    employeeCode: s.employeeCode,
    role: 'sales_executive',
    cityId: s.cityId,
    cityName: s.cityName,
    stateCode: s.stateCode,
  };
}

function getMeta(request: FastifyRequest) {
  return {
    ipAddress: request.ip ?? null,
    userAgent: request.headers['user-agent'] ?? null,
  };
}

function getCurrentTokenHash(request: FastifyRequest): string | null {
  const cookieToken = request.cookies?.refreshToken ?? request.cookies?.refresh_token ?? null;
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return hashToken(cookieToken.trim());
  }
  return null;
}

export const salesExecutiveAccountController = {
  // Profile
  async getProfile(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    return sendSuccess(reply, await salesExecutiveAccountService.getProfile(scope), 'Profile retrieved');
  },
  async updateBasicProfile(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const body = parseOrThrow(ccmUpdateBasicProfileSchema, request.body ?? {});
    const res = await salesExecutiveAccountService.updateBasicProfile(scope, body, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },
  async sendEmailOtp(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const body = parseOrThrow(ccmEmailSendOtpSchema, request.body ?? {});
    const res = await salesExecutiveAccountService.sendEmailChangeOtp(scope, body.new_email);
    return sendSuccess(reply, res, res.message);
  },
  async verifyEmailOtp(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const body = parseOrThrow(ccmEmailVerifyOtpSchema, request.body ?? {});
    const res = await salesExecutiveAccountService.verifyEmailChangeOtp(scope, body, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },
  async sendMobileOtp(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const body = parseOrThrow(ccmMobileSendOtpSchema, request.body ?? {});
    const res = await salesExecutiveAccountService.sendMobileChangeOtp(scope, body.new_mobile);
    return sendSuccess(reply, res, res.message);
  },
  async verifyMobileOtp(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const body = parseOrThrow(ccmMobileVerifyOtpSchema, request.body ?? {});
    const res = await salesExecutiveAccountService.verifyMobileChangeOtp(scope, body, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },

  // Security
  async securityOverview(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    return sendSuccess(
      reply,
      await salesExecutiveAccountService.getSecurityOverview(scope),
      'Security overview retrieved',
    );
  },
  async changePassword(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const body = parseOrThrow(ccmChangePasswordSchema, request.body ?? {});
    const res = await salesExecutiveAccountService.changePassword(
      scope,
      getCurrentTokenHash(request),
      body,
      getMeta(request),
    );
    return sendSuccess(reply, res, res.message);
  },
  async setup2fa(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    return sendSuccess(reply, await salesExecutiveAccountService.setup2fa(scope), '2FA setup initialized');
  },
  async confirm2fa(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const body = parseOrThrow(ccmConfirm2faSchema, request.body ?? {});
    const res = await salesExecutiveAccountService.confirm2fa(scope, body.code, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },
  async disable2fa(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const body = parseOrThrow(ccmDisable2faSchema, request.body ?? {});
    const res = await salesExecutiveAccountService.disable2fa(scope, body, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },
  async regenerateBackupCodes(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const body = parseOrThrow(ccmRegenerateBackupCodesSchema, request.body ?? {});
    const res = await salesExecutiveAccountService.regenerateBackupCodes(
      scope,
      body.password,
      getMeta(request),
    );
    return sendSuccess(reply, res, res.message);
  },
  async listSessions(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    return sendSuccess(
      reply,
      await salesExecutiveAccountService.listSessions(scope, getCurrentTokenHash(request)),
      'Active sessions retrieved',
    );
  },
  async logoutSession(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(ccmAccountIdParamSchema, request.params);
    const res = await salesExecutiveAccountService.logoutSession(
      scope,
      id,
      getCurrentTokenHash(request),
      getMeta(request),
    );
    return sendSuccess(reply, res, res.message);
  },
  async logoutAllSessions(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const res = await salesExecutiveAccountService.logoutAllOtherSessions(
      scope,
      getCurrentTokenHash(request),
      getMeta(request),
    );
    return sendSuccess(reply, res, res.message);
  },
  async loginHistory(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const query = parseOrThrow(ccmLoginHistoryQuerySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await salesExecutiveAccountService.listLoginHistory(scope, query),
      'Login history retrieved',
    );
  },

  // Notifications
  async listNotifications(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const query = parseOrThrow(ccmNotificationsQuerySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await salesExecutiveAccountService.listNotifications(scope, query),
      'Notifications retrieved',
    );
  },
  async recentNotifications(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    return sendSuccess(
      reply,
      await salesExecutiveAccountService.getRecentNotifications(scope),
      'Recent notifications retrieved',
    );
  },
  async unreadCount(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    return sendSuccess(
      reply,
      await salesExecutiveAccountService.getUnreadCount(scope),
      'Unread count retrieved',
    );
  },
  async notificationDetail(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(ccmAccountIdParamSchema, request.params);
    return sendSuccess(
      reply,
      await salesExecutiveAccountService.getNotificationDetail(scope, id),
      'Notification retrieved',
    );
  },
  async markRead(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(ccmAccountIdParamSchema, request.params);
    return sendSuccess(
      reply,
      await salesExecutiveAccountService.markNotificationReadState(scope, id, true),
      'Notification marked as read',
    );
  },
  async markUnread(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(ccmAccountIdParamSchema, request.params);
    return sendSuccess(
      reply,
      await salesExecutiveAccountService.markNotificationReadState(scope, id, false),
      'Notification marked as unread',
    );
  },
  async markAllRead(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const res = await salesExecutiveAccountService.markAllNotificationsRead(scope);
    return sendSuccess(reply, res, res.message);
  },
  async notificationFilters(_request: FastifyRequest, reply: FastifyReply) {
    return sendSuccess(
      reply,
      salesExecutiveAccountService.getNotificationFilters(),
      'Notification filters retrieved',
    );
  },
};
