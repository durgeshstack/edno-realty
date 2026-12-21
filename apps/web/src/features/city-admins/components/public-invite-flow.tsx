'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Loader2,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import type { ApiSuccessResponse } from '@real-estate/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiClient, ApiClientError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { generateMockBackupCodes, validatePasswordPolicy } from '../data/mock-city-admins-data';

type InviteStep = 'landing' | 'password' | 'twofa' | 'backup_codes' | 'complete';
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

const DEMO_SECRET = 'JBSWY3DPEHPK3PXP';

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
  const twofaRequired = inviteInfo ? inviteInfo.twofa_required : fallbackRole !== 'marketing';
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
  const [otp, setOtp] = React.useState('');
  const [otpError, setOtpError] = React.useState<string | null>(null);
  const [skippedTwofa, setSkippedTwofa] = React.useState(false);
  const [backupCodes] = React.useState<string[]>(() => generateMockBackupCodes());
  const [codesSaved, setCodesSaved] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  const policy = validatePasswordPolicy(password);

  const finalizeAccountSetup = async (twofaEnabled: boolean) => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      await apiClient.post<ApiSuccessResponse<{ status: string }>>('/invites/complete', {
        token,
        account_type: accountType,
        password,
        twofa_enabled: twofaEnabled,
      });
      setSkippedTwofa(!twofaEnabled);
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
    setStep('twofa');
  };

  const handleVerifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otp.trim())) {
      setOtpError('Please enter a valid 6-digit code from your authenticator app.');
      return;
    }
    setOtpError(null);
    setSkippedTwofa(false);
    setStep('backup_codes');
  };

  const handleCopyCodes = async () => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(backupCodes.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard permission errors.
    }
  };

  const handleDownloadCodes = () => {
    const blob = new Blob([backupCodes.join('\n')], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'edno-backup-codes.txt';
    link.click();
    URL.revokeObjectURL(url);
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
                Your {roleLabel} account is ready. Complete these steps to activate it.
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
                  <span>{twofaRequired ? 'Set up mandatory 2FA' : 'Set up 2FA (Optional)'}</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                    3
                  </span>
                  <span>{twofaRequired ? 'Save your 10 backup codes' : 'Finish account setup'}</span>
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
              <CardTitle>Step 1 of 3: Set Password</CardTitle>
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
                  <PolicyItem ok={policy.minLength} label="At least 8 characters" />
                  <PolicyItem
                    ok={policy.hasUpper && policy.hasLower}
                    label="1 uppercase & 1 lowercase letter"
                  />
                  <PolicyItem ok={policy.hasDigit} label="At least 1 number" />
                  <PolicyItem ok={policy.hasSpecial} label="At least 1 special character" />
                </ul>

                {passwordError ? (
                  <p className="text-xs font-medium text-destructive">{passwordError}</p>
                ) : null}

                <Button type="submit" className="w-full">
                  Set Password
                </Button>
              </form>
            </CardContent>
          </>
        ) : null}

        {step === 'twofa' ? (
          <>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-primary" />
                {twofaRequired ? 'Step 2 of 3: Set up 2FA' : 'Step 2: 2FA Setup (Optional)'}
              </CardTitle>
              <CardDescription>
                {twofaRequired
                  ? 'Scan with Google Authenticator or Authy, then enter the 6-digit code.'
                  : '2FA adds an extra layer of security. Enable it now or later from your profile settings.'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div className="flex flex-col items-center gap-2 rounded-xl border border-border bg-muted/20 p-5">
                  <div className="flex h-32 w-32 items-center justify-center rounded-xl border border-border bg-card">
                    <QrCode className="h-20 w-20 text-foreground" />
                  </div>
                  <p className="text-xs text-muted-foreground">Or enter key manually:</p>
                  <code className="rounded bg-muted px-2.5 py-1 text-xs font-semibold tracking-wider">
                    {DEMO_SECRET}
                  </code>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="invite-otp">6-digit Verification Code</Label>
                  <Input
                    id="invite-otp"
                    inputMode="numeric"
                    maxLength={6}
                    value={otp}
                    onChange={(e) => {
                      setOtp(e.target.value.replace(/\D/g, '').slice(0, 6));
                      setOtpError(null);
                    }}
                    placeholder="123456"
                    className="text-center text-lg tracking-widest tabular-nums"
                  />
                </div>

                {otpError ? (
                  <p className="text-xs font-medium text-destructive">{otpError}</p>
                ) : null}

                {submitError ? (
                  <p className="text-xs font-medium text-destructive">{submitError}</p>
                ) : null}

                <div className={cn('grid gap-2', !twofaRequired && 'grid-cols-2')}>
                  <Button type="submit" className="w-full" disabled={submitting}>
                    {twofaRequired ? 'Verify & Continue' : 'Set up 2FA'}
                  </Button>
                  {!twofaRequired ? (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={submitting}
                      onClick={() => void finalizeAccountSetup(false)}
                    >
                      {submitting ? 'Activating…' : 'Skip for now'}
                    </Button>
                  ) : null}
                </div>
              </form>
            </CardContent>
          </>
        ) : null}

        {step === 'backup_codes' ? (
          <>
            <CardHeader>
              <CardTitle>Step 3 of 3: Save Backup Codes</CardTitle>
              <CardDescription>
                Save these 10 codes in a safe place. They will NOT be shown again.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-muted/30 p-3.5 font-mono text-xs">
                {backupCodes.map((code) => (
                  <span key={code} className="rounded bg-card px-2 py-1 text-center">
                    {code}
                  </span>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Button type="button" variant="outline" size="sm" onClick={handleCopyCodes}>
                  {copied ? (
                    <>
                      <Check className="mr-1.5 h-3.5 w-3.5 text-success" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="mr-1.5 h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={handleDownloadCodes}>
                  <Download className="mr-1.5 h-3.5 w-3.5" />
                  Download
                </Button>
              </div>

              <div className="flex items-center gap-2">
                <Checkbox
                  id="codes-saved"
                  checked={codesSaved}
                  onCheckedChange={(checked) => setCodesSaved(Boolean(checked))}
                />
                <Label htmlFor="codes-saved" className="text-xs font-normal">
                  I have saved these backup codes in a safe place
                </Label>
              </div>

              {submitError ? (
                <p className="text-xs font-medium text-destructive">{submitError}</p>
              ) : null}

              <Button
                type="button"
                className="w-full"
                disabled={!codesSaved || submitting}
                onClick={() => void finalizeAccountSetup(true)}
              >
                {submitting ? 'Activating Account…' : 'Complete Setup'}
              </Button>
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
              {skippedTwofa
                ? `Your ${roleLabel} account is now active. You can enable 2FA anytime from your profile.`
                : `Your ${roleLabel} account is now active with 2FA enabled.`}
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
