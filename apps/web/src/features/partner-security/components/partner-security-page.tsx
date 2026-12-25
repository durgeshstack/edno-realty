'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Copy, Download, Shield, ShieldCheck } from 'lucide-react';
import { showFeedbackFromNotice } from '@/components/common/feedback-modal';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import {
  partnerSecurityApi,
  type PartnerLoginHistoryItem,
  type PartnerSecurityOverviewResponse,
  type PartnerSessionItem,
} from '../api/partner-security-api';

type SecurityModal =
  | null
  | 'change_password'
  | 'enable_2fa'
  | 'disable_2fa'
  | 'regen_backup';

export function PartnerSecurityPage(): React.JSX.Element {
  const [overview, setOverview] = React.useState<PartnerSecurityOverviewResponse | null>(null);
  const [sessions, setSessions] = React.useState<PartnerSessionItem[]>([]);
  const [recentLogins, setRecentLogins] = React.useState<PartnerLoginHistoryItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [toastMsg, setToastMsg] = React.useState<string | null>(null);

  const [modal, setModal] = React.useState<SecurityModal>(null);
  const [modalError, setModalError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  // Change Password state
  const [currentPassword, setCurrentPassword] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');

  // Enable 2FA state
  const [twofaKey, setTwofaKey] = React.useState('');
  const [twofaUri, setTwofaUri] = React.useState('');
  const [twofaCode, setTwofaCode] = React.useState('');
  const [backupCodes, setBackupCodes] = React.useState<string[] | null>(null);
  const [savedBackupCheck, setSavedBackupCheck] = React.useState(false);

  // Disable / Regen state
  const [actionPassword, setActionPassword] = React.useState('');
  const [disableCode, setDisableCode] = React.useState('');

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, sess, hist] = await Promise.all([
        partnerSecurityApi.getOverview(),
        partnerSecurityApi.listSessions(),
        partnerSecurityApi.listLoginHistory({ page: 1, limit: 5 }),
      ]);
      setOverview(ov);
      setSessions(sess.sessions);
      setRecentLogins(hist.data);
    } catch {
      setError('Unable to load security settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const notify = (msg: string) => {
    setToastMsg(msg);
    showFeedbackFromNotice(msg);
    setTimeout(() => setToastMsg(null), 5000);
  };

  const policyChecks = React.useMemo(() => {
    const p = overview?.password_policy ?? {
      min_length: 8,
      require_upper: true,
      require_lower: true,
      require_number: true,
      require_special: true,
    };
    return [
      { label: `Minimum ${p.min_length} characters`, ok: newPassword.length >= p.min_length },
      ...(p.require_upper ? [{ label: 'At least 1 uppercase letter', ok: /[A-Z]/.test(newPassword) }] : []),
      ...(p.require_lower ? [{ label: 'At least 1 lowercase letter', ok: /[a-z]/.test(newPassword) }] : []),
      ...(p.require_number ? [{ label: 'At least 1 number', ok: /\d/.test(newPassword) }] : []),
      ...(p.require_special ? [{ label: 'At least 1 special character', ok: /[^A-Za-z0-9]/.test(newPassword) }] : []),
    ];
  }, [overview, newPassword]);

  const passwordStrength = React.useMemo(() => {
    const passed = policyChecks.filter((c) => c.ok).length;
    if (passed === policyChecks.length && newPassword.length >= 8) return 'Strong';
    if (passed >= 3 && newPassword.length >= 8) return 'Medium';
    return 'Weak';
  }, [policyChecks, newPassword]);

  const handleChangePassword = async () => {
    setSubmitting(true);
    setModalError(null);
    try {
      const res = await partnerSecurityApi.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      setModal(null);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      notify(res.message);
      await loadAll();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to change password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStart2FA = async () => {
    setSubmitting(true);
    setModalError(null);
    setBackupCodes(null);
    setTwofaCode('');
    setSavedBackupCheck(false);
    try {
      const res = await partnerSecurityApi.setup2FA();
      setTwofaKey(res.manual_entry_key);
      setTwofaUri(res.qr_code_url);
      setModal('enable_2fa');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to start 2FA setup.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirm2FA = async () => {
    setSubmitting(true);
    setModalError(null);
    try {
      const res = await partnerSecurityApi.confirm2FA(twofaCode);
      setBackupCodes(res.backup_codes);
      await loadAll();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDisable2FA = async () => {
    setSubmitting(true);
    setModalError(null);
    try {
      const res = await partnerSecurityApi.disable2FA(actionPassword, disableCode);
      setModal(null);
      setActionPassword('');
      setDisableCode('');
      notify(res.message);
      await loadAll();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to disable 2FA.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegenBackup = async () => {
    setSubmitting(true);
    setModalError(null);
    try {
      const res = await partnerSecurityApi.regenerateBackupCodes(actionPassword);
      setActionPassword('');
      setBackupCodes(res.backup_codes);
      setSavedBackupCheck(false);
      await loadAll();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to regenerate backup codes.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogoutSession = async (id: number) => {
    try {
      const res = await partnerSecurityApi.logoutSession(id);
      notify(res.message);
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to logout session.');
    }
  };

  const handleLogoutAll = async () => {
    try {
      const res = await partnerSecurityApi.logoutAllOtherSessions();
      notify(res.message);
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to logout other sessions.');
    }
  };

  const downloadBackupTxt = (codes: string[]) => {
    const blob = new Blob([codes.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'partner-2fa-backup-codes.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <PageContainer>
        <div className="h-64 animate-pulse rounded-xl bg-muted" />
      </PageContainer>
    );
  }

  if (error || !overview) {
    return (
      <PageContainer>
        <Card className="flex items-center justify-between p-6 text-sm text-destructive">
          <span>{error ?? 'Security overview unavailable.'}</span>
          <Button variant="outline" size="sm" onClick={() => void loadAll()}>
            Retry
          </Button>
        </Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Security"
        description="Manage your password, two-factor authentication, active sessions, and login history."
      />

      {toastMsg ? (
        <Card className="border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-400">
          {toastMsg}
        </Card>
      ) : null}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {/* Password Section */}
        <Card className="space-y-4 p-5 text-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-foreground">Password</h2>
            <Button
              size="sm"
              onClick={() => {
                setModalError(null);
                setModal('change_password');
              }}
            >
              Change Password
            </Button>
          </div>
          <div className="space-y-1 text-xs text-muted-foreground">
            <p>
              Last changed:{' '}
              <strong className="text-foreground">
                {overview.password.last_changed_at
                  ? new Date(overview.password.last_changed_at).toLocaleDateString('en-IN')
                  : 'Not recorded'}
              </strong>
              {overview.password.days_since_change !== null
                ? ` (${overview.password.days_since_change} days ago)`
                : ''}
            </p>
            <p>Changing your password automatically signs out all other active sessions.</p>
          </div>
        </Card>

        {/* 2FA Section */}
        <Card className="space-y-4 p-5 text-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-foreground">Two-Factor Authentication (2FA)</h2>
            {overview.twofa.enabled ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="h-3.5 w-3.5" /> Enabled
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                <Shield className="h-3.5 w-3.5" /> Not Enabled
              </span>
            )}
          </div>

          {overview.twofa.enabled ? (
            <div className="space-y-3 text-xs">
              <p className="text-muted-foreground">
                Backup codes remaining:{' '}
                <strong className="text-foreground">{overview.twofa.backup_codes_remaining}/10</strong>
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setActionPassword('');
                    setBackupCodes(null);
                    setModalError(null);
                    setModal('regen_backup');
                  }}
                >
                  Regenerate Backup Codes
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    setActionPassword('');
                    setDisableCode('');
                    setModalError(null);
                    setModal('disable_2fa');
                  }}
                >
                  Disable 2FA
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <p className="text-muted-foreground">
                Add an extra layer of security with a 6-digit authenticator code.
              </p>
              <Button size="sm" disabled={submitting} onClick={() => void handleStart2FA()}>
                Enable 2FA
              </Button>
            </div>
          )}
        </Card>
      </div>

      {/* Active Sessions */}
      <Card className="space-y-4 p-5 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold text-foreground">
              Active Sessions ({sessions.length} / {overview.sessions.max_allowed})
            </h2>
            <p className="text-xs text-muted-foreground">Devices currently signed in to your partner account.</p>
          </div>
          {sessions.some((s) => !s.is_current) ? (
            <Button variant="outline" size="sm" onClick={() => void handleLogoutAll()}>
              Logout All Other Sessions
            </Button>
          ) : null}
        </div>

        {sessions.length === 0 ? (
          <p className="text-xs text-muted-foreground">No active sessions recorded.</p>
        ) : (
          <div className="space-y-2">
            {sessions.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-foreground">
                      {s.device_type.toUpperCase()} · {s.ip_address}
                    </span>
                    {s.is_current ? (
                      <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        Current Session
                      </span>
                    ) : null}
                  </div>
                  <p className="text-muted-foreground">{s.user_agent}</p>
                  <p className="text-muted-foreground">
                    Started: {new Date(s.created_at).toLocaleString('en-IN')}
                  </p>
                </div>
                {s.actions_available.can_logout ? (
                  <Button variant="outline" size="sm" onClick={() => void handleLogoutSession(s.id)}>
                    Logout
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Recent Login History */}
      <Card className="space-y-4 p-5 text-sm">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-foreground">Recent Login History</h2>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/partner/security/login-history">
              View All <ArrowRight className="ml-1 h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>

        {recentLogins.length === 0 ? (
          <p className="text-xs text-muted-foreground">No login attempts recorded yet.</p>
        ) : (
          <ul className="space-y-2 text-xs">
            {recentLogins.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2 last:border-0"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      'inline-block h-2 w-2 rounded-full',
                      item.status === 'success' ? 'bg-emerald-500' : 'bg-destructive',
                    )}
                  />
                  <span className="font-medium text-foreground">
                    {item.status === 'success' ? 'Success' : `Failed (${item.failure_reason ?? 'error'})`}
                  </span>
                  <span className="text-muted-foreground">· {item.ip_address}</span>
                </div>
                <span className="text-muted-foreground">
                  {new Date(item.created_at).toLocaleString('en-IN')}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Modals */}
      {modal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <Card className="max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto p-6">
            {modalError ? (
              <div className="rounded-md border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
                {modalError}
              </div>
            ) : null}

            {modal === 'change_password' ? (
              <>
                <h3 className="text-base font-semibold">Change Password</h3>
                <div className="space-y-3">
                  <div className="space-y-1">
                    <Label>Current Password</Label>
                    <Input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label>New Password</Label>
                    <Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                    <p className="text-xs text-muted-foreground">Strength: <strong>{passwordStrength}</strong></p>
                  </div>
                  <div className="space-y-1">
                    <Label>Confirm Password</Label>
                    <Input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
                  </div>
                  <ul className="space-y-1 rounded-md border border-border p-3 text-xs">
                    {policyChecks.map((c) => (
                      <li key={c.label} className={c.ok ? 'text-emerald-600' : 'text-muted-foreground'}>
                        {c.ok ? '✓' : '•'} {c.label}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" size="sm" onClick={() => setModal(null)}>Cancel</Button>
                  <Button size="sm" disabled={submitting} onClick={() => void handleChangePassword()}>
                    Change Password
                  </Button>
                </div>
              </>
            ) : null}

            {modal === 'enable_2fa' ? (
              !backupCodes ? (
                <>
                  <h3 className="text-base font-semibold">Enable 2FA — Step 1 of 2</h3>
                  <p className="text-xs text-muted-foreground">
                    Add this key in Google Authenticator or Authy, then enter the 6-digit code.
                  </p>
                  <div className="flex items-center justify-between rounded-md border border-border bg-muted/40 p-2.5 text-xs">
                    <span className="font-mono font-bold">{twofaKey}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2"
                      onClick={() => void navigator.clipboard.writeText(twofaKey)}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <p className="truncate font-mono text-[10px] text-muted-foreground">{twofaUri}</p>
                  <div className="space-y-1">
                    <Label>6-digit Verification Code</Label>
                    <Input value={twofaCode} onChange={(e) => setTwofaCode(e.target.value)} maxLength={6} />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" size="sm" onClick={() => setModal(null)}>Cancel</Button>
                    <Button size="sm" disabled={submitting} onClick={() => void handleConfirm2FA()}>
                      Verify & Continue
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <h3 className="text-base font-semibold">Enable 2FA — Save Backup Codes</h3>
                  <p className="text-xs text-amber-600 dark:text-amber-400">
                    Save these 10 single-use backup codes. They will not be shown again.
                  </p>
                  <div className="grid grid-cols-2 gap-1.5 rounded-md border border-border bg-muted/40 p-3 font-mono text-xs">
                    {backupCodes.map((c) => (
                      <span key={c}>{c}</span>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => void navigator.clipboard.writeText(backupCodes.join('\n'))}>
                      <Check className="mr-1 h-3.5 w-3.5" /> Copy All
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => downloadBackupTxt(backupCodes)}>
                      <Download className="mr-1 h-3.5 w-3.5" /> Download TXT
                    </Button>
                  </div>
                  <label className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={savedBackupCheck}
                      onChange={(e) => setSavedBackupCheck(e.target.checked)}
                    />
                    I have saved these backup codes
                  </label>
                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      disabled={!savedBackupCheck}
                      onClick={() => {
                        setModal(null);
                        setBackupCodes(null);
                        notify('2FA enabled.');
                      }}
                    >
                      Complete Setup
                    </Button>
                  </div>
                </>
              )
            ) : null}

            {modal === 'disable_2fa' ? (
              <>
                <h3 className="text-base font-semibold">Disable 2FA</h3>
                <div className="space-y-3">
                  <div className="space-y-1">
                    <Label>Current Password</Label>
                    <Input type="password" value={actionPassword} onChange={(e) => setActionPassword(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label>6-digit Authenticator Code or Backup Code</Label>
                    <Input value={disableCode} onChange={(e) => setDisableCode(e.target.value)} />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" size="sm" onClick={() => setModal(null)}>Cancel</Button>
                  <Button variant="destructive" size="sm" disabled={submitting} onClick={() => void handleDisable2FA()}>
                    Disable 2FA
                  </Button>
                </div>
              </>
            ) : null}

            {modal === 'regen_backup' ? (
              !backupCodes ? (
                <>
                  <h3 className="text-base font-semibold">Regenerate Backup Codes</h3>
                  <p className="text-xs text-muted-foreground">
                    Old backup codes will be invalidated immediately.
                  </p>
                  <div className="space-y-1">
                    <Label>Current Password</Label>
                    <Input type="password" value={actionPassword} onChange={(e) => setActionPassword(e.target.value)} />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" size="sm" onClick={() => setModal(null)}>Cancel</Button>
                    <Button size="sm" disabled={submitting} onClick={() => void handleRegenBackup()}>
                      Regenerate
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <h3 className="text-base font-semibold">New Backup Codes</h3>
                  <div className="grid grid-cols-2 gap-1.5 rounded-md border border-border bg-muted/40 p-3 font-mono text-xs">
                    {backupCodes.map((c) => (
                      <span key={c}>{c}</span>
                    ))}
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void navigator.clipboard?.writeText(backupCodes.join('\n'))}
                    >
                      Copy All
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => downloadBackupTxt(backupCodes)}>
                      Download TXT
                    </Button>
                    <Button size="sm" onClick={() => { setModal(null); setBackupCodes(null); }}>
                      Done
                    </Button>
                  </div>
                </>
              )
            ) : null}
          </Card>
        </div>
      ) : null}
    </PageContainer>
  );
}
