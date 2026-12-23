'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import type { ApiSuccessResponse } from '@real-estate/shared';
import { AuthLayout } from '@/components/layouts/dashboard-layout';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiClient, ApiClientError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { validatePasswordPolicy } from '../data/mock-city-admins-data';

type InviteStep = 'landing' | 'password' | 'complete';
type InviteAccountType = 'user' | 'builder' | 'partner';

interface VerifyInviteResponse {
  valid: boolean;
  account_type: InviteAccountType;
  role: string;
  name: string;
  email: string;
  twofa_required: boolean;
  expires_at: string | null;
}

interface PublicInviteFlowProps {
  token: string;
  role?: 'city_admin' | 'accountant' | 'marketing';
  accountType?: InviteAccountType;
}

export function PublicInviteFlow({
  token,
  role,
  accountType = 'user',
}: PublicInviteFlowProps) {
  const staticInvalid =
    !token || token === 'expired' || token === 'invalid' || token.endsWith('-used');

  const [verifying, setVerifying] = React.useState(!staticInvalid);
  const [verifyError, setVerifyError] = React.useState<string | null>(
    staticInvalid
      ? 'This invite link has expired or has already been used. Contact your Super Admin to resend the invite.'
      : null,
  );
  const [inviteInfo, setInviteInfo] = React.useState<VerifyInviteResponse | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [parallaxOffset, setParallaxOffset] = React.useState({ x: 0, y: 0 });

  React.useEffect(() => {
    if (staticInvalid) return;
    let cancelled = false;
    setVerifying(true);
    setVerifyError(null);
    apiClient
      .get<ApiSuccessResponse<VerifyInviteResponse>>(
        `/invites/verify?token=${encodeURIComponent(token)}&type=${encodeURIComponent(accountType)}`,
        { skipAuth: true },
      )
      .then((res) => {
        if (!cancelled) {
          setInviteInfo(res.data);
          setVerifying(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const msg =
            err instanceof ApiClientError
              ? err.message
              : 'This invite link is invalid or has expired.';
          setVerifyError(msg);
          setVerifying(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token, accountType, staticInvalid]);

  const fallbackRole =
    role ??
    (token.includes('marketing')
      ? 'marketing'
      : token.includes('accountant')
        ? 'accountant'
        : 'city_admin');
  const resolvedRole = inviteInfo?.role ?? fallbackRole;
  const roleLabel =
    resolvedRole === 'builder'
      ? 'Builder'
      : resolvedRole === 'partner'
        ? 'Partner'
        : resolvedRole === 'marketing'
          ? 'Marketing'
          : resolvedRole === 'accountant'
            ? 'Accountant'
            : 'City Admin';

  const [step, setStep] = React.useState<InviteStep>('landing');
  const [password, setPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = React.useState(false);
  const [passwordError, setPasswordError] = React.useState<string | null>(null);

  const policy = validatePasswordPolicy(password);

  function handleEditorialMouseMove(e: React.MouseEvent<HTMLElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width - 0.5) * -10;
    const y = ((e.clientY - rect.top) / rect.height - 0.5) * -10;
    setParallaxOffset({ x, y });
  }

  function handleEditorialMouseLeave() {
    setParallaxOffset({ x: 0, y: 0 });
  }

  const finalizeAccountSetup = async () => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      await apiClient.post<ApiSuccessResponse<{ status: string }>>(
        '/invites/complete',
        {
          token,
          account_type: accountType,
          password,
          twofa_enabled: false,
        },
        { skipAuth: true },
      );
      setStep('complete');
    } catch (err) {
      setSubmitError(
        err instanceof ApiClientError
          ? err.message
          : 'Failed to activate account. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!policy.valid) {
      setPasswordError('Please satisfy all password requirements.');
      return;
    }
    if (password !== confirmPassword) {
      setPasswordError('Passwords do not match.');
      return;
    }
    setPasswordError(null);
    void finalizeAccountSetup();
  };

  const PolicyItem = ({ ok, label }: { ok: boolean; label: string }) => (
    <li
      className={cn(
        'flex items-center gap-2 text-xs',
        ok ? 'font-medium text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground',
      )}
    >
      <Check className={cn('h-3.5 w-3.5', ok ? 'opacity-100' : 'opacity-35')} />
      <span>{label}</span>
    </li>
  );

  return (
    <AuthLayout>
      <Card className="grid w-full max-w-5xl overflow-hidden rounded-3xl border border-border bg-card shadow-card md:grid-cols-2">
        {/* Left Column: Architectural Image Showcase (matches Login UI) */}
        <section
          aria-label="Edno Realty Pan-India Architectural Showcase"
          onMouseMove={handleEditorialMouseMove}
          onMouseLeave={handleEditorialMouseLeave}
          className="group relative hidden min-h-[560px] flex-col justify-between overflow-hidden border-r border-border bg-[#111315] p-8 text-[#F8F7F4] md:flex"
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

          <div className="relative z-10 mt-8 flex flex-col gap-6">
            <div className="flex flex-col gap-3">
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#FFEEDB]">
                Partner &amp; Team Onboarding
              </p>
              <h2 className="font-serif text-3xl font-semibold leading-tight tracking-tight text-[#F8F7F4]">
                Architecture you can verify. Transactions you can trust.
              </h2>
              <p className="text-sm leading-relaxed text-[#F8F7F4]/80">
                Complete your invited {roleLabel} account setup to access your workspace securely.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-[#F8F7F4]/20 pt-5 sm:grid-cols-2">
              <div className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#B8925A]" aria-hidden="true" />
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-bold text-[#F8F7F4]">Encrypted Credentials</span>
                  <span className="text-xs leading-relaxed text-[#F8F7F4]/75">
                    Protected with Argon2 password hashing and TLS 1.3 transport.
                  </span>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-[#B8925A]" aria-hidden="true" />
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-bold text-[#F8F7F4]">Role-Scoped Access</span>
                  <span className="text-xs leading-relaxed text-[#F8F7F4]/75">
                    Permissions and city boundaries enforced automatically.
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Right Column: Invite Onboarding Flow */}
        <section aria-label="Account Invitation Setup" className="flex flex-col justify-between p-6 sm:p-8">
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#785926] dark:text-[#B8925A]">
                Edno Realty Portal
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-xs font-medium tabular-nums text-[#1A6B4F] dark:text-emerald-400">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>TLS 1.3</span>
              </span>
            </div>

            {verifying ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <Loader2 className="mb-3 h-8 w-8 animate-spin text-primary" />
                <p className="text-sm text-muted-foreground">Verifying your invite link…</p>
              </div>
            ) : verifyError ? (
              <div className="space-y-4 py-8 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="h-6 w-6" />
                </div>
                <div className="space-y-1">
                  <h1 className="font-serif text-2xl font-semibold tracking-tight text-foreground">
                    Invite Link Expired
                  </h1>
                  <p className="text-sm text-muted-foreground">{verifyError}</p>
                </div>
                <Button asChild variant="outline" size="lg" className="h-11 w-full">
                  <Link href="/login">Go to Login</Link>
                </Button>
              </div>
            ) : (
              <>
                {step === 'landing' ? (
                  <div className="space-y-5">
                    <div className="space-y-1.5">
                      <h1 className="font-serif text-[28px] font-semibold leading-[34px] tracking-tight text-foreground">
                        Welcome, {inviteInfo?.name ?? roleLabel}
                      </h1>
                      <p className="text-sm text-muted-foreground">
                        Your {roleLabel} account ({inviteInfo?.email}) is ready. Set your password to activate it.
                      </p>
                    </div>

                    <ol className="space-y-2.5 rounded-xl border border-border bg-muted/30 p-4 text-sm">
                      <li className="flex items-center gap-2.5">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                          1
                        </span>
                        <span>Set your account password</span>
                      </li>
                      <li className="flex items-center gap-2.5">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                          2
                        </span>
                        <span>Activate account &amp; sign in</span>
                      </li>
                    </ol>

                    <Button
                      type="button"
                      size="lg"
                      className="h-11 w-full"
                      onClick={() => setStep('password')}
                    >
                      <span>Continue</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                ) : null}

                {step === 'password' ? (
                  <div className="space-y-5">
                    <div className="space-y-1.5">
                      <h1 className="font-serif text-[28px] font-semibold leading-[34px] tracking-tight text-foreground">
                        Set Password
                      </h1>
                      <p className="text-sm text-muted-foreground">
                        Choose a strong password for <span className="font-medium text-foreground">{inviteInfo?.email ?? 'your account'}</span>.
                      </p>
                    </div>

                    <form onSubmit={handlePasswordSubmit} className="space-y-4">
                      <div className="space-y-1.5">
                        <Label htmlFor="invite-password" className="text-sm font-medium text-foreground">
                          New Password
                        </Label>
                        <div className="relative">
                          <Input
                            id="invite-password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            placeholder="Enter new password"
                            className="h-10 rounded-lg bg-card pl-3.5 pr-10"
                            value={password}
                            onChange={(e) => {
                              setPassword(e.target.value);
                              setPasswordError(null);
                            }}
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
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="invite-confirm" className="text-sm font-medium text-foreground">
                          Confirm Password
                        </Label>
                        <div className="relative">
                          <Input
                            id="invite-confirm"
                            type={showConfirmPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            placeholder="Confirm new password"
                            className="h-10 rounded-lg bg-card pl-3.5 pr-10"
                            value={confirmPassword}
                            onChange={(e) => {
                              setConfirmPassword(e.target.value);
                              setPasswordError(null);
                            }}
                          />
                          <button
                            type="button"
                            aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                            onClick={() => setShowConfirmPassword((prev) => !prev)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                          >
                            {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>

                      <ul className="space-y-1 rounded-xl border border-border bg-muted/30 p-3">
                        <PolicyItem ok={policy.minLength} label="At least 6 characters" />
                        <PolicyItem
                          ok={policy.hasUpper || policy.hasLower}
                          label="At least 1 letter"
                        />
                        <PolicyItem ok={policy.hasDigit} label="At least 1 number" />
                        <PolicyItem ok={policy.hasSpecial} label="At least 1 special character" />
                      </ul>

                      {passwordError ? (
                        <p role="alert" className="text-xs font-medium text-destructive">
                          {passwordError}
                        </p>
                      ) : null}

                      {submitError ? (
                        <p role="alert" className="text-xs font-medium text-destructive">
                          {submitError}
                        </p>
                      ) : null}

                      <Button
                        type="submit"
                        size="lg"
                        className="h-11 w-full"
                        disabled={submitting}
                        aria-busy={submitting}
                      >
                        {submitting ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            <span>Activating Account…</span>
                          </>
                        ) : (
                          <>
                            <span>Set Password &amp; Activate</span>
                            <ArrowRight className="h-4 w-4" aria-hidden="true" />
                          </>
                        )}
                      </Button>
                    </form>
                  </div>
                ) : null}

                {step === 'complete' ? (
                  <div className="space-y-5 py-6 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-6 w-6" />
                    </div>
                    <div className="space-y-1.5">
                      <h1 className="font-serif text-[28px] font-semibold leading-[34px] tracking-tight text-foreground">
                        Account Set Up Complete
                      </h1>
                      <p className="text-sm text-muted-foreground">
                        Your {roleLabel} account is now active. You can sign in with your email and password.
                      </p>
                    </div>
                    <Button asChild size="lg" className="h-11 w-full">
                      <Link href="/login">
                        <span>Go to Login</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </Button>
                  </div>
                ) : null}
              </>
            )}
          </div>

          <div className="mt-6 border-t border-border pt-4 text-center">
            <Link
              href="/login"
              className="text-xs font-bold text-muted-foreground transition-colors hover:text-foreground"
            >
              Already activated? Sign in to your account
            </Link>
          </div>
        </section>
      </Card>
    </AuthLayout>
  );
}
