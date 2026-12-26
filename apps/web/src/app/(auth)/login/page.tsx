'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Building2,
  Compass,
  Eye,
  EyeOff,
  Handshake,
  KeyRound,
  Loader2,
  Lock,
  MessageSquare,
  ShieldCheck,
  User,
  UserCog,
} from 'lucide-react';
import { loginSchema, type LoginInput } from '@real-estate/validation';
import type { ApiSuccessResponse, AuthUser } from '@real-estate/shared';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FormFieldWrapper } from '@/components/forms/form-field';
import { BuilderOnboardingDrawer } from '@/features/discovery/components/builder-onboarding-drawer';
import { getRoleDashboardPath } from '@/config/navigation';
import { apiClient } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { useAppForm, useFormSubmit } from '@/hooks/use-app-form';
import { useAuthStore } from '@/stores/auth-store';
import {
  customerLoginResendOtp,
  customerLoginSendOtp,
  customerLoginVerifyOtp,
} from '@/features/customer-account/api/customer-account.api';
import { OtpDigitInput } from '@/features/customer-enquiry/components/otp-digit-input';

type PortalRole = 'customer' | 'partner' | 'builder' | 'staff';
type AuthMethod = 'password' | 'otp';

const ROLE_META: Record<
  PortalRole,
  {
    label: string;
    ctaLabel: string;
    helper: string;
    icon: typeof User;
  }
> = {
  customer: {
    label: 'Customer',
    ctaLabel: 'Sign In as Customer',
    helper: 'Access your saved estates, scheduled site visits, and verified cost sheets.',
    icon: User,
  },
  partner: {
    label: 'Partner',
    ctaLabel: 'Sign In as Partner',
    helper: 'Manage registered buyer leads with 90-day attribution lock and commission slabs.',
    icon: Handshake,
  },
  builder: {
    label: 'Builder',
    ctaLabel: 'Sign In to Builder Portal',
    helper: 'Confirm site visits, update live inventory, and verify offline office bookings.',
    icon: Building2,
  },
  staff: {
    label: 'Staff / Admin',
    ctaLabel: 'Sign In to Workspace',
    helper: 'Sign in as Call Center, Sales, City Admin, or Super Admin to open your assigned workspace.',
    icon: UserCog,
  },
};

const ROLE_IDS: PortalRole[] = ['customer', 'partner', 'builder', 'staff'];

