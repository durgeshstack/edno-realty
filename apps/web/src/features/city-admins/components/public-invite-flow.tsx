'use client';

import * as React from 'react';
import Link from 'next/link';
import { AlertTriangle, Building2, Check, CheckCircle2, Loader2 } from 'lucide-react';
import type { ApiSuccessResponse } from '@real-estate/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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

  React.useEffect(() => {
    if (staticInvalid) return;
    let cancelled = false;
    setVerifying(true);
    setVerifyError(null);
    apiClient
      .get<ApiSuccessResponse<VerifyInviteResponse>>(
        `/invites/verify?token=${encodeURIComponent(token)}&type=${encodeURIComponent(accountType)}`,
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
  const [passwordError, setPasswordError] = React.useState<string | null>(null);

  const policy = validatePasswordPolicy(password);

  const finalizeAccountSetup = async () => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      await apiClient.post<ApiSuccessResponse<{ status: string }>>('/invites/complete', {
        token,
        account_type: accountType,
        password,
        twofa_enabled: false,
      });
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

  if (verifying) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md p-8 text-center">
          <Loader2 className="mx-auto mb-3 h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Verifying your invite link…</p>
        </Card>
      </div>
    );
  }

  if (verifyError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md p-6 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-warning/15 text-warning">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Invite Link Expired
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">{verifyError}</p>
          <Button asChild variant="outline" className="mt-6 w-full">
            <Link href="/login">Go to Login</Link>
          </Button>
        </Card>
      </div>
    );
  }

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
        ok ? 'font-medium text-success' : 'text-muted-foreground',
      )}
    >
      <Check className={cn('h-3.5 w-3.5', ok ? 'opacity-100' : 'opacity-30')} />
      <span>{label}</span>
    </li>
  );

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md overflow-hidden">
        {step === 'landing' ? (
          <>
            <CardHeader className="text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-border bg-muted/60">
                <Building2 className="h-6 w-6 text-foreground" />
              </div>
              <CardTitle className="text-xl">Welcome to Edno Realty</CardTitle>
              <CardDescription>
                Your {roleLabel} account is ready. Set your password to activate it.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <ol className="space-y-2.5 rounded-xl border border-border bg-muted/30 p-4 text-sm">
                <li className="flex items-center gap-2.5">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                    1
                  </span>
                  <span>Set your password</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                    2
                  </span>
                  <span>Activate account &amp; sign in</span>
                </li>
              </ol>

              <Button type="button" className="w-full" onClick={() => setStep('password')}>
                Continue
              </Button>
            </CardContent>
          </>
        ) : null}

        {step === 'password' ? (
          <>
            <CardHeader>
              <CardTitle>Set Password</CardTitle>
              <CardDescription>Choose a strong password for your account.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handlePasswordSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="invite-password">New Password</Label>
                  <Input
                    id="invite-password"
                    type="password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setPasswordError(null);
                    }}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="invite-confirm">Confirm Password</Label>
                  <Input
                    id="invite-confirm"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      setPasswordError(null);
                    }}
                  />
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
                  <p className="text-xs font-medium text-destructive">{passwordError}</p>
                ) : null}

                {submitError ? (
                  <p className="text-xs font-medium text-destructive">{submitError}</p>
                ) : null}

                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting ? 'Activating Account…' : 'Set Password & Activate'}
                </Button>
              </form>
            </CardContent>
          </>
        ) : null}

        {step === 'complete' ? (
          <CardContent className="p-6 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-success/15 text-success">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              Account Set Up Complete
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Your {roleLabel} account is now active. You can sign in with your email and password.
            </p>
            <Button asChild className="mt-6 w-full">
              <Link href="/login">Go to Login</Link>
            </Button>
          </CardContent>
        ) : null}
      </Card>
    </div>
  );
}
