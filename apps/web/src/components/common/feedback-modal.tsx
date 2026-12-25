'use client';

import * as React from 'react';
import Link from 'next/link';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { create } from 'zustand';
import { AlertCircle, AlertTriangle, Check, Clock, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export type FeedbackModalVariant = 'error' | 'success' | 'warning';

export interface FeedbackModalOptions {
  variant: FeedbackModalVariant;
  title: string;
  description: string;
  referenceLabel?: string;
  referenceCode?: string;
  badgeLabel?: string;
  timestamp?: string;
  detailsHref?: string;
  detailsLabel?: string;
  onDetailsClick?: () => void;
  confirmCheckboxLabel?: string;
  primaryLabel?: string;
  secondaryLabel?: string;
  hideSecondary?: boolean;
  onPrimary?: () => void | Promise<void>;
  onSecondary?: () => void;
}

export interface FeedbackModalProps extends FeedbackModalOptions {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isPrimaryLoading?: boolean;
}

const DEFAULT_PRIMARY_LABEL: Record<FeedbackModalVariant, string> = {
  error: 'Retry',
  success: 'Done',
  warning: 'Submit for Review',
};

const DEFAULT_SECONDARY_LABEL: Record<FeedbackModalVariant, string> = {
  error: 'Close',
  success: 'Close',
  warning: 'Cancel',
};

function formatUtcTimestamp(date: Date = new Date()): string {
  const formatted = date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'UTC',
  });
  return `${formatted.replace(',', '')} UTC`;
}

