'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Loader2, Mail, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { EdnoLogo } from '@/components/common/edno-logo';
import { ThemeSwitcher } from '@/components/common/theme-switcher';
import { OtpDigitInput } from '@/features/customer-enquiry/components/otp-digit-input';
import { ApiClientError } from '@/lib/api-client';
import {
  customerLoginResendOtp,
  customerLoginSendOtp,
  customerLoginVerifyOtp,
} from '../api/customer-account.api';

export function AccountLoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [step, setStep] = React.useState<'email' | 'otp'>('email');
  const [email, setEmail] = React.useState('');
  const [otpToken, setOtpToken] = React.useState('');
  const [otpCode, setOtpCode] = React.useState('');
  const [cooldown, setCooldown] = React.useState(0);
  const [submitting, setSubmitting] = React.useState(false);
  const [resending, setResending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [infoMessage, setInfoMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setInterval(() => setCooldown((p) => Math.max(0, p - 1)), 1000);
    return () => window.clearInterval(t);
  }, [cooldown]);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await customerLoginSendOtp(email.trim().toLowerCase());
      setOtpToken(res.otp_token);
      setOtpCode('');
      setCooldown(60);
      setInfoMessage(res.message);
      setStep('otp');
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to send login code right now. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^\d{6}$/.test(otpCode)) {
      setError('Please enter the 6-digit login code.');
      return;
    }

    setSubmitting(true);
    try {
      await customerLoginVerifyOtp(otpToken, otpCode);
      // Clear any stale 401 error cached before login so AccountShell does not bounce back.
      queryClient.removeQueries({ queryKey: ['customer-account'] });
      router.replace('/account/enquiries');
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Invalid or expired code. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || !otpToken) return;
    setResending(true);
    setError(null);
    try {
      const res = await customerLoginResendOtp(otpToken);
      setInfoMessage(res.message);
      setOtpCode('');
      setCooldown(60);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to resend code.');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-portal-surface text-foreground">
      <header className="border-b border-border bg-portal-surface/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 md:px-6">
          <Link href="/" aria-label="EDNO Realty Home">
            <EdnoLogo variant="horizontal" className="h-7" />
          </Link>
          <div className="flex items-center gap-2">
            <ThemeSwitcher />
            <Button asChild variant="outline" size="sm" className="rounded-full bg-card text-xs">
              <Link href="/">Browse Projects</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <Card className="w-full max-w-md space-y-6 rounded-2xl border border-border bg-card p-6 shadow-card md:p-8">
          <div className="space-y-1.5 text-center">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-tint px-3 py-0.5 text-[11px] font-bold text-emerald-tint-foreground">
              <ShieldCheck className="h-3.5 w-3.5" />
              Passwordless Email OTP
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              {step === 'email' ? 'Sign In to Your Account' : 'Verify Your Email'}
            </h1>
            <p className="text-sm text-muted-foreground">
              {step === 'email'
                ? 'Track your property enquiries, site visits, and profile.'
                : `Enter the 6-digit login code sent to ${email}.`}
            </p>
          </div>

          {step === 'email' ? (
            <form onSubmit={(e) => void handleSendOtp(e)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="cus-login-email">Registered Email *</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="cus-login-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="rahul@example.com"
                    required
                    className="pl-9"
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  We&apos;ll send you a 6-digit one-time login code.
                </p>
              </div>

              {error ? <p className="text-xs font-medium text-destructive">{error}</p> : null}

              <Button type="submit" size="lg" className="w-full" disabled={submitting}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Send Login Code
              </Button>
            </form>
          ) : (
            <form onSubmit={(e) => void handleVerifyOtp(e)} className="space-y-5">
              {infoMessage ? (
                <p className="rounded-lg bg-portal-surface-low px-3 py-2 text-center text-xs text-muted-foreground">
                  {infoMessage}
                </p>
              ) : null}

              <OtpDigitInput
                value={otpCode}
                onChange={(val) => {
                  setOtpCode(val);
                  if (error) setError(null);
                }}
                disabled={submitting}
                hasError={Boolean(error)}
              />

              {error ? (
                <p className="text-center text-xs font-medium text-destructive">{error}</p>
              ) : null}

              <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
                <span>Didn&apos;t receive a code?</span>
                {cooldown > 0 ? (
                  <span className="font-semibold tabular-nums text-foreground">
                    Resend in {cooldown}s
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={resending}
                    onClick={() => void handleResend()}
                    className="font-bold text-gold-bronze hover:underline"
                  >
                    {resending ? 'Sending...' : 'Resend OTP'}
                  </button>
                )}
              </div>

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setStep('email');
                    setError(null);
                  }}
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </Button>
                <Button
                  type="submit"
                  className="flex-1"
                  disabled={submitting || otpCode.length < 6}
                >
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Verify &amp; Login
                </Button>
              </div>
            </form>
          )}

          <div className="border-t border-border pt-4 text-center text-xs text-muted-foreground">
            New here? Submit an enquiry from any property page, or{' '}
            <Link href="/" className="inline-flex items-center gap-0.5 font-semibold text-gold-bronze hover:underline">
              browse projects <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </Card>
      </main>
    </div>
  );
}
