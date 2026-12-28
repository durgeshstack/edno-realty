'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  MessageSquare,
} from 'lucide-react';
import { loginSchema, type LoginInput } from '@real-estate/validation';
import type { ApiSuccessResponse, AuthUser } from '@real-estate/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FormFieldWrapper } from '@/components/forms/form-field';
import { getRoleDashboardPath } from '@/config/navigation';
import { apiClient } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { useAppForm, useFormSubmit } from '@/hooks/use-app-form';
import { useAuthStore } from '@/stores/auth-store';

type AuthMethod = 'password' | 'otp';

export interface PortalAuthCardProps {
  role: 'builder' | 'partner' | 'staff';
  ctaLabel: string;
  helperText?: string;
}

export function PortalAuthCard({ role, ctaLabel, helperText }: PortalAuthCardProps) {
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);

  const [authMethod, setAuthMethod] = React.useState<AuthMethod>('password');
  const [showPassword, setShowPassword] = React.useState(false);
  const [otpCode, setOtpCode] = React.useState('');
  const [otpNotice, setOtpNotice] = React.useState<string | null>(null);
  const [otpError, setOtpError] = React.useState<string | null>(null);
  const [otpSending, setOtpSending] = React.useState(false);
  const [otpVerifying, setOtpVerifying] = React.useState(false);
  const [isRedirecting, setIsRedirecting] = React.useState(false);

  const form = useAppForm<LoginInput>({
    schema: loginSchema,
    defaultValues: { email: '', password: '' },
  });

  const { onSubmit, isSubmitting, serverError } = useFormSubmit(form, async (values) => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ user: AuthUser; accessToken: string; expiresIn: string }>
    >('/auth/login', { ...values, portal: role }, { skipAuth: true });

    setIsRedirecting(true);
    setSession(res.data.user, res.data.accessToken);
    router.push(getRoleDashboardPath(res.data.user.role));
  });

  const isSigningIn = isSubmitting || isRedirecting;

  async function handleOtpRequest() {
    if (otpSending) return;
    const email = form.getValues('email').trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setOtpError('Please enter a valid email address first.');
      return;
    }
    setOtpSending(true);
    setOtpError(null);
    setOtpNotice(null);
    try {
      await apiClient.post<ApiSuccessResponse<{ sent: boolean }>>(
        '/auth/login-otp/request',
        { email, portal: role },
        { skipAuth: true },
      );
      setOtpNotice(`If an active ${role} account exists, a 6-digit code was sent to ${email}.`);
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : 'Failed to send verification code.');
    } finally {
      setOtpSending(false);
    }
  }

  async function handleOtpSignIn(e: React.FormEvent) {
    e.preventDefault();
    if (otpVerifying || isRedirecting) return;
    const email = form.getValues('email').trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setOtpError('Please enter a valid email address.');
      return;
    }
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setOtpError('Please enter the 6-digit verification code.');
      return;
    }
    setOtpVerifying(true);
    setOtpError(null);
    try {
      const res = await apiClient.post<
        ApiSuccessResponse<{ user: AuthUser; accessToken: string; expiresIn: string }>
      >('/auth/login-otp/verify', { email, code: otpCode.trim(), portal: role }, { skipAuth: true });
      setIsRedirecting(true);
      setSession(res.data.user, res.data.accessToken);
      router.push(getRoleDashboardPath(res.data.user.role));
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : 'Invalid or expired verification code.');
    } finally {
      setOtpVerifying(false);
    }
  }

  return (
    <div className="space-y-4">
      {helperText ? <p className="text-[13px] leading-[18px] text-muted-foreground">{helperText}</p> : null}

      <div
        role="tablist"
        aria-label="Authentication Method"
        className="grid grid-cols-2 gap-1 rounded border border-border bg-surface-low p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={authMethod === 'password'}
          onClick={() => {
            setAuthMethod('password');
            setOtpNotice(null);
            setOtpError(null);
          }}
          className={cn(
            'inline-flex items-center justify-center gap-2 rounded-sm px-3 py-1.5 text-xs font-semibold transition-colors duration-150 ease-out',
            authMethod === 'password'
              ? 'border border-border bg-card text-foreground'
              : 'border border-transparent text-muted-foreground hover:text-foreground',
          )}
        >
          <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Password</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={authMethod === 'otp'}
          onClick={() => {
            setAuthMethod('otp');
            setOtpError(null);
          }}
          className={cn(
            'inline-flex items-center justify-center gap-2 rounded-sm px-3 py-1.5 text-xs font-semibold transition-colors duration-150 ease-out',
            authMethod === 'otp'
              ? 'border border-border bg-card text-foreground'
              : 'border border-transparent text-muted-foreground hover:text-foreground',
          )}
        >
          <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
          <span>OTP Verification</span>
        </button>
      </div>

      {authMethod === 'password' ? (
        <form onSubmit={onSubmit} className="space-y-4">
          <FormFieldWrapper
            label="Email Address"
            htmlFor={`${role}-email`}
            error={form.formState.errors.email?.message}
          >
            <Input
              id={`${role}-email`}
              type="email"
              autoComplete="email"
              placeholder={
                role === 'builder'
                  ? 'builder@company.com'
                  : role === 'partner'
                    ? 'partner@agency.com'
                    : 'name@ednorealty.com'
              }
              className="h-10"
              {...form.register('email')}
            />
          </FormFieldWrapper>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor={`${role}-password`} className="text-sm font-medium text-foreground">
                Password
              </Label>
              <Link
                href="/forgot-password"
                className="text-xs font-semibold text-brand underline-offset-4 hover:underline"
              >
                Forgot Password?
              </Link>
            </div>
            <div className="relative">
              <Input
                id={`${role}-password`}
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter your password"
                className="h-10 pl-3.5 pr-10"
                {...form.register('password')}
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {form.formState.errors.password?.message ? (
              <p role="alert" className="text-xs text-destructive">
                {form.formState.errors.password.message}
              </p>
            ) : null}
          </div>

          {serverError ? (
            <p role="alert" className="text-xs font-medium text-destructive">
              {serverError}
            </p>
          ) : null}

          <Button
            type="submit"
            size="lg"
            className="h-10 w-full"
            disabled={isSigningIn}
            aria-busy={isSigningIn}
          >
            {isSigningIn ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Signing in...</span>
              </>
            ) : (
              <>
                <span>{ctaLabel}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            )}
          </Button>
        </form>
      ) : (
        <form onSubmit={handleOtpSignIn} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor={`${role}-otp-email`} className="text-sm font-medium text-foreground">
              Email Address
            </Label>
            <Input
              id={`${role}-otp-email`}
              type="email"
              autoComplete="email"
              placeholder={
                role === 'builder'
                  ? 'builder@company.com'
                  : role === 'partner'
                    ? 'partner@agency.com'
                    : 'name@ednorealty.com'
              }
              className="h-10"
              {...form.register('email')}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor={`${role}-otp-code`} className="text-sm font-medium text-foreground">
                6-Digit One-Time Passcode
              </Label>
              <button
                type="button"
                disabled={otpSending}
                onClick={() => void handleOtpRequest()}
                className="text-xs font-semibold text-brand hover:underline disabled:opacity-50"
              >
                {otpSending ? 'Sending...' : otpNotice ? 'Resend OTP' : 'Send OTP'}
              </button>
            </div>
            <Input
              id={`${role}-otp-code`}
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={otpCode}
              onChange={(e) => {
                setOtpCode(e.target.value.replace(/\D/g, ''));
                setOtpError(null);
              }}
              placeholder="• • • • • •"
              className="h-10 font-mono tracking-widest tabular-nums"
            />
            <p className="text-xs text-muted-foreground">
              {otpNotice ?? 'We will dispatch a verification code to your registered email.'}
            </p>
          </div>

          {otpError ? (
            <p role="alert" className="text-xs font-medium text-destructive">
              {otpError}
            </p>
          ) : null}

          <Button
            type="submit"
            size="lg"
            className="h-10 w-full"
            disabled={otpSending || otpVerifying || isRedirecting}
            aria-busy={otpSending || otpVerifying || isRedirecting}
          >
            {otpSending || otpVerifying || isRedirecting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>{otpSending ? 'Sending code...' : 'Signing in...'}</span>
              </>
            ) : (
              <>
                <span>{ctaLabel}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            )}
          </Button>
        </form>
      )}
    </div>
  );
}