export function FeedbackModal({
  open,
  onOpenChange,
  variant,
  title,
  description,
  referenceLabel = 'Error Reference ID',
  referenceCode,
  badgeLabel,
  timestamp,
  detailsHref,
  detailsLabel = 'View Details',
  onDetailsClick,
  confirmCheckboxLabel,
  primaryLabel,
  secondaryLabel,
  hideSecondary,
  onPrimary,
  onSecondary,
  isPrimaryLoading = false,
}: FeedbackModalProps) {
  const [checked, setChecked] = React.useState(false);
  const [running, setRunning] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setChecked(false);
      setRunning(false);
    }
  }, [open, title, variant]);

  const busy = isPrimaryLoading || running;
  const requiresCheck = Boolean(confirmCheckboxLabel);
  const primaryDisabled = busy || (requiresCheck && !checked);
  const showSecondary = hideSecondary !== undefined ? !hideSecondary : variant !== 'success';
  const resolvedPrimaryLabel =
    primaryLabel ?? (variant === 'error' && !onPrimary ? 'OK' : DEFAULT_PRIMARY_LABEL[variant]);
  const resolvedSecondaryLabel = secondaryLabel ?? DEFAULT_SECONDARY_LABEL[variant];

  const handleClose = () => {
    if (busy) return;
    onSecondary?.();
    onOpenChange(false);
  };

  const handlePrimaryClick = async () => {
    if (primaryDisabled) return;
    if (!onPrimary) {
      onOpenChange(false);
      return;
    }
    try {
      setRunning(true);
      await onPrimary();
      onOpenChange(false);
    } finally {
      setRunning(false);
    }
  };

  const isAlert = variant === 'error' || variant === 'warning';
  const resolvedTimestamp =
    variant === 'success' ? (timestamp ?? formatUtcTimestamp()) : timestamp;

  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !busy) {
          onSecondary?.();
        }
        if (!busy) {
          onOpenChange(nextOpen);
        }
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          className={cn(
            'animate-feedback-backdrop fixed inset-0 z-[100] backdrop-blur-[2px]',
            variant === 'error' ? 'bg-slate-900/45 dark:bg-black/65' : 'bg-slate-900/40 dark:bg-black/60',
          )}
        />
        <DialogPrimitive.Content
          role={isAlert ? 'alertdialog' : 'dialog'}
          aria-modal="true"
          className={cn(
            'animate-feedback-dialog fixed left-1/2 top-1/2 z-[101] flex w-[calc(100%-2rem)] flex-col gap-5 rounded-[12px] border border-border bg-card text-card-foreground shadow-[0_20px_50px_-12px_rgba(15,23,42,0.28)] focus:outline-none',
            variant === 'warning' ? 'max-w-[460px] p-6' : variant === 'success' ? 'max-w-[440px] p-7' : 'max-w-[440px] p-6',
          )}
        >
          {/* Icon + Title & Description */}
          <div className="flex items-start gap-4">
            {variant === 'error' ? (
              <div className="animate-feedback-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#DC2626] text-white shadow-sm ring-4 ring-red-50 dark:ring-red-950/60">
                <AlertCircle className="h-5 w-5" strokeWidth={2.25} aria-hidden="true" />
              </div>
            ) : variant === 'success' ? (
              <div className="animate-feedback-icon flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-emerald-200/80 bg-emerald-50 dark:border-emerald-800/70 dark:bg-emerald-950/50">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#16A34A] text-white shadow-sm">
                  <Check className="h-[18px] w-[18px]" strokeWidth={2.5} aria-hidden="true" />
                </div>
              </div>
            ) : (
              <div className="animate-feedback-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-amber-200 bg-amber-50 text-[#D97706] dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-400">
                <AlertTriangle className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
              </div>
            )}

            <div className="flex min-w-0 flex-col gap-1.5">
              <DialogPrimitive.Title className="text-[18px] font-bold leading-6 tracking-tight text-foreground">
                {title}
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="text-[14px] leading-5 text-muted-foreground">
                {description}
              </DialogPrimitive.Description>
            </div>
          </div>

          {/* Error Reference Strip */}
          {variant === 'error' && referenceCode ? (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-red-200/80 bg-red-50/90 px-3.5 py-2.5 dark:border-red-900/70 dark:bg-red-950/40">
              <span className="text-[12px] font-medium text-red-800 dark:text-red-300">
                {referenceLabel}
              </span>
              <code className="font-mono text-[12px] font-medium tracking-wide text-[#DC2626] dark:text-red-400">
                {referenceCode}
              </code>
            </div>
          ) : null}

          {/* Success Compact Metadata Row */}
          {variant === 'success' && (resolvedTimestamp || badgeLabel) ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/50 px-3.5 py-2.5">
              {resolvedTimestamp ? (
                <div className="flex items-center gap-2 text-[12px] tabular-nums text-muted-foreground">
                  <Clock className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
                  <span>{resolvedTimestamp}</span>
                </div>
              ) : (
                <span />
              )}
              {badgeLabel ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[12px] font-medium text-[#15803D] dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
                  <span>{badgeLabel}</span>
                </span>
              ) : null}
            </div>
          ) : null}

          {/* Warning Confirmation Checkbox */}
          {variant === 'warning' && confirmCheckboxLabel ? (
            <label className="flex cursor-pointer select-none items-center gap-2.5 rounded-lg border border-amber-200/80 bg-amber-50/60 px-3.5 py-2.5 dark:border-amber-900/60 dark:bg-amber-950/30">
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => setChecked(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#D97706] accent-[#D97706] focus:ring-[#D97706]"
              />
              <span className="text-[13px] font-medium text-foreground">
                {confirmCheckboxLabel}
              </span>
            </label>
          ) : null}

          {/* Footer Actions */}
          <div
            className={cn(
              'flex items-center gap-2.5 pt-1',
              variant === 'warning' && 'border-t border-border/70 pt-4',
              variant === 'success' && (detailsHref || onDetailsClick)
                ? 'justify-between'
                : 'justify-end',
            )}
          >
            {variant === 'success' && detailsHref ? (
              <Link
                href={detailsHref}
                onClick={() => onOpenChange(false)}
                className="text-[13px] font-medium text-muted-foreground underline decoration-border underline-offset-4 transition-colors hover:text-foreground hover:decoration-foreground/50"
              >
                {detailsLabel}
              </Link>
            ) : variant === 'success' && onDetailsClick ? (
              <button
                type="button"
                onClick={() => {
                  onDetailsClick();
                  onOpenChange(false);
                }}
                className="text-[13px] font-medium text-muted-foreground underline decoration-border underline-offset-4 transition-colors hover:text-foreground hover:decoration-foreground/50"
              >
                {detailsLabel}
              </button>
            ) : null}

            <div className="flex items-center gap-2.5">
              {showSecondary ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleClose}
                  className="rounded-lg border border-input bg-background px-4 py-2 text-[14px] font-medium text-foreground transition-colors hover:bg-accent focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50"
                >
                  {resolvedSecondaryLabel}
                </button>
              ) : null}

              <button
                type="button"
                disabled={primaryDisabled}
                onClick={() => void handlePrimaryClick()}
                className={cn(
                  'inline-flex items-center justify-center gap-2 rounded-lg text-[14px] font-semibold text-white shadow-sm transition-colors focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50',
                  variant === 'error' &&
                    'bg-[#DC2626] px-4 py-2 hover:bg-red-700 focus:ring-red-500',
                  variant === 'success' &&
                    'bg-[#16A34A] px-5 py-2.5 hover:bg-green-700 focus:ring-[#16A34A]',
                  variant === 'warning' &&
                    'bg-[#D97706] px-4 py-2 hover:bg-amber-700 focus:ring-[#D97706]',
                )}
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                <span>{resolvedPrimaryLabel}</span>
              </button>
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

