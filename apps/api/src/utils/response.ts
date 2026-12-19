import type { FastifyReply } from 'fastify';
import {
  buildPaginationMeta,
  HTTP_STATUS,
  type ApiErrorResponse,
  type ApiPaginatedResponse,
  type ApiSuccessResponse,
} from '@real-estate/shared';

export function sendSuccess<TData, TMeta = Record<string, unknown>>(
  reply: FastifyReply,
  data: TData,
  message = 'Operation successful',
  statusCode: number = HTTP_STATUS.OK,
  meta?: TMeta,
): FastifyReply {
  const payload: ApiSuccessResponse<TData, TMeta> = {
    success: true,
    message,
    data,
    ...(meta !== undefined ? { meta } : {}),
  };
  return reply.code(statusCode).send(payload);
}

export function sendCreated<TData>(
  reply: FastifyReply,
  data: TData,
  message = 'Resource created successfully',
): FastifyReply {
  return sendSuccess(reply, data, message, HTTP_STATUS.CREATED);
}

export function sendPaginated<TItem>(
  reply: FastifyReply,
  items: TItem[],
  pagination: { page: number; limit: number; total: number },
  message = 'Data retrieved successfully',
): FastifyReply {
  const payload: ApiPaginatedResponse<TItem> = {
    success: true,
    message,
    data: items,
    meta: buildPaginationMeta(pagination.page, pagination.limit, pagination.total),
  };
  return reply.code(HTTP_STATUS.OK).send(payload);
}

export function buildErrorPayload(
  message: string,
  code: string,
  errors: ApiErrorResponse['errors'] = [],
  requestId?: string,
): ApiErrorResponse {
  return {
    success: false,
    message,
    errors,
    code,
    ...(requestId ? { requestId } : {}),
  };
}
