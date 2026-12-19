import type { FastifyError, FastifyInstance } from 'fastify';
import fp from 'fastify-plugin';
import { ZodError } from 'zod';
import { ERROR_CODES, HTTP_STATUS } from '@real-estate/shared';
import { isProduction } from '../config/env.js';
import { AppError } from '../core/errors/index.js';
import { buildErrorPayload } from '../utils/response.js';
import { formatZodErrors } from '../utils/validate.js';

async function errorHandlerPlugin(app: FastifyInstance): Promise<void> {
  app.setNotFoundHandler((request, reply) => {
    reply
      .code(HTTP_STATUS.NOT_FOUND)
      .send(
        buildErrorPayload(
          `Route ${request.method} ${request.url} not found`,
          ERROR_CODES.NOT_FOUND,
          [],
          request.id,
        ),
      );
  });

  app.setErrorHandler((error: FastifyError | Error, request, reply) => {
    if (error instanceof AppError) {
      return reply
        .code(error.statusCode)
        .send(buildErrorPayload(error.message, error.code, error.errors, request.id));
    }

    if (error instanceof ZodError) {
      return reply
        .code(HTTP_STATUS.UNPROCESSABLE_ENTITY)
        .send(
          buildErrorPayload(
            'Validation failed',
            ERROR_CODES.VALIDATION_ERROR,
            formatZodErrors(error),
            request.id,
          ),
        );
    }

    const fastifyErr = error as FastifyError;
    if (fastifyErr.statusCode === HTTP_STATUS.TOO_MANY_REQUESTS) {
      return reply
        .code(HTTP_STATUS.TOO_MANY_REQUESTS)
        .send(
          buildErrorPayload(
            'Too many requests. Please try again later.',
            ERROR_CODES.RATE_LIMIT_EXCEEDED,
            [],
            request.id,
          ),
        );
    }

    request.log.error({ err: error, requestId: request.id }, 'Unhandled server error');

    return reply
      .code(HTTP_STATUS.INTERNAL_SERVER_ERROR)
      .send(
        buildErrorPayload(
          isProduction ? 'An unexpected error occurred' : error.message,
          ERROR_CODES.INTERNAL_ERROR,
          [],
          request.id,
        ),
      );
  });
}

export default fp(errorHandlerPlugin, { name: 'error-handler' });