interface FeedbackModalStoreState {
  open: boolean;
  options: FeedbackModalOptions | null;
  show: (options: FeedbackModalOptions) => void;
  close: () => void;
}

export const useFeedbackModalStore = create<FeedbackModalStoreState>((set) => ({
  open: false,
  options: null,
  show: (options) => set({ open: true, options }),
  close: () => set({ open: false }),
}));

/**
 * Imperative helpers so any handler across the app can trigger the animated
 * Error, Success, or Warning modal without local dialog boilerplate.
 */
export const feedbackModal = {
  error: (options: Omit<FeedbackModalOptions, 'variant'>) =>
    useFeedbackModalStore.getState().show({ ...options, variant: 'error' }),
  success: (options: Omit<FeedbackModalOptions, 'variant'>) =>
    useFeedbackModalStore.getState().show({ ...options, variant: 'success' }),
  warning: (options: Omit<FeedbackModalOptions, 'variant'>) =>
    useFeedbackModalStore.getState().show({ ...options, variant: 'warning' }),
  close: () => useFeedbackModalStore.getState().close(),
};

/**
 * Infers the right animated modal variant (error / warning / success) from a notice message
 * and opens the global FeedbackModal without duplicating classification logic.
 */
export function showFeedbackFromNotice(
  message: string,
  explicitType?: 'success' | 'ok' | 'error' | 'warning',
): void {
  const text = message.trim();
  if (!text) return;
  const lower = text.toLowerCase();

  if (
    explicitType !== 'error' &&
    explicitType !== 'warning' &&
    (lower.includes('refreshed') || lower.includes('copied'))
  ) {
    return;
  }

  if (explicitType === 'error') {
    feedbackModal.error({
      title: 'Action Failed',
      description: text,
    });
    return;
  }

  if (explicitType === 'warning') {
    feedbackModal.warning({
      title: 'Attention Required',
      description: text,
    });
    return;
  }

  if (
    !explicitType &&
    /\b(failed|unable|error|cannot|could not|invalid|denied|blocked|forbidden)\b/.test(lower)
  ) {
    feedbackModal.error({
      title: 'Action Failed',
      description: text,
    });
    return;
  }

  if (!explicitType && /\b(duplicate|warning|already exists|pending review)\b/.test(lower)) {
    feedbackModal.warning({
      title: 'Attention Required',
      description: text,
    });
    return;
  }

  feedbackModal.success({
    title: 'Action Completed',
    description: text,
    badgeLabel: 'Completed',
  });
}

export function GlobalFeedbackModal() {
  const open = useFeedbackModalStore((s) => s.open);
  const options = useFeedbackModalStore((s) => s.options);
  const close = useFeedbackModalStore((s) => s.close);

  if (!options) return null;

  return (
    <FeedbackModal
      {...options}
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) close();
      }}
    />
  );
}
