'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Building2,
  Compass,
  Handshake,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  customerLoginResendOtp,
  customerLoginSendOtp,
  customerLoginVerifyOtp,
} from '@/features/customer-account/api/customer-account.api';
import { OtpDigitInput } from '@/features/customer-enquiry/components/otp-digit-input';
import { RedirectIfAuthenticated } from '@/features/auth/components/redirect-if-authenticated';

export default function CustomerLoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [email, setEmail] = React.useState('');
  const [otpCode, setOtpCode] = React.useState('');
  const [customerOtpToken, setCustomerOtpToken] = React.useState('');
  const [customerOtpSent, setCustomerOtpSent] = React.useState(false);
  const [customerCooldown, setCustomerCooldown] = React.useState(0);
  const [otpNotice, setOtpNotice] = React.useState<string | null>(null);
  const [otpError, setOtpError] = React.useState<string | null>(null);
  const [otpSending, setOtpSending] = React.useState(false);
  const [otpVerifying, setOtpVerifying] = React.useState(false);
  const [isRedirecting, setIsRedirecting] = React.useState(false);
  const [parallaxOffset, setParallaxOffset] = React.useState({ x: 0, y: 0 });

  React.useEffect(() => {
    if (customerCooldown <= 0) return;
    const t = window.setInterval(() => setCustomerCooldown((p) => Math.max(0, p - 1)), 1000);
    return () => window.clearInterval(t);
  }, [customerCooldown]);

  function handleEditorialMouseMove(e: React.MouseEvent<HTMLElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width - 0.5) * -10;
    const y = ((e.clientY - rect.top) / rect.height - 0.5) * -10;
    setParallaxOffset({ x, y });
  }

  function handleEditorialMouseLeave() {
    setParallaxOffset({ x: 0, y: 0 });
  }

  async function handleOtpRequest() {
    if (otpSending) return;
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setOtpError('Please enter a valid email address first.');
      return;
    }
    setOtpSending(true);
    setOtpError(null);
    setOtpNotice(null);
    try {
      const res =
        customerOtpSent && customerOtpToken
          ? await customerLoginResendOtp(customerOtpToken)
          : await customerLoginSendOtp(normalizedEmail);
      if ('otp_token' in res && typeof res.otp_token === 'string' && res.otp_token) {
        setCustomerOtpToken(res.otp_token);
      }
      setCustomerOtpSent(true);
      setOtpCode('');
      setCustomerCooldown(60);
      setOtpNotice(res.message);
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : 'Failed to send verification code.');
    } finally {
      setOtpSending(false);
    }
  }

  async function handleOtpSignIn(e: React.FormEvent) {
    e.preventDefault();
    if (otpVerifying || isRedirecting) return;
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setOtpError('Please enter a valid email address.');
      return;
    }
    if (!customerOtpSent) {
      await handleOtpRequest();
      return;
    }
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setOtpError('Please enter the 6-digit verification code.');
      return;
    }
    setOtpVerifying(true);
    setOtpError(null);
    try {
      await customerLoginVerifyOtp(customerOtpToken, otpCode.trim());
      queryClient.removeQueries({ queryKey: ['customer-account'] });
      setIsRedirecting(true);
      router.replace('/account');
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : 'Invalid or expired verification code.');
    } finally {
      setOtpVerifying(false);
    }
  }

  return (
    <Card className="grid w-full max-w-5xl overflow-hidden rounded-lg border border-border bg-card shadow-card md:grid-cols-2">
      <RedirectIfAuthenticated />
      {/* Left Column: Architectural Image Showcase */}
      <section
        aria-label="Edno Realty Pan-India Architectural Showcase"
        onMouseMove={handleEditorialMouseMove}
        onMouseLeave={handleEditorialMouseLeave}
        className="group relative hidden min-h-[540px] flex-col justify-between overflow-hidden border-r border-border bg-[#090D16] p-8 text-[#F8FAFC] md:flex"
      >
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <img
            src="/images/auth-showcase.jpg"
            alt="EDNO Realty architectural residence"
            className="h-full w-full scale-105 object-cover transition-transform duration-500 ease-out"
            style={{
              transform: `scale(1.07) translate3d(${parallaxOffset.x.toFixed(1)}px, ${parallaxOffset.y.toFixed(1)}px, 0)`,
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#090D16] via-[#090D16]/75 to-[#090D16]/55" />
        </div>

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            aria-label="Edno Realty Home"
            className="group/logo inline-flex items-center gap-2 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <svg
              className="h-6 w-6 shrink-0 text-[#F8FAFC] transition-transform duration-150 ease-out group-hover/logo:scale-105"
              viewBox="0 0 320 320"
              fill="none"
              aria-hidden="true"
            >
              <path
                fill="currentColor"
                d="M12 0H308L224 84H96Z M12 320H308L224 236H96Z M0 12V308L84 224V96Z M320 12V308L236 224V96Z"
              />
              <rect x="108" y="108" width="104" height="104" fill="#3B82F6" />
            </svg>
            <span className="text-base font-black uppercase leading-none tracking-widest text-[#F8FAFC]">
              EDNO
            </span>
            <span className="h-3.5 w-px bg-[#F8FAFC]/40" aria-hidden="true" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#F8FAFC]">
              Realty
            </span>
          </Link>

          <span className="inline-flex items-center rounded-full bg-emerald-badge px-3 py-1 text-[11px] font-semibold text-emerald-badge-foreground">
            Dual-Verified Pan-India
          </span>
        </div>

        <div className="relative z-10 mt-8 flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-[#93C5FD]">
              Buyer Account Portal
            </p>
            <h2 className="text-3xl font-bold leading-tight tracking-tight text-[#F8FAFC]">
              Architecture you can verify. Transactions you can trust.
            </h2>
            <p className="text-sm leading-relaxed text-[#CBD5E1]">
              Sign in with a one-time email code to access your enquiries, scheduled site visits,
              and verified project details.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 border-t border-white/15 pt-5 sm:grid-cols-2">
            <div className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#3B82F6]" aria-hidden="true" />
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-semibold text-[#F8FAFC]">
                  RERA &amp; Builder Dual-Check
                </span>
                <span className="text-xs leading-relaxed text-[#94A3B8]">
                  Verified against RERA filings and builder allotment ledgers.
                </span>
              </div>
            </div>

            <div className="flex items-start gap-2">
              <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-[#3B82F6]" aria-hidden="true" />
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-semibold text-[#F8FAFC]">
                  Offline Office Finalization
                </span>
                <span className="text-xs leading-relaxed text-[#94A3B8]">
                  Zero online booking payments—all allotments close at the builder&apos;s office.
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Right Column: Customer OTP Sign-In Form */}
      <section aria-label="Customer Sign In" className="flex flex-col justify-between p-6 sm:p-8">
        <div className="space-y-6">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-brand">
                Customer Account
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-xs font-medium text-emerald-badge-foreground">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>TLS 1.3</span>
              </span>
            </div>
            <h1 className="text-2xl font-bold leading-8 tracking-[-0.4px] text-foreground">
              Sign in to your account
            </h1>
            <p className="text-sm text-muted-foreground">
              Access your saved enquiries, scheduled site visits, and verified cost sheets.
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-md border border-emerald-badge-foreground/20 bg-emerald-badge px-3.5 py-2.5 text-xs font-semibold text-emerald-badge-foreground">
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Passwordless Email OTP login — no password required</span>
          </div>

          <form onSubmit={handleOtpSignIn} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="customer-email" className="text-sm font-medium text-foreground">
                Email Address
              </Label>
              <Input
                id="customer-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setOtpError(null);
                }}
                placeholder="you@example.com"
                className="h-10"
              />
            </div>

            {customerOtpSent ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-sm font-medium text-foreground">6-Digit Login Code</Label>
                  {customerCooldown > 0 ? (
                    <span className="text-xs font-semibold tabular-nums text-muted-foreground">
                      Resend in {customerCooldown}s
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={otpSending}
                      onClick={() => void handleOtpRequest()}
                      className="text-xs font-semibold text-brand hover:underline disabled:opacity-50"
                    >
                      {otpSending ? 'Sending...' : 'Resend OTP'}
                    </button>
                  )}
                </div>
                <OtpDigitInput
                  value={otpCode}
                  onChange={(val) => {
                    setOtpCode(val);
                    setOtpError(null);
                  }}
                  disabled={otpVerifying || isRedirecting}
                  hasError={Boolean(otpError)}
                />
                <p className="text-xs text-muted-foreground">
                  {otpNotice ?? 'We sent a 6-digit login code to your email.'}
                </p>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                We will send a 6-digit verification code to your email address.
              </p>
            )}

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
                  <span>{customerOtpSent ? 'Verify & Sign In' : 'Send Login Code'}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </Button>
          </form>
        </div>

        <nav
          aria-label="Alternative Portal Entry Points"
          className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-border pt-4"
        >
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
          >
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Browse Projects</span>
          </Link>
          <span className="text-border" aria-hidden="true">
            •
          </span>
          <Link
            href="/builders"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand transition-colors hover:underline"
          >
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Builder Portal</span>
          </Link>
          <span className="text-border" aria-hidden="true">
            •
          </span>
          <Link
            href="/partners"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand transition-colors hover:underline"
          >
            <Handshake className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Partner Portal</span>
          </Link>
        </nav>
      </section>
    </Card>
  );
}