export default function LoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const setSession = useAuthStore((s) => s.setSession);

  const [selectedRole, setSelectedRole] = React.useState<PortalRole>('customer');
  const [authMethod, setAuthMethod] = React.useState<AuthMethod>('otp');
  const [showPassword, setShowPassword] = React.useState(false);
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
  const [builderOnboardingOpen, setBuilderOnboardingOpen] = React.useState(false);

  React.useEffect(() => {
    if (customerCooldown <= 0) return;
    const t = window.setInterval(() => setCustomerCooldown((p) => Math.max(0, p - 1)), 1000);
    return () => window.clearInterval(t);
  }, [customerCooldown]);

  const activeRoleMeta = ROLE_META[selectedRole];

  const form = useAppForm<LoginInput>({
    schema: loginSchema,
    defaultValues: { email: '', password: '' },
  });

  const { onSubmit, isSubmitting, serverError } = useFormSubmit(form, async (values) => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ user: AuthUser; accessToken: string; expiresIn: string }>
    >('/auth/login', values, { skipAuth: true });

    setIsRedirecting(true);
    setSession(res.data.user, res.data.accessToken);
    router.push(getRoleDashboardPath(res.data.user.role));
  });

  const isSigningIn = isSubmitting || isRedirecting;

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
    const email = form.getValues('email').trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setOtpError('Please enter a valid email address first.');
      return;
    }
    setOtpSending(true);
    setOtpError(null);
    setOtpNotice(null);
    try {
      if (selectedRole === 'customer') {
        const res =
          customerOtpSent && customerOtpToken
            ? await customerLoginResendOtp(customerOtpToken)
            : await customerLoginSendOtp(email.toLowerCase());
        if ('otp_token' in res && typeof res.otp_token === 'string' && res.otp_token) {
          setCustomerOtpToken(res.otp_token);
        }
        setCustomerOtpSent(true);
        setOtpCode('');
        setCustomerCooldown(60);
        setOtpNotice(res.message);
      } else {
        await apiClient.post<ApiSuccessResponse<{ sent: boolean }>>(
          '/auth/login-otp/request',
          { email },
          { skipAuth: true },
        );
        setOtpNotice(`If an active account exists, a 6-digit code was sent to ${email}.`);
      }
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
    if (selectedRole === 'customer' && !customerOtpSent) {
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
      if (selectedRole === 'customer') {
        await customerLoginVerifyOtp(customerOtpToken, otpCode.trim());
        queryClient.removeQueries({ queryKey: ['customer-account'] });
        setIsRedirecting(true);
        router.replace('/account');
      } else {
        const res = await apiClient.post<
          ApiSuccessResponse<{ user: AuthUser; accessToken: string; expiresIn: string }>
        >(
          '/auth/login-otp/verify',
          { email, code: otpCode.trim() },
          { skipAuth: true },
        );
        setIsRedirecting(true);
        setSession(res.data.user, res.data.accessToken);
        router.push(getRoleDashboardPath(res.data.user.role));
      }
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : 'Invalid or expired verification code.');
    } finally {
      setOtpVerifying(false);
    }
  }

  return (
    <Card className="grid w-full max-w-5xl overflow-hidden rounded-3xl border border-border bg-card shadow-card md:grid-cols-2">
      {/* Left Column: Architectural Image Showcase */}
      <section
        aria-label="Edno Realty Pan-India Architectural Showcase"
        onMouseMove={handleEditorialMouseMove}
        onMouseLeave={handleEditorialMouseLeave}
        className="group relative hidden min-h-[600px] flex-col justify-between overflow-hidden border-r border-border bg-[#111315] p-8 text-[#F8F7F4] md:flex"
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
          <div className="absolute inset-0 bg-gradient-to-t from-[#111315] via-[#111315]/75 to-[#111315]/55" />
        </div>

        {/* Top Brand Lockup & Verification Pill */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            aria-label="Edno Realty Home"
            className="group/logo inline-flex items-center gap-2 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B8925A]"
          >
            <svg
              className="h-6 w-6 shrink-0 text-[#F8F7F4] transition-transform duration-150 ease-out group-hover/logo:scale-105"
              viewBox="0 0 320 320"
              fill="none"
              aria-hidden="true"
            >
              <path
                fill="currentColor"
                d="M12 0H308L224 84H96Z M12 320H308L224 236H96Z M0 12V308L84 224V96Z M320 12V308L236 224V96Z"
              />
              <rect x="108" y="108" width="104" height="104" fill="#B8925A" />
            </svg>
            <span className="text-base font-black uppercase leading-none tracking-widest text-[#F8F7F4]">
              EDNO
            </span>
            <span className="h-3.5 w-px bg-[#F8F7F4]/40" aria-hidden="true" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#F8F7F4]">
              Realty
            </span>
          </Link>

          <span className="inline-flex items-center rounded-full bg-[#E6F4EE] px-3 py-1 text-[11px] font-bold text-[#003827]">
            Dual-Verified Pan-India
          </span>
        </div>

        {/* Editorial Copy & Dual-Verification Trust Notes */}
        <div className="relative z-10 mt-8 flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#FFEEDB]">
              Pan-India Heritage &amp; Modern Estates
            </p>
            <h2 className="font-serif text-3xl font-semibold leading-tight tracking-tight text-[#F8F7F4]">
              Architecture you can verify. Transactions you can trust.
            </h2>
            <p className="text-sm leading-relaxed text-[#F8F7F4]/80">
              Unified access for homebuyers, channel partners, RERA-registered builders, and
              internal advisory teams across India.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 border-t border-[#F8F7F4]/20 pt-5 sm:grid-cols-2">
            <div className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#B8925A]" aria-hidden="true" />
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-bold text-[#F8F7F4]">
                  RERA &amp; Builder Dual-Check
                </span>
                <span className="text-xs leading-relaxed text-[#F8F7F4]/75">
                  Verified against RAJ-RERA filings and builder allotment ledgers.
                </span>
              </div>
            </div>

            <div className="flex items-start gap-2">
              <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-[#B8925A]" aria-hidden="true" />
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-bold text-[#F8F7F4]">
                  Offline Office Finalization
                </span>
                <span className="text-xs leading-relaxed text-[#F8F7F4]/75">
                  Zero online booking payments—all allotments close at the builder&apos;s office.
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Right Column: Sign-In Form */}
      <section aria-label="Account Sign In" className="flex flex-col justify-between p-6 sm:p-8">
        <div className="space-y-5">
          {/* Card Header */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#785926] dark:text-[#B8925A]">
                Edno Realty Portal
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-xs font-medium tabular-nums text-[#1A6B4F] dark:text-emerald-400">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>TLS 1.3</span>
              </span>
            </div>
            <h1 className="font-serif text-[28px] font-semibold leading-[34px] tracking-tight text-foreground">
              Sign in to your account
            </h1>
            <p className="text-sm text-muted-foreground">{activeRoleMeta.helper}</p>
          </div>

          {/* Account Role Switcher */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Account Role
              </span>
              <span className="font-mono text-xs text-[#785926] dark:text-[#B8925A]">
                Select workspace
              </span>
            </div>

            <div
              role="radiogroup"
              aria-label="Select Account Role"
              className="grid grid-cols-2 gap-2.5"
            >
              {ROLE_IDS.map((roleId) => {
                const role = ROLE_META[roleId];
                const Icon = role.icon;
                const isSelected = selectedRole === roleId;
                return (
                  <button
                    key={roleId}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => {
                      setSelectedRole(roleId);
                      setOtpError(null);
                      setOtpNotice(null);
                      setOtpCode('');
                      setCustomerOtpSent(false);
                      setCustomerOtpToken('');
                      setAuthMethod(roleId === 'customer' ? 'otp' : authMethod);
                    }}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-xl border p-2.5 text-left transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B8925A]',
                      isSelected
                        ? 'border-[#B8925A] bg-primary text-primary-foreground shadow-sm'
                        : 'border-border bg-secondary/70 text-muted-foreground hover:border-[#B8925A]/70 hover:bg-background hover:text-foreground',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={cn(
                          'flex h-8 w-8 shrink-0 items-center justify-center rounded-md transition-colors duration-150',
                          isSelected
                            ? 'bg-primary-foreground/10 text-[#B8925A]'
                            : 'border border-border bg-card text-muted-foreground',
                        )}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="truncate text-xs font-bold">{role.label}</span>
                    </span>
                    <span
                      className={cn(
                        'flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors duration-150',
                        isSelected
                          ? 'border-[#B8925A] bg-[#B8925A]/20'
                          : 'border-input bg-card',
                      )}
                    >
                      <span
                        className={cn(
                          'h-2 w-2 rounded-full',
                          isSelected ? 'bg-[#B8925A]' : 'bg-transparent',
                        )}
                      />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Auth Method Segmented Switch (Customer is Email OTP only per CP-04) */}
          {selectedRole !== 'customer' ? (
            <div
              role="tablist"
              aria-label="Authentication Method"
              className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-secondary/70 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={authMethod === 'password'}
                onClick={() => {
                  setAuthMethod('password');
                  setOtpNotice(null);
                }}
                className={cn(
                  'inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B8925A]',
                  authMethod === 'password'
                    ? 'border border-border/80 bg-card text-foreground shadow-sm'
                    : 'border border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                <KeyRound
                  className={cn(
                    'h-4 w-4',
                    authMethod === 'password' ? 'text-[#785926] dark:text-[#B8925A]' : '',
                  )}
                  aria-hidden="true"
                />
                <span>Password</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authMethod === 'otp'}
                onClick={() => setAuthMethod('otp')}
                className={cn(
                  'inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B8925A]',
                  authMethod === 'otp'
                    ? 'border border-border/80 bg-card text-foreground shadow-sm'
                    : 'border border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                <MessageSquare
                  className={cn(
                    'h-4 w-4',
                    authMethod === 'otp' ? 'text-[#785926] dark:text-[#B8925A]' : '',
                  )}
                  aria-hidden="true"
                />
                <span>OTP Verification</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-verified/30 bg-emerald-tint px-3.5 py-2 text-xs font-semibold text-emerald-tint-foreground">
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Passwordless Email OTP login for Customer Accounts</span>
            </div>
          )}

          {authMethod === 'password' ? (
            <form onSubmit={onSubmit} className="space-y-4">
              <FormFieldWrapper
                label="Email or Mobile Number"
                htmlFor="email"
                error={form.formState.errors.email?.message}
              >
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="name@company.com"
                  className="h-10 rounded-lg bg-card px-3.5"
                  {...form.register('email')}
                />
              </FormFieldWrapper>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="password" className="text-sm font-medium text-foreground">
                    Password
                  </Label>
                  <Link
                    href="/forgot-password"
                    className="text-xs font-bold text-[#785926] underline-offset-4 hover:text-foreground hover:underline dark:text-[#B8925A]"
                  >
                    Forgot Password?
                  </Link>
                </div>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    className="h-10 rounded-lg bg-card pl-3.5 pr-10"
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
                className="mt-1 h-11 w-full"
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
                    <span>{activeRoleMeta.ctaLabel}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </>
                )}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleOtpSignIn} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="otp-email" className="text-xs font-bold">
                  Email Address
                </Label>
                <Input
                  id="otp-email"
                  type="email"
                  autoComplete="email"
                  placeholder="name@company.com"
                  className="h-10 rounded-lg bg-card px-3.5"
                  {...form.register('email')}
                />
              </div>

              {selectedRole === 'customer' && customerOtpSent ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Label className="text-xs font-bold">6-Digit Login Code</Label>
                    {customerCooldown > 0 ? (
                      <span className="text-xs font-semibold tabular-nums text-muted-foreground">
                        Resend in {customerCooldown}s
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={otpSending}
                        onClick={() => void handleOtpRequest()}
                        className="text-xs font-bold text-[#785926] transition-colors hover:text-foreground disabled:opacity-50 dark:text-[#B8925A]"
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
              ) : selectedRole === 'customer' ? (
                <p className="text-xs text-muted-foreground">
                  We will send a 6-digit login code to your registered email address.
                </p>
              ) : (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="otp-code-input" className="text-xs font-bold">
                      6-Digit One-Time Passcode
                    </Label>
                    <button
                      type="button"
                      disabled={otpSending}
                      onClick={() => void handleOtpRequest()}
                      className="text-xs font-bold text-[#785926] transition-colors hover:text-foreground disabled:opacity-50 dark:text-[#B8925A]"
                    >
                      {otpSending ? 'Sending...' : otpNotice ? 'Resend OTP' : 'Send OTP'}
                    </button>
                  </div>
                  <Input
                    id="otp-code-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => {
                      setOtpCode(e.target.value.replace(/\D/g, ''));
                      setOtpError(null);
                    }}
                    placeholder="• • • • • •"
                    className="h-10 rounded-lg bg-card px-3.5 font-mono tracking-widest tabular-nums"
                  />
                  <p className="text-xs text-muted-foreground">
                    {otpNotice ?? 'We will dispatch a verification code to your registered email.'}
                  </p>
                </div>
              )}

              {otpError ? (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {otpError}
                </p>
              ) : null}

              <Button
                type="submit"
                size="lg"
                className="mt-1 h-11 w-full"
                disabled={otpSending || otpVerifying || isRedirecting}
                aria-busy={otpSending || otpVerifying || isRedirecting}
              >
                {otpSending || otpVerifying || isRedirecting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>
                      {otpSending ? 'Sending code...' : 'Signing in...'}
                    </span>
                  </>
                ) : (
                  <>
                    <span>
                      {selectedRole === 'customer' && !customerOtpSent
                        ? 'Send Login Code'
                        : activeRoleMeta.ctaLabel}
                    </span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </>
                )}
              </Button>
            </form>
          )}
        </div>

        {/* Discrete Portal Entry Links */}
        <nav
          aria-label="Alternative Portal Entry Points"
          className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-border pt-4"
        >
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-muted-foreground transition-colors duration-150 hover:text-foreground"
          >
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Customer Guest Browsing</span>
          </Link>
          <span className="text-border" aria-hidden="true">
            •
          </span>
          <Link
            href="/partner-register"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#785926] transition-colors duration-150 hover:text-foreground dark:text-[#B8925A]"
          >
            <Handshake className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Partner Self-Registration</span>
          </Link>
          <span className="text-border" aria-hidden="true">
            •
          </span>
          <button
            type="button"
            onClick={() => setBuilderOnboardingOpen(true)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#785926] transition-colors duration-150 hover:text-foreground dark:text-[#B8925A]"
          >
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Builder Onboarding</span>
          </button>
          <span className="text-border" aria-hidden="true">
            •
          </span>
          <Link
            href="/partner-status"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#785926] transition-colors duration-150 hover:text-foreground dark:text-[#B8925A]"
          >
            <Handshake className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Check Partner Status</span>
          </Link>
        </nav>
      </section>

      <BuilderOnboardingDrawer
        open={builderOnboardingOpen}
        onOpenChange={setBuilderOnboardingOpen}
      />
    </Card>
  );
}
