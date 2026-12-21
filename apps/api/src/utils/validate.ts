import type { ZodError, ZodType, ZodTypeDef } from 'zod';
import type { ApiErrorDetail } from '@real-estate/shared';
import { ValidationError } from '../core/errors/index.js';

export function formatZodErrors(error: ZodError): ApiErrorDetail[] {
  return error.issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.join('.') : undefined,
    message: issue.message,
    code: issue.code,
  }));
}

export function parseOrThrow<TOutput, TDef extends ZodTypeDef = ZodTypeDef, TInput = unknown>(
  schema: ZodType<TOutput, TDef, TInput>,
  input: unknown,
): TOutput {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ValidationError('Validation failed', formatZodErrors(result.error));
  }
  return result.data;
}
