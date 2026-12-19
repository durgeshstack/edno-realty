import { ERROR_CODES, HTTP_STATUS, type ApiErrorDetail } from '@real-estate/shared';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly errors: ApiErrorDetail[];
  public readonly isOperational: boolean;

  constructor(
    message: string,
    options: {
      statusCode?: number;
      code?: string;
      errors?: ApiErrorDetail[];
      isOperational?: boolean;
      cause?: unknown;
    } = {},
  ) {
    super(message, options.cause ? { cause: options.cause } : undefined);
    this.name = this.constructor.name;
    this.statusCode = options.statusCode ?? HTTP_STATUS.INTERNAL_SERVER_ERROR;
    this.code = options.code ?? ERROR_CODES.INTERNAL_ERROR;
    this.errors = options.errors ?? [];
    this.isOperational = options.isOperational ?? true;
    Error.captureStackTrace?.(this, this.constructor);
  }
}

export class BadRequestError extends AppError {
  constructor(
    message = 'Bad request',
    errors: ApiErrorDetail[] = [],
    code: string = ERROR_CODES.BAD_REQUEST,
  ) {
    super(message, { statusCode: HTTP_STATUS.BAD_REQUEST, code, errors });
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Validation failed', errors: ApiErrorDetail[] = []) {
    super(message, {
      statusCode: HTTP_STATUS.UNPROCESSABLE_ENTITY,
      code: ERROR_CODES.VALIDATION_ERROR,
      errors,
    });
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required', code: string = ERROR_CODES.UNAUTHORIZED) {
    super(message, { statusCode: HTTP_STATUS.UNAUTHORIZED, code });
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to perform this action') {
    super(message, { statusCode: HTTP_STATUS.FORBIDDEN, code: ERROR_CODES.FORBIDDEN });
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found', code: string = ERROR_CODES.NOT_FOUND) {
    super(message, { statusCode: HTTP_STATUS.NOT_FOUND, code });
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Resource conflict', code: string = ERROR_CODES.CONFLICT) {
    super(message, { statusCode: HTTP_STATUS.CONFLICT, code });
  }
}
