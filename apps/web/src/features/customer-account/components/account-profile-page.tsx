'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Loader2, LogOut, Monitor, Smartphone, Tablet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { feedbackModal } from '@/components/common/feedback-modal';
import { ErrorState, LoadingState } from '@/components/common/states';
import { OtpDigitInput } from '@/features/customer-enquiry/components/otp-digit-input';
import { ApiClientError } from '@/lib/api-client';
import {
  changeCustomerEmailSendOtp,
  changeCustomerEmailVerifyOtp,
  customerLogout,
  customerLogoutAll,
  fetchCustomerProfile,
  fetchCustomerSessions,
  revokeCustomerSession,
  updateCustomerProfileApi,
} from '../api/customer-account.api';
import { AccountShell } from './account-shell';

export function AccountProfilePage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const profileQuery = useQuery({
    queryKey: ['customer-account', 'profile'],
    queryFn: fetchCustomerProfile,
  });

  const sessionsQuery = useQuery({
    queryKey: ['customer-account', 'sessions'],
    queryFn: fetchCustomerSessions,
  });

  const [editOpen, setEditOpen] = React.useState(false);
  const [editName, setEditName] = React.useState('');
  const [editMobile, setEditMobile] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [editError, setEditError] = React.useState<string | null>(null);

  const [emailModalOpen, setEmailModalOpen] = React.useState(false);
  const [emailStep, setEmailStep] = React.useState<'input' | 'otp'>('input');
  const [newEmail, setNewEmail] = React.useState('');
  const [emailOtpToken, setEmailOtpToken] = React.useState('');
  const [emailOtpCode, setEmailOtpCode] = React.useState('');
  const [emailSubmitting, setEmailSubmitting] = React.useState(false);
  const [emailError, setEmailError] = React.useState<string | null>(null);

  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);

  const profile = profileQuery.data;
  const sessions = sessionsQuery.data?.sessions ?? [];

  const openEditModal = () => {
    if (!profile) return;
    setEditName(profile.name);
    setEditMobile(profile.mobile ?? '');
    setEditError(null);
    setEditOpen(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditError(null);
    setSaving(true);
    try {
      await updateCustomerProfileApi({
        name: editName.trim() || undefined,
        mobile: editMobile.trim() || undefined,
      });
      await queryClient.invalidateQueries({ queryKey: ['customer-account'] });
      setEditOpen(false);
      setStatusMessage('Profile updated.');
      feedbackModal.success({
        title: 'Profile Updated',
        description: 'Your personal contact information has been saved.',
        badgeLabel: 'Saved',
      });
    } catch (err) {
      setEditError(err instanceof ApiClientError ? err.message : 'Unable to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleEmailSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError(null);
    setEmailSubmitting(true);
    try {
      const res = await changeCustomerEmailSendOtp(newEmail.trim().toLowerCase());
      setEmailOtpToken(res.otp_token);
      setEmailOtpCode('');
      setEmailStep('otp');
    } catch (err) {
      setEmailError(err instanceof ApiClientError ? err.message : 'Unable to send OTP.');
    } finally {
      setEmailSubmitting(false);
    }
  };

  const handleEmailVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError(null);
    setEmailSubmitting(true);
    try {
      const res = await changeCustomerEmailVerifyOtp(emailOtpToken, emailOtpCode);
      await queryClient.invalidateQueries({ queryKey: ['customer-account'] });
      setEmailModalOpen(false);
      setEmailStep('input');
      setNewEmail('');
      setStatusMessage(res.message);
      feedbackModal.success({
        title: 'Email Verified & Updated',
        description: res.message,
        badgeLabel: 'Verified',
      });
    } catch (err) {
      setEmailError(err instanceof ApiClientError ? err.message : 'Invalid or expired OTP.');
    } finally {
      setEmailSubmitting(false);
    }
  };

  const handleRevokeSession = async (sessionId: number) => {
    try {
      await revokeCustomerSession(sessionId);
      await sessionsQuery.refetch();
      setStatusMessage('Session logged out.');
      feedbackModal.success({
        title: 'Session Revoked',
        description: 'The selected device session has been signed out.',
        badgeLabel: 'Logged Out',
      });
    } catch {
      // ignore
    }
  };

  const handleLogoutAll = async () => {
    await customerLogoutAll();
    queryClient.removeQueries({ queryKey: ['customer-account'] });
    router.replace('/');
  };

  const handleLogout = async () => {
    await customerLogout();
    queryClient.removeQueries({ queryKey: ['customer-account'] });
    router.replace('/');
  };

  return (
    <AccountShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Profile &amp; Sessions</h1>
          <p className="text-sm text-muted-foreground">
            Manage your contact information, verified email, and active devices.
          </p>
        </div>

        {statusMessage ? (
          <div className="flex items-center gap-2 rounded-xl bg-emerald-tint px-4 py-3 text-sm font-medium text-emerald-tint-foreground">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {statusMessage}
          </div>
        ) : null}

        {profileQuery.isLoading ? (
          <LoadingState label="Loading profile..." />
        ) : profileQuery.isError || !profile ? (
          <ErrorState onRetry={() => void profileQuery.refetch()} />
        ) : (
          <Card className="overflow-hidden rounded-2xl shadow-card">
            <div className="flex items-center justify-between border-b border-border bg-portal-surface-low px-5 py-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-foreground">
                Personal Info
              </h2>
              <Button type="button" variant="outline" size="sm" onClick={openEditModal}>
                Edit Name / Mobile
              </Button>
            </div>
            <dl className="divide-y divide-border text-sm">
              <div className="grid grid-cols-3 items-center px-5 py-3.5">
                <dt className="text-muted-foreground">Name</dt>
                <dd className="col-span-2 font-semibold text-foreground">{profile.name}</dd>
              </div>
              <div className="grid grid-cols-3 items-center px-5 py-3.5">
                <dt className="text-muted-foreground">Email</dt>
                <dd className="col-span-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-foreground">
                    {profile.email}{' '}
                    {profile.email_verified ? (
                      <span className="ml-1 inline-flex items-center gap-0.5 rounded-full bg-emerald-tint px-2 py-0.5 text-[10px] font-bold text-emerald-tint-foreground">
                        Verified
                      </span>
                    ) : null}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setEmailStep('input');
                      setEmailError(null);
                      setEmailModalOpen(true);
                    }}
                  >
                    Change
                  </Button>
                </dd>
              </div>
              <div className="grid grid-cols-3 items-center px-5 py-3.5">
                <dt className="text-muted-foreground">Mobile</dt>
                <dd className="col-span-2 font-medium tabular-nums text-foreground">
                  {profile.mobile || '—'}
                </dd>
              </div>
              <div className="grid grid-cols-3 items-center px-5 py-3.5">
                <dt className="text-muted-foreground">City</dt>
                <dd className="col-span-2 text-foreground">{profile.city?.name || '—'}</dd>
              </div>
              <div className="grid grid-cols-3 items-center px-5 py-3.5">
                <dt className="text-muted-foreground">Member Since</dt>
                <dd className="col-span-2 text-foreground">
                  {new Date(profile.created_at).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </dd>
              </div>
            </dl>
          </Card>
        )}

        {/* Active Sessions */}
        <Card className="overflow-hidden rounded-2xl shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-portal-surface-low px-5 py-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-foreground">
              Active Sessions ({sessions.length})
            </h2>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="text-destructive hover:text-destructive"
              onClick={() => void handleLogoutAll()}
            >
              Logout All
            </Button>
          </div>
          <div className="divide-y divide-border">
            {sessions.map((s) => {
              const Icon =
                s.device_type === 'mobile'
                  ? Smartphone
                  : s.device_type === 'tablet'
                    ? Tablet
                    : Monitor;
              return (
                <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-sm">
                  <div className="flex items-center gap-3">
                    <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <div>
                      <p className="font-medium text-foreground">
                        {s.is_current ? 'This device' : `${s.device_type.toUpperCase()} session`}
                        {s.ip_address ? ` · ${s.ip_address}` : ''}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Started{' '}
                        {new Date(s.created_at).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </p>
                    </div>
                  </div>
                  {s.is_current ? (
                    <span className="rounded-full bg-emerald-tint px-2.5 py-0.5 text-[11px] font-bold text-emerald-tint-foreground">
                      Current
                    </span>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => void handleRevokeSession(s.id)}
                    >
                      Logout
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </Card>

        <div className="flex justify-end">
          <Button type="button" variant="outline" onClick={() => void handleLogout()}>
            <LogOut className="h-4 w-4" />
            Logout
          </Button>
        </div>
      </div>

      {/* Edit Profile Modal */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-md rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle>Edit Profile</DialogTitle>
            <DialogDescription>Email is updated separately using OTP verification.</DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="prof-name">Name *</Label>
              <Input
                id="prof-name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prof-mobile">Mobile (10 digits) *</Label>
              <Input
                id="prof-mobile"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                pattern="[6-9][0-9]{9}"
                value={editMobile}
                onChange={(e) => setEditMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                required
              />
            </div>
            {editError ? <p className="text-xs font-medium text-destructive">{editError}</p> : null}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Save Changes
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Change Email OTP Modal */}
      <Dialog open={emailModalOpen} onOpenChange={setEmailModalOpen}>
        <DialogContent className="max-w-md rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle>Change Email</DialogTitle>
            <DialogDescription>
              {emailStep === 'input'
                ? `Current email: ${profile?.email}`
                : `Enter the 6-digit OTP sent to ${newEmail}.`}
            </DialogDescription>
          </DialogHeader>
          {emailStep === 'input' ? (
            <form onSubmit={(e) => void handleEmailSendOtp(e)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="new-email">New Email *</Label>
                <Input
                  id="new-email"
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="new.email@example.com"
                  required
                />
              </div>
              {emailError ? <p className="text-xs font-medium text-destructive">{emailError}</p> : null}
              <Button type="submit" className="w-full" disabled={emailSubmitting}>
                {emailSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Send OTP
              </Button>
            </form>
          ) : (
            <form onSubmit={(e) => void handleEmailVerifyOtp(e)} className="space-y-4">
              <OtpDigitInput
                value={emailOtpCode}
                onChange={setEmailOtpCode}
                disabled={emailSubmitting}
                hasError={Boolean(emailError)}
              />
              {emailError ? (
                <p className="text-center text-xs font-medium text-destructive">{emailError}</p>
              ) : null}
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => setEmailStep('input')}>
                  Back
                </Button>
                <Button
                  type="submit"
                  className="flex-1"
                  disabled={emailSubmitting || emailOtpCode.length < 6}
                >
                  {emailSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Verify &amp; Change
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </AccountShell>
  );
}
