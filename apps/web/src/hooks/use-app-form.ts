'use client';

import * as React from 'react';
import {
  useForm,
  useFormContext,
  type FieldPath,
  type FieldValues,
  type Path,
  type SubmitHandler,
  type UseFormProps,
  type UseFormReturn,
} from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { ZodType, ZodTypeDef } from 'zod';
import { ApiClientError } from '@/lib/api-client';

export interface UseAppFormOptions<TValues extends FieldValues> extends Omit<
  UseFormProps<TValues>,
  'resolver'
> {
  schema: ZodType<TValues, ZodTypeDef, unknown>;
}

/**
 * Standardized form hook powered by React Hook Form + Zod.
 */
export function useAppForm<TValues extends FieldValues>({
  schema,
  mode = 'onBlur',
  ...options
}: UseAppFormOptions<TValues>): UseFormReturn<TValues> {
  return useForm<TValues>({
    ...options,
    mode,
    resolver: zodResolver(schema),
  });
}

/**
 * Convenience hook for reading field state and error inside a FormProvider.
 */
export function useFormField<TValues extends FieldValues>(name: FieldPath<TValues>) {
  const form = useFormContext<TValues>();
  const fieldState = form.getFieldState(name, form.formState);
  return {
    name,
    error: fieldState.error?.message,
    invalid: fieldState.invalid,
    isDirty: fieldState.isDirty,
    isTouched: fieldState.isTouched,
  };
}

/**
 * Maps server-side API validation errors directly onto form fields.
 */
export function useFormValidation<TValues extends FieldValues>(form: UseFormReturn<TValues>) {
  const applyServerErrors = React.useCallback(
    (error: unknown): string | null => {
      if (error instanceof ApiClientError) {
        if (error.errors.length > 0) {
          for (const detail of error.errors) {
            if (detail.field) {
              form.setError(detail.field as Path<TValues>, {
                type: 'server',
                message: detail.message,
              });
            }
          }
        }
        return error.message;
      }
      if (error instanceof Error) {
        return error.message;
      }
      return 'An unexpected error occurred';
    },
    [form],
  );

  return { applyServerErrors };
}

/**
 * Wraps form submission with loading state and centralized server error mapping.
 */
export function useFormSubmit<TValues extends FieldValues>(
  form: UseFormReturn<TValues>,
  onSubmit: (values: TValues) => Promise<void> | void,
) {
  const { applyServerErrors } = useFormValidation(form);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [isPending, setIsPending] = React.useState(false);
  const inFlightRef = React.useRef(false);

  const handleSubmit: SubmitHandler<TValues> = async (values) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setIsPending(true);
    setServerError(null);
    try {
      await onSubmit(values);
    } catch (error) {
      setServerError(applyServerErrors(error));
    } finally {
      inFlightRef.current = false;
      setIsPending(false);
    }
  };

  return {
    onSubmit: form.handleSubmit(handleSubmit),
    isSubmitting: isPending || form.formState.isSubmitting,
    serverError,
    clearServerError: () => setServerError(null),
  };
}
