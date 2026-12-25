'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Copy, Download, Shield, ShieldCheck } from 'lucide-react';
import { showFeedbackFromNotice } from '@/components/common/feedback-modal';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import {
  builderSecurityApi,
  type BuilderLoginHistoryItem,
  type BuilderSecurityOverviewResponse,
  type BuilderSessionItem,
} from '../api/builder-security-api';

type SecurityModal =
  | null
  | 'change_password'
  | 'enable_2fa'
  | 'disable_2fa'
  | 'regen_backup';

export function BuilderSecurityPage(): React.JSX.Element {
  const [overview, setOverview] = React.useState<BuilderSecurityOverviewResponse | null>(null);
  const [sessions, setSessions] = React.useState<BuilderSessionItem[]>([]);
  const [recentLogins, setRecentLogins] = React.useState<BuilderLoginHistoryItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [toastMsg, setToastMsg] = React.useState<string | null>(null);

  const [modal, setModal] = React.useState<SecurityModal>(null);
  const [modalError, setModalError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const [currentPassword, setCurrentPassword] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');

  const [twofaKey, setTwofaKey] = React.useState('');
  const [twofaUri, setTwofaUri] = React.useState('');
  const [twofaCode, setTwofaCode] = React.useState('');
  const [backupCodes, setBackupCodes] = React.useState<string[] | null>(null);
  const [savedBackupCheck, setSavedBackupCheck] = React.useState(false);

  const [actionPassword, setActionPassword] = React.useState('');
  const [disableCode, setDisableCode] = React.useState('');

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, sess, hist] = await Promise.all([
        builderSecurityApi.getOverview(),
        builderSecurityApi.listSessions(),
        builderSecurityApi.listLoginHistory({ page: 1, limit: 5 }),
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

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    if (newPassword !== confirmPassword) {
      setModalError('New password and confirmation do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await builderSecurityApi.changePassword({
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
    setModalError(null);
    setBackupCodes(null);
    setTwofaCode('');
    setSavedBackupCheck(false);
    setSubmitting(true);
    try {
      const res = await builderSecurityApi.setup2FA();
      setTwofaKey(res.manual_entry_key);
      setTwofaUri(res.otpauth_uri);
      setModal('enable_2fa');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to initiate 2FA setup.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirm2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setSubmitting(true);
    try {
      const res = await builderSecurityApi.confirm2FA(twofaCode.trim());
      setBackupCodes(res.backup_codes);
      notify(res.message);
      await loadAll();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDisable2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setSubmitting(true);
    try {
      const res = await builderSecurityApi.disable2FA(actionPassword, disableCode.trim());
      setModal(null);
      setActionPassword('');
      setDisableCode('');
      notify(res.message);
      await loadAll();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to disable 2FA.');
    }
  };

  const handleRegenBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setSubmitting(true);
    try {
      const res = await builderSecurityApi.regenerateBackupCodes(actionPassword);
      setBackupCodes(res.backup_codes);
      setActionPassword('');
      notify(res.message);
      await loadAll();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to regenerate backup codes.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogoutSession = async (id: number) => {
    try {
      const res = await builderSecurityApi.logoutSession(id);
      notify(res.message);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to log out session.');
    }
  };

  const handleLogoutAllOther = async () => {
    try {
      const res = await builderSecurityApi.logoutAllOther();
      notify(res.message);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to log out other sessions.');
    }
  };

  const downloadBackupCodes = () => {
    if (!backupCodes) return;
    const blob = new Blob([backupCodes.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'edno-builder-backup-codes.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Security"
        description="Manage your builder account password, two-factor authentication (2FA), active sessions, and login history."
      />

      {toastMsg ? (
        <Card className="border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-400">
          {toastMsg}
        </Card>
      ) : null}

      {error ? (
        <Card className="flex items-center justify-between border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          <span>{error}</span>
          <Button variant="outline" size="sm" onClick={() => void loadAll()}>
            Retry
          </Button>
        </Card>
      ) : null}

      {loading && !overview ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">Loading security settings...</Card>
      ) : overview ? (
        <>
          {/* Overview Cards */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Card className="space-y-2 p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm">Two-Factor Auth</span>
                {overview.twofa.enabled ? (
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                ) : (
                  <Shield className="h-4 w-4 text-amber-500" />
                )}
              </div>
              <p className="text-muted-foreground">
                Status: {overview.twofa.enabled ? 'Enabled' : 'Disabled'} · Backup codes:{' '}
                {overview.twofa.backup_codes_remaining}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {overview.twofa.enabled ? (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setModalError(null);
                        setBackupCodes(null);
                        setActionPassword('');
                        setModal('regen_backup');
                      }}
                    >
                      Backup Codes
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setModalError(null);
                        setActionPassword('');
                        setDisableCode('');
                        setModal('disable_2fa');
                      }}
                    >
                      Disable 2FA
                    </Button>
                  </>
                ) : (
                  <Button size="sm" onClick={() => void handleStart2FA()} disabled={submitting}>
                    Enable 2FA
                  </Button>
                )}
              </div>
            </Card>

            <Card className="space-y-2 p-4 text-xs">
              <span className="text-sm font-semibold">Password</span>
              <p className="text-muted-foreground">
                Last changed:{' '}
                {overview.password.last_changed_at
                  ? new Date(overview.password.last_changed_at).toLocaleDateString('en-IN')
                  : 'Never updated'}
              </p>
              <div className="pt-1">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setModalError(null);
                    setModal('change_password');
                  }}
                >
                  Change Password
                </Button>
              </div>
            </Card>

            <Card className="space-y-2 p-4 text-xs">
              <span className="text-sm font-semibold">Sessions &amp; Activity</span>
              <p className="text-muted-foreground">
                Active sessions: {overview.sessions.active_count} · Failed attempts (7d):{' '}
                {overview.failed_attempts_7d}
              </p>
              <p className="text-muted-foreground">
                Last login:{' '}
                {overview.last_login.at
                  ? `${new Date(overview.last_login.at).toLocaleString('en-IN')} (${overview.last_login.ip_address || '—'})`
                  : '—'}
              </p>
            </Card>
          </div>

          {/* Active Sessions */}
          <Card className="space-y-4 p-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Active Sessions ({sessions.length})</h2>
              {sessions.filter((s) => !s.is_current).length > 0 ? (
                <Button variant="outline" size="sm" onClick={() => void handleLogoutAllOther()}>
                  Logout All Other Sessions
                </Button>
              ) : null}
            </div>
            {sessions.length === 0 ? (
              <p className="text-muted-foreground">No active sessions found.</p>
            ) : (
              <div className="space-y-2">
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border p-3"
                  >
                    <div>
                      <p className="font-medium capitalize">
                        {s.device_type} · {s.ip_address}
                        {s.is_current ? ' (Current Session)' : ''}
                      </p>
                      <p className="max-w-lg truncate text-muted-foreground">{s.user_agent}</p>
                    </div>
                    {!s.is_current ? (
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
          <Card className="space-y-4 p-5 text-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Recent Login Activity</h2>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/builder/security/login-history">
                  View Full History <ArrowRight className="ml-1 h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
            {recentLogins.length === 0 ? (
              <p className="text-muted-foreground">No login events recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {recentLogins.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between border-b border-border pb-2 last:border-0"
                  >
                    <div>
                      <p className="font-medium">
                        <span
                          className={cn(
                            'mr-2 capitalize',
                            h.status === 'success' ? 'text-emerald-600' : 'text-destructive',
                          )}
                        >
                          {h.status}
                        </span>
                        · {h.ip_address} ({h.device_type})
                      </p>
                      {h.failure_reason ? (
                        <p className="text-destructive">{h.failure_reason}</p>
                      ) : null}
                    </div>
                    <span className="text-muted-foreground">
                      {h.created_at ? new Date(h.created_at).toLocaleString('en-IN') : '—'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      ) : null}

      {/* Change Password Modal */}
      <Dialog open={modal === 'change_password'} onOpenChange={(o) => !o && setModal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change Password</DialogTitle>
            <DialogDescription>
              Changing your password will automatically log out all other active sessions.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleChangePassword(e)} className="space-y-4">
            {modalError ? (
              <div className="rounded border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
                {modalError}
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="bld-cur-pwd">Current Password *</Label>
              <Input
                id="bld-cur-pwd"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bld-new-pwd">New Password *</Label>
              <Input
                id="bld-new-pwd"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
              <ul className="space-y-1 pt-1 text-[11px] text-muted-foreground">
                {policyChecks.map((c) => (
                  <li key={c.label} className={cn('flex items-center gap-1', c.ok && 'text-emerald-600')}>
                    <Check className="h-3 w-3" /> {c.label}
                  </li>
                ))}
              </ul>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bld-conf-pwd">Confirm New Password *</Label>
              <Input
                id="bld-conf-pwd"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModal(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Updating...' : 'Update Password'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Enable 2FA Modal */}
      <Dialog open={modal === 'enable_2fa'} onOpenChange={(o) => !o && setModal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Enable Two-Factor Authentication</DialogTitle>
            <DialogDescription>
              Add this key to your authenticator app (Google Authenticator, Authy, etc.).
            </DialogDescription>
          </DialogHeader>
          {backupCodes ? (
            <div className="space-y-4 text-xs">
              <p className="font-medium text-emerald-600">
                2FA is now enabled! Save these backup codes in a safe place:
              </p>
              <div className="grid grid-cols-2 gap-2 rounded border border-border bg-muted/40 p-3 font-mono">
                {backupCodes.map((c) => (
                  <span key={c}>{c}</span>
                ))}
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={downloadBackupCodes}>
                  <Download className="mr-1.5 h-3.5 w-3.5" /> Download .txt
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void navigator.clipboard.writeText(backupCodes.join('\n'))}
                >
                  <Copy className="mr-1.5 h-3.5 w-3.5" /> Copy All
                </Button>
              </div>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={savedBackupCheck}
                  onChange={(e) => setSavedBackupCheck(e.target.checked)}
                />
                <span>I have saved my backup codes</span>
              </label>
              <DialogFooter>
                <Button disabled={!savedBackupCheck} onClick={() => setModal(null)}>
                  Done
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <form onSubmit={(e) => void handleConfirm2FA(e)} className="space-y-4 text-xs">
              {modalError ? (
                <div className="rounded border border-destructive/30 bg-destructive/10 p-2.5 text-destructive">
                  {modalError}
                </div>
              ) : null}
              <div className="rounded border border-border bg-muted/40 p-3">
                <p className="text-muted-foreground">Manual Entry Key:</p>
                <p className="mt-1 font-mono font-semibold break-all">{twofaKey}</p>
                {twofaUri ? (
                  <p className="mt-1 truncate text-[10px] text-muted-foreground">{twofaUri}</p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bld-2fa-code">6-Digit Authenticator Code *</Label>
                <Input
                  id="bld-2fa-code"
                  maxLength={6}
                  value={twofaCode}
                  onChange={(e) => setTwofaCode(e.target.value)}
                  required
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setModal(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? 'Verifying...' : 'Verify & Enable'}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Disable 2FA Modal */}
      <Dialog open={modal === 'disable_2fa'} onOpenChange={(o) => !o && setModal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Disable Two-Factor Authentication</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => void handleDisable2FA(e)} className="space-y-4">
            {modalError ? (
              <div className="rounded border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
                {modalError}
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="bld-dis-pwd">Password *</Label>
              <Input
                id="bld-dis-pwd"
                type="password"
                value={actionPassword}
                onChange={(e) => setActionPassword(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bld-dis-code">2FA or Backup Code *</Label>
              <Input
                id="bld-dis-code"
                value={disableCode}
                onChange={(e) => setDisableCode(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModal(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={submitting}>
                {submitting ? 'Disabling...' : 'Disable 2FA'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Regenerate Backup Codes Modal */}
      <Dialog open={modal === 'regen_backup'} onOpenChange={(o) => !o && setModal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Regenerate Backup Codes</DialogTitle>
          </DialogHeader>
          {backupCodes ? (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-2 rounded border border-border bg-muted/40 p-3 font-mono">
                {backupCodes.map((c) => (
                  <span key={c}>{c}</span>
                ))}
              </div>
              <DialogFooter>
                <Button onClick={downloadBackupCodes} variant="outline">
                  Download .txt
                </Button>
                <Button onClick={() => setModal(null)}>Done</Button>
              </DialogFooter>
            </div>
          ) : (
            <form onSubmit={(e) => void handleRegenBackup(e)} className="space-y-4">
              {modalError ? (
                <div className="rounded border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
                  {modalError}
                </div>
              ) : null}
              <div className="space-y-1.5">
                <Label htmlFor="bld-regen-pwd">Confirm Password *</Label>
                <Input
                  id="bld-regen-pwd"
                  type="password"
                  value={actionPassword}
                  onChange={(e) => setActionPassword(e.target.value)}
                  required
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setModal(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? 'Generating...' : 'Regenerate Codes'}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
