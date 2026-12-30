'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Download,
  Eye,
  Loader2,
  LogIn,
  PhoneCall,
  Plus,
  Save,
  Search,
  Send,
  Share2,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export type EdnoAnimatedButtonAction =
  | 'search'
  | 'create'
  | 'save'
  | 'submit'
  | 'send'
  | 'view'
  | 'download'
  | 'share'
  | 'callback'
  | 'visit'
  | 'login'
  | 'approve'
  | 'next';

const ACTION_ICONS: Record<EdnoAnimatedButtonAction, LucideIcon> = {
  search: Search,
  create: Plus,
  save: Save,
  submit: Send,
  send: Send,
  view: Eye,
  download: Download,
  share: Share2,
  callback: PhoneCall,
  visit: Calendar,
  login: LogIn,
  approve: CheckCircle2,
  next: ArrowRight,
};

const SIZE_CLASSES = {
  sm: 'h-8 px-3.5 text-[11px]',
  default: 'h-10 px-5 text-xs',
  lg: 'h-11 px-7 text-sm',
} as const;

const ICON_SIZE_CLASSES = {
  sm: 'h-3.5 w-3.5',
  default: 'h-4 w-4',
  lg: 'h-4 w-4',
} as const;

export interface EdnoAnimatedButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Semantic action that automatically selects a matching Lucide icon. */
  action?: EdnoAnimatedButtonAction;
  /** Optional custom icon component or ReactNode (overrides `action`). */
  icon?: LucideIcon | React.ReactNode;
  iconPosition?: 'left' | 'right';
  size?: keyof typeof SIZE_CLASSES;
  loading?: boolean;
  /** Optional Next.js Link destination; renders an anchor instead of a button. */
  href?: string;
}

/**
 * Reusable EDNO animated CTA button (Light & Dark mode from Stitch reference).
 * Uses a rotating nebula border glow, twinkling star field, press scale, and
 * action-aware dynamic icon animation. Respects prefers-reduced-motion.
 */
export const EdnoAnimatedButton = React.forwardRef<
  HTMLButtonElement,
  EdnoAnimatedButtonProps
>(
  (
    {
      action,
      icon,
      iconPosition = 'right',
      size = 'default',
      loading = false,
      href,
      className,
      children,
      disabled,
      type = 'button',
      ...props
    },
    ref,
  ) => {
    const iconCls = cn('edno-galaxy-btn__icon', ICON_SIZE_CLASSES[size]);

    const renderIcon = () => {
      if (loading) {
        return <Loader2 className={cn(ICON_SIZE_CLASSES[size], 'shrink-0 animate-spin')} />;
      }
      if (icon) {
        if (React.isValidElement(icon)) {
          return <span className={iconCls}>{icon}</span>;
        }
        const CustomIcon = icon as LucideIcon;
        return <CustomIcon className={iconCls} aria-hidden="true" />;
      }
      if (action) {
        const ActionIcon = ACTION_ICONS[action];
        return <ActionIcon className={iconCls} aria-hidden="true" />;
      }
      return <ArrowRight className={iconCls} aria-hidden="true" />;
    };

    const inner = (
      <>
        <span className="edno-galaxy-btn__content">
          {iconPosition === 'left' ? renderIcon() : null}
          <span>{children}</span>
          {iconPosition === 'right' ? renderIcon() : null}
        </span>
        <span className="edno-galaxy-btn__stars" aria-hidden="true" />
      </>
    );

    const classes = cn('edno-galaxy-btn', SIZE_CLASSES[size], className);

    if (href && !disabled && !loading) {
      return (
        <Link href={href} className={classes}>
          {inner}
        </Link>
      );
    }

    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        className={classes}
        {...props}
      >
        {inner}
      </button>
    );
  },
);

EdnoAnimatedButton.displayName = 'EdnoAnimatedButton';
