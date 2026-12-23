'use client';

import * as React from 'react';
import { LogOut, ShieldCheck, ShieldOff, UserCheck } from 'lucide-react';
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
import {
  citySettingsApi,
  type CityProfileResponse,
  type CitySessionItem,
} from '../api/settings-api';

export function CityAdminProfilePanel(): React.JSX.Element {
  const [profile, setProfile] = React.useState<CityProfileResponse | null>(null);
  const [sessions, setSessions] = React.useState<CitySessionItem[]>([]);
  const [firstName, setFirstName] = React.useState('');
  const [lastName, setLastName] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [notice, setNotice] = React.useState<{ ok: boolean; text: string } | null>(null);

  // 2FA setup / disable modal state
  const [twofaSetup, setTwofaSetup] = React.useState<{ secret: string; otpauth_url: string } | null>(null);
  const [totpCode, setTotpCode] = React.useState('');
  const [backupCodes, setBackupCodes] = React.useState<string[] | null>(null);
  const [disableOpen, setDisableOpen] = React.useState(false);
  const [disablePassword, setDisablePassword] = React.useState('');
  const [disableCode, setDisableCode] = React.useState('');

  const loadAll = React.useCallback(async () => {
    try {
      const [p, s] = await Promise.all([
        citySettingsApi.getProfile(),
        citySettingsApi.listSessions(),
      ]);
      setProfile(p);
      setFirstName(p.first_name);
      setLastName(p.last_name);
      setSessions(s.sessions);
    } catch {
      // ignore initial load error if unauthenticated in tests
    }
  }, []);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const res = await citySettingsApi.updateProfile({
        first_name: firstName,
        last_name: lastName,
      });
      setNotice({ ok: true, text: res.message });
      await loadAll();
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : 'Failed to update profile.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleStart2FA() {
    setNotice(null);
    try {
      const res = await citySettingsApi.setup2FA();
      setTwofaSetup(res);
      setTotpCode('');
      setBackupCodes(null);
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : 'Failed to start 2FA setup.' });
    }
  }

  async function handleConfirm2FA(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await citySettingsApi.confirm2FA(totpCode);
      setBackupCodes(res.backup_codes);
      setNotice({ ok: true, text: res.message });
      await loadAll();
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : 'Invalid 2FA code.' });
    }
  }

  async function handleDisable2FA(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await citySettingsApi.disable2FA({
        password: disablePassword,
        totp_code: disableCode,
      });
      setDisableOpen(false);
      setDisablePassword('');
      setDisableCode('');
      setNotice({ ok: true, text: res.message });
      await loadAll();
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : 'Failed to disable 2FA.' });
    }
  }

  return (
    <div className="space-y-6">
      {notice ? (
        <div
          className={
            notice.ok
              ? 'rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-400'
              : 'rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive'
          }
        >
          {notice.text}
        </div>
      ) : null}

      <Card className="space-y-4 p-5">
        <div className="flex items-center gap-2">
          <UserCheck className="h-4 w-4 text-primary" />
          <h2 className="text-sm font-semibold text-foreground">City Admin Profile</h2>
        </div>

        {profile ? (
          <div className="grid gap-3 rounded-lg border border-border bg-muted/30 p-3 text-xs sm:grid-cols-3">
            <div>
              <span className="text-muted-foreground">Employee Code:</span>{' '}
              <span className="font-mono font-semibold text-foreground">{profile.employee_code}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Role:</span>{' '}
              <span className="font-semibold text-foreground">{profile.role.name}</span>
            </div>
            <div>
              <span className="text-muted-foreground">City:</span>{' '}
              <span className="font-semibold text-foreground">{profile.city.name}</span>
            </div>
          </div>
        ) : null}

        <form onSubmit={handleSaveProfile} className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="ca-first-name" className="text-xs">First Name *</Label>
            <Input
              id="ca-first-name"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="ca-last-name" className="text-xs">Last Name</Label>
            <Input
              id="ca-last-name"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
            />
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </Card>

      <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            {profile?.twofa_enabled ? (
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
            ) : (
              <ShieldOff className="h-4 w-4 text-muted-foreground" />
            )}
            <h2 className="text-sm font-semibold text-foreground">
              Two-Factor Authentication (2FA): {profile?.twofa_enabled ? 'Enabled' : 'Disabled'}
            </h2>
          </div>
          <p className="text-xs text-muted-foreground">
            Protect your City Admin account with an authenticator app.
          </p>
        </div>
        {profile?.twofa_enabled ? (
          <Button variant="outline" size="sm" onClick={() => setDisableOpen(true)}>
            Disable 2FA
          </Button>
        ) : (
          <Button variant="outline" size="sm" onClick={() => void handleStart2FA()}>
            Enable 2FA
          </Button>
        )}
      </Card>

      <Card className="space-y-4 p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-foreground">
            Active Sessions ({sessions.length})
          </h2>
          <Button
            variant="outline"
            size="sm"
            disabled={sessions.filter((s) => !s.is_current).length === 0}
            onClick={() => {
              void citySettingsApi.logoutAllOtherSessions().then((res) => {
                setNotice({ ok: true, text: res.message });
                void loadAll();
              });
            }}
          >
            <LogOut className="mr-1.5 h-3.5 w-3.5" /> Logout All Others
          </Button>
        </div>

        {sessions.length === 0 ? (
          <p className="text-xs text-muted-foreground">No active sessions.</p>
        ) : (
          <div className="divide-y divide-border rounded-lg border border-border">
            {sessions.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-3 p-3 text-xs">
                <div>
                  <p className="font-medium text-foreground">
                    {s.user_agent ?? 'Web Session'} · {s.ip_address ?? '—'}
                    {s.is_current ? (
                      <span className="ml-2 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-700 dark:text-emerald-400">
                        This device
                      </span>
                    ) : null}
                  </p>
                  <p className="text-muted-foreground">
                    Last active: {new Date(s.last_active_at).toLocaleString('en-IN')}
                  </p>
                </div>
                {!s.is_current ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      void citySettingsApi.revokeSession(s.id).then((res) => {
                        setNotice({ ok: true, text: res.message });
                        void loadAll();
                      });
                    }}
                  >
                    Logout
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Dialog open={Boolean(twofaSetup)} onOpenChange={(o) => !o && setTwofaSetup(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Enable Two-Factor Authentication</DialogTitle>
            <DialogDescription>
              Add this secret key to your authenticator app and enter the 6-digit code.
            </DialogDescription>
          </DialogHeader>
          {backupCodes ? (
            <div className="space-y-3 text-xs">
              <p className="font-medium text-foreground">Save your backup codes:</p>
              <div className="grid grid-cols-2 gap-2 rounded-md border border-border bg-muted/40 p-3 font-mono">
                {backupCodes.map((c) => (
                  <span key={c}>{c}</span>
                ))}
              </div>
              <DialogFooter>
                <Button onClick={() => setTwofaSetup(null)}>Done</Button>
              </DialogFooter>
            </div>
          ) : (
            <form onSubmit={handleConfirm2FA} className="space-y-3">
              <div className="rounded-md border border-border bg-muted/40 p-3 font-mono text-xs break-all">
                Secret: {twofaSetup?.secret}
              </div>
              <div className="space-y-1">
                <Label htmlFor="totp-confirm-code" className="text-xs">6-Digit Code</Label>
                <Input
                  id="totp-confirm-code"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  maxLength={6}
                  required
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setTwofaSetup(null)}>
                  Cancel
                </Button>
                <Button type="submit">Verify &amp; Enable</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={disableOpen} onOpenChange={setDisableOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Disable Two-Factor Authentication</DialogTitle>
            <DialogDescription>Confirm your password and current 2FA code.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleDisable2FA} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="disable-2fa-pwd" className="text-xs">Current Password</Label>
              <Input
                id="disable-2fa-pwd"
                type="password"
                value={disablePassword}
                onChange={(e) => setDisablePassword(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="disable-2fa-code" className="text-xs">2FA Code</Label>
              <Input
                id="disable-2fa-code"
                value={disableCode}
                onChange={(e) => setDisableCode(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDisableOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive">Disable 2FA</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
