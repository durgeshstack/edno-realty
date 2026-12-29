import { ApiClientError } from '@/lib/api-client';

export interface ParsedFormErrors {
  fieldErrors: Record<string, string>;
  generalError: string | null;
}

/**
 * Splits an API or unknown error into field-level validation errors and an
 * optional general/fallback banner message (only used when no field errors exist
 * or when a non-validation server/network failure occurs).
 */
export function extractFieldErrors(err: unknown): ParsedFormErrors {
  if (err instanceof ApiClientError) {
    const fieldErrors: Record<string, string> = {};
    let hasUnmapped = false;

    for (const detail of err.errors) {
      const key = detail.field?.trim();
      if (key) {
        if (!fieldErrors[key]) {
          fieldErrors[key] = detail.message;
        }
      } else {
        hasUnmapped = true;
      }
    }

    if (Object.keys(fieldErrors).length > 0) {
      return {
        fieldErrors,
        generalError: hasUnmapped ? err.message : null,
      };
    }

    return {
      fieldErrors: {},
      generalError: err.message,
    };
  }

  return {
    fieldErrors: {},
    generalError: err instanceof Error ? err.message : 'Something went wrong. Please try again.',
  };
}

/**
 * Smoothly scrolls to and focuses the first invalid field wrapper marked with
 * `data-field="<key>"` inside `container`.
 */
export function scrollToFirstFieldError(
  container: HTMLElement | null,
  errors: Record<string, string>,
  preferredOrder: string[] = [],
): void {
  if (!container) return;

  const keys = Object.keys(errors);
  if (keys.length === 0) return;

  const firstKey =
    preferredOrder.find((k) => Boolean(errors[k])) ??
    keys[0];

  if (!firstKey) return;

  const escaped =
    typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
      ? CSS.escape(firstKey)
      : firstKey.replace(/"/g, '\\"');

  const wrapper = container.querySelector<HTMLElement>(`[data-field="${escaped}"]`);
  if (!wrapper) return;

  wrapper.scrollIntoView({ behavior: 'smooth', block: 'center' });

  const focusable = wrapper.querySelector<HTMLElement>(
    'input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled]), button:not([disabled])',
  );
  if (focusable) {
    window.setTimeout(() => {
      focusable.focus({ preventScroll: true });
    }, 150);
  }
}

export const FIELD_ERROR_CLASS = 'mt-1 text-xs font-medium text-red-500 dark:text-rose-400';
export const FIELD_INVALID_BORDER_CLASS =
  'border-red-500 focus-visible:ring-red-500/30 dark:border-rose-400';
