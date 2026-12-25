'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  Bell,
  Check,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  Loader2,
  Lock,
  LogOut,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { Pagination } from '@/components/common/pagination';
import { SearchInput } from '@/components/common/search-input';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { feedbackModal } from '@/components/common/feedback-modal';
import { ApiClientError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import {
  ccmAccountApi,
  type CrmAccountApi,
} from '../api/cc-manager-account.api';
import { formatIstTimestamp, formatRelativeTime } from '../utils/cc-manager-dashboard.utils';
import { CrmShell, type CrmNavItem } from './crm-shell';

export interface CrmAccountPageConfig {
  workspaceTag: string;
  roleLabel: string;
  allowedRoles: readonly string[];
  navItems: CrmNavItem[];
  api: CrmAccountApi;
  queryKeyPrefix: string;
  loginHistoryHref: string;
  defaultManagerLabel: string;
  notificationCategories?: Array<{ value: string; label: string }>;
}

const DEFAULT_CCM_ACCOUNT_PAGE_CONFIG: CrmAccountPageConfig = {
  workspaceTag: 'CC Mgr',
  roleLabel: 'CC Manager',
  allowedRoles: ['call_center_manager'],
  navItems: [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, href: '/crm/call-center-manager' },
    { id: 'leads', label: 'Leads Queue', icon: ListChecks, href: '/crm/cc-manager/leads' },
    { id: 'team', label: 'Team Management', icon: Users, href: '/crm/cc-manager/team' },
    { id: 'reports', label: 'Reports Center', icon: BarChart3, href: '/crm/cc-manager/reports' },
    { id: 'account', label: 'My Account', icon: User, href: '/crm/cc-manager/account' },
  ],
  api: ccmAccountApi,
  queryKeyPrefix: 'ccm-account',
  loginHistoryHref: '/crm/cc-manager/account/login-history',
  defaultManagerLabel: 'City Admin',
};

type TabId = 'profile' | 'security' | 'notifications';

function showErr(err: unknown, fallback: string, code: string) {
  feedbackModal.error({
    title: 'Action Failed',
    description: err instanceof ApiClientError ? err.message : fallback,
    referenceCode: err instanceof ApiClientError ? err.code : code,
  });
}

export function CcManagerAccountPage({
  config = DEFAULT_CCM_ACCOUNT_PAGE_CONFIG,
}: {
  config?: CrmAccountPageConfig;
}) {
  const api = config.api;
  const qk = config.queryKeyPrefix;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const tabParam = searchParams.get('tab');
  const activeTab: TabId =
    tabParam === 'security' || tabParam === 'notifications' ? tabParam : 'profile';

  const setTab = (next: TabId) => {
    const qs = new URLSearchParams(searchParams.toString());
    qs.set('tab', next);
    router.replace(`${pathname}?${qs.toString()}`, { scroll: false });
  };

  // Queries
  const profileQuery = useQuery({ queryKey: [qk, 'profile'], queryFn: api.fetchProfile });
  const securityQuery = useQuery({
    queryKey: [qk, 'security'],
    queryFn: api.fetchSecurityOverview,
    enabled: activeTab === 'security',
  });
  const sessionsQuery = useQuery({
    queryKey: [qk, 'sessions'],
    queryFn: api.fetchSessions,
    enabled: activeTab === 'security',
  });
  const loginHistoryQuery = useQuery({
    queryKey: [qk, 'login-history-recent'],
    queryFn: () => api.fetchLoginHistory({ page: 1, limit: 5 }),
    enabled: activeTab === 'security',
  });

  // Notifications state
  const [notifSearch, setNotifSearch] = React.useState('');
  const [notifCategory, setNotifCategory] = React.useState('all');
  const [notifRead, setNotifRead] = React.useState('all');
  const [notifPage, setNotifPage] = React.useState(1);

  const notifsQuery = useQuery({
    queryKey: [qk, 'notifications', notifSearch, notifCategory, notifRead, notifPage],
    queryFn: () =>
      api.fetchNotifications({
        search: notifSearch.trim() || undefined,
        category: notifCategory,
        read_status: notifRead,
        page: notifPage,
        limit: 20,
      }),
    enabled: activeTab === 'notifications',
  });

  // Modals state
  const [editNameOpen, setEditNameOpen] = React.useState(false);
  const [firstName, setFirstName] = React.useState('');
  const [lastName, setLastName] = React.useState('');

  const [emailModalOpen, setEmailModalOpen] = React.useState(false);
  const [emailStep, setEmailStep] = React.useState<1 | 2>(1);
  const [newEmail, setNewEmail] = React.useState('');
  const [emailOtp, setEmailOtp] = React.useState('');

  const [mobileModalOpen, setMobileModalOpen] = React.useState(false);
  const [mobileStep, setMobileStep] = React.useState<1 | 2>(1);
  const [newMobile, setNewMobile] = React.useState('');
  const [mobileOtp, setMobileOtp] = React.useState('');

  const [pwdOpen, setPwdOpen] = React.useState(false);
  const [curPwd, setCurPwd] = React.useState('');
  const [newPwd, setNewPwd] = React.useState('');
  const [cnfPwd, setCnfPwd] = React.useState('');

  const [setup2faOpen, setSetup2faOpen] = React.useState(false);
  const [twofaSecret, setTwofaSecret] = React.useState<{ manual_entry_key: string; qr_code_url: string } | null>(null);
  const [totpCode, setTotpCode] = React.useState('');
  const [backupCodes, setBackupCodes] = React.useState<string[] | null>(null);
  const [savedBackupCheck, setSavedBackupCheck] = React.useState(false);

  const [disable2faOpen, setDisable2faOpen] = React.useState(false);
  const [disablePwd, setDisablePwd] = React.useState('');
  const [disableCode, setDisableCode] = React.useState('');

  const [regenOpen, setRegenOpen] = React.useState(false);
  const [regenPwd, setRegenPwd] = React.useState('');

  const [busy, setBusy] = React.useState(false);

  const profile = profileQuery.data;
  const security = securityQuery.data;

  const pwdChecks = {
    len: newPwd.length >= (security?.password_policy.min_length ?? 8),
    upper: /[A-Z]/.test(newPwd),
    lower: /[a-z]/.test(newPwd),
    num: /\d/.test(newPwd),
    spec: /[^A-Za-z0-9]/.test(newPwd),
  };
  const pwdAllOk = Object.values(pwdChecks).every(Boolean) && newPwd === cnfPwd && Boolean(curPwd);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.updateBasicProfile({ first_name: firstName.trim(), last_name: lastName.trim() });
      await queryClient.invalidateQueries({ queryKey: [qk, 'profile'] });
      await queryClient.invalidateQueries({ queryKey: ['crm-workspace', 'me'] });
      setEditNameOpen(false);
      feedbackModal.success({ title: 'Profile Updated', description: 'Your name has been saved.' });
    } catch (err) {
      showErr(err, 'Unable to update profile.', 'ERR_CCM_PROFILE');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.sendEmailOtp(newEmail.trim());
      setEmailStep(2);
      feedbackModal.success({ title: 'OTP Sent', description: res.message });
    } catch (err) {
      showErr(err, 'Unable to send OTP.', 'ERR_CCM_EMAIL_OTP');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.verifyEmailOtp({ new_email: newEmail.trim(), otp: emailOtp.trim() });
      await queryClient.invalidateQueries({ queryKey: [qk, 'profile'] });
      setEmailModalOpen(false);
      feedbackModal.success({ title: 'Email Updated', description: res.message });
    } catch (err) {
      showErr(err, 'Invalid or expired OTP.', 'ERR_CCM_EMAIL_VERIFY');
    } finally {
      setBusy(false);
    }
  };

  const handleMobileSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.sendMobileOtp(newMobile.trim());
      setMobileStep(2);
      feedbackModal.success({ title: 'OTP Sent', description: res.message });
    } catch (err) {
      showErr(err, 'Unable to send OTP.', 'ERR_CCM_MOBILE_OTP');
    } finally {
      setBusy(false);
    }
  };

  const handleMobileVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.verifyMobileOtp({ new_mobile: newMobile.trim(), otp: mobileOtp.trim() });
      await queryClient.invalidateQueries({ queryKey: [qk, 'profile'] });
      setMobileModalOpen(false);
      feedbackModal.success({ title: 'Mobile Updated', description: res.message });
    } catch (err) {
      showErr(err, 'Invalid or expired OTP.', 'ERR_CCM_MOBILE_VERIFY');
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.changePassword({
        current_password: curPwd,
        new_password: newPwd,
        confirm_password: cnfPwd,
      });
      await queryClient.invalidateQueries({ queryKey: [qk] });
      setPwdOpen(false);
      setCurPwd('');
      setNewPwd('');
      setCnfPwd('');
      feedbackModal.success({ title: 'Password Changed', description: res.message });
    } catch (err) {
      showErr(err, 'Unable to change password.', 'ERR_CCM_PASSWORD');
    } finally {
      setBusy(false);
    }
  };

  const handleStart2fa = async () => {
    setBusy(true);
    try {
      const res = await api.setup2fa();
      setTwofaSecret({ manual_entry_key: res.manual_entry_key, qr_code_url: res.qr_code_url });
      setTotpCode('');
      setBackupCodes(null);
      setSavedBackupCheck(false);
      setSetup2faOpen(true);
    } catch (err) {
      showErr(err, 'Unable to initialize 2FA.', 'ERR_CCM_2FA_SETUP');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.confirm2fa(totpCode.trim());
      setBackupCodes(res.backup_codes);
      await queryClient.invalidateQueries({ queryKey: [qk, 'security'] });
      await queryClient.invalidateQueries({ queryKey: [qk, 'profile'] });
    } catch (err) {
      showErr(err, 'Invalid authenticator code.', 'ERR_CCM_2FA_CONFIRM');
    } finally {
      setBusy(false);
    }
  };

  const handleDisable2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.disable2fa({ password: disablePwd, code: disableCode.trim() });
      await queryClient.invalidateQueries({ queryKey: [qk, 'security'] });
      await queryClient.invalidateQueries({ queryKey: [qk, 'profile'] });
      setDisable2faOpen(false);
      setDisablePwd('');
      setDisableCode('');
      feedbackModal.success({ title: '2FA Disabled', description: res.message });
    } catch (err) {
      showErr(err, 'Unable to disable 2FA.', 'ERR_CCM_2FA_DISABLE');
    } finally {
      setBusy(false);
    }
  };

  const handleRegenBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.regenerateBackupCodes(regenPwd);
      setRegenOpen(false);
      setRegenPwd('');
      setBackupCodes(res.backup_codes);
      setSavedBackupCheck(false);
      setTwofaSecret(null);
      setSetup2faOpen(true);
      await queryClient.invalidateQueries({ queryKey: [qk, 'security'] });
    } catch (err) {
      showErr(err, 'Unable to regenerate backup codes.', 'ERR_CCM_BACKUP');
    } finally {
      setBusy(false);
    }
  };

  return (
    <CrmShell
      workspaceTag={config.workspaceTag}
      roleLabel={config.roleLabel}
      allowedRoles={config.allowedRoles}
      navItems={config.navItems}
      activeNavId="account"
      headerTitle={
        profile ? `My Account · ${profile.first_name} ${profile.last_name}`.trim() : 'My Account'
      }
      headerBadge={
        profile ? (
          <span className="rounded-full bg-gold-tint px-2.5 py-0.5 font-mono text-[11px] font-bold text-gold-tint-foreground">
            {profile.employee_code}
          </span>
        ) : null
      }
    >
      {() => (
        <div className="space-y-5">
          {/* Tabs */}
          <div className="flex flex-wrap gap-2 border-b border-border pb-2">
            {(
              [
                { id: 'profile', label: 'Profile', icon: User },
                { id: 'security', label: 'Security', icon: ShieldCheck },
                { id: 'notifications', label: 'Notifications', icon: Bell },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors',
                    active
                      ? 'border border-gold/40 bg-gold-tint text-gold-tint-foreground'
                      : 'border border-transparent text-muted-foreground hover:bg-card hover:text-foreground',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* PROFILE TAB */}
          {activeTab === 'profile' ? (
            profileQuery.isLoading ? (
              <LoadingState label="Loading profile..." />
            ) : profileQuery.isError || !profile ? (
              <ErrorState onRetry={() => void profileQuery.refetch()} />
            ) : (
              <Card className="border-border bg-card shadow-card">
                <CardContent className="space-y-4 p-5">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {[
                      { label: 'Employee Code', value: profile.employee_code, locked: true },
                      { label: 'Role', value: profile.role.name, locked: true },
                      {
                        label: 'City',
                        value: profile.city
                          ? `${profile.city.name}${profile.city.state_code ? ` (${profile.city.state_code})` : ''}`
                          : '—',
                        locked: true,
                      },
                      {
                        label: 'Manager',
                        value: profile.manager
                          ? `${profile.manager.name} (${profile.manager.role})`
                          : config.defaultManagerLabel,
                        locked: true,
                      },
                      {
                        label: 'Last Login',
                        value: profile.last_login_at
                          ? formatIstTimestamp(profile.last_login_at)
                          : 'Never',
                        locked: false,
                      },
                      { label: 'Joined', value: formatIstTimestamp(profile.joined_at), locked: false },
                    ].map((f) => (
                      <div key={f.label} className="rounded-lg bg-portal-surface-low p-3 text-xs">
                        <p className="flex items-center gap-1 font-bold uppercase text-muted-foreground">
                          {f.label}
                          {f.locked ? <Lock className="h-3 w-3 text-gold-bronze" /> : null}
                        </p>
                        <p className="mt-1 text-sm font-semibold text-foreground">{f.value}</p>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2.5 border-t border-border pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background px-4 py-3 text-sm">
                      <div>
                        <p className="text-[11px] font-bold uppercase text-muted-foreground">Name</p>
                        <p className="font-semibold text-foreground">
                          {profile.first_name} {profile.last_name}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setFirstName(profile.first_name);
                          setLastName(profile.last_name);
                          setEditNameOpen(true);
                        }}
                        className="h-8 text-xs"
                      >
                        Edit Name
                      </Button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background px-4 py-3 text-sm">
                      <div>
                        <p className="text-[11px] font-bold uppercase text-muted-foreground">Email</p>
                        <p className="flex items-center gap-2 font-semibold text-foreground">
                          {profile.email}
                          <span
                            className={cn(
                              'rounded-full px-2 py-0.5 text-[10px] font-bold',
                              profile.email_verified
                                ? 'bg-emerald-tint text-emerald-tint-foreground'
                                : 'bg-gold-tint text-gold-tint-foreground',
                            )}
                          >
                            {profile.email_verified ? 'Verified' : 'Unverified'}
                          </span>
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setNewEmail('');
                          setEmailOtp('');
                          setEmailStep(1);
                          setEmailModalOpen(true);
                        }}
                        className="h-8 text-xs"
                      >
                        Change Email
                      </Button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background px-4 py-3 text-sm">
                      <div>
                        <p className="text-[11px] font-bold uppercase text-muted-foreground">Mobile</p>
                        <p className="flex items-center gap-2 font-semibold text-foreground">
                          {profile.mobile ?? 'Not set'}
                          {profile.mobile ? (
                            <span
                              className={cn(
                                'rounded-full px-2 py-0.5 text-[10px] font-bold',
                                profile.mobile_verified
                                  ? 'bg-emerald-tint text-emerald-tint-foreground'
                                  : 'bg-gold-tint text-gold-tint-foreground',
                              )}
                            >
                              {profile.mobile_verified ? 'Verified' : 'Unverified'}
                            </span>
                          ) : null}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setNewMobile('');
                          setMobileOtp('');
                          setMobileStep(1);
                          setMobileModalOpen(true);
                        }}
                        className="h-8 text-xs"
                      >
                        Change Mobile
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          ) : null}

          {/* SECURITY TAB */}
          {activeTab === 'security' ? (
            securityQuery.isLoading ? (
              <LoadingState label="Loading security overview..." />
            ) : securityQuery.isError || !security ? (
              <ErrorState onRetry={() => void securityQuery.refetch()} />
            ) : (
              <div className="space-y-5">
                <Card className="border-border bg-card shadow-card">
                  <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
                    <div>
                      <p className="text-[11px] font-bold uppercase text-muted-foreground">Password</p>
                      <p className="mt-1 text-sm text-foreground">
                        {security.password.last_changed_at
                          ? `Last changed ${formatIstTimestamp(security.password.last_changed_at)} (${security.password.days_since_change ?? 0}d ago)`
                          : 'Password change date not recorded.'}
                      </p>
                    </div>
                    <Button type="button" size="sm" onClick={() => setPwdOpen(true)} className="h-9 gap-1.5 text-xs">
                      <KeyRound className="h-3.5 w-3.5" /> Change Password
                    </Button>
                  </CardContent>
                </Card>

                <Card className="border-border bg-card shadow-card">
                  <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
                    <div>
                      <p className="text-[11px] font-bold uppercase text-muted-foreground">
                        Two-Factor Authentication (Optional)
                      </p>
                      <p className="mt-1 text-sm font-semibold text-foreground">
                        {security.twofa.enabled
                          ? `Enabled · Backup codes remaining: ${security.twofa.backup_codes_remaining}/10`
                          : 'Not Enabled'}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {security.twofa.enabled ? (
                        <>
                          <Button type="button" variant="outline" size="sm" onClick={() => setRegenOpen(true)} className="h-9 text-xs">
                            Regenerate Backup Codes
                          </Button>
                          {security.twofa.can_disable ? (
                            <Button type="button" variant="outline" size="sm" onClick={() => setDisable2faOpen(true)} className="h-9 border-destructive/40 text-xs text-destructive">
                              Disable 2FA
                            </Button>
                          ) : null}
                        </>
                      ) : (
                        <Button type="button" size="sm" onClick={() => void handleStart2fa()} disabled={busy} className="h-9 text-xs">
                          Enable 2FA
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-border bg-card shadow-card">
                  <CardContent className="space-y-3 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-base font-bold text-foreground">
                        Active Sessions ({sessionsQuery.data?.total ?? 0})
                      </h3>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={async () => {
                          try {
                            const res = await api.logoutAllSessions();
                            await queryClient.invalidateQueries({ queryKey: [qk, 'sessions'] });
                            feedbackModal.success({ title: 'Sessions Logged Out', description: res.message });
                          } catch (err) {
                            showErr(err, 'Unable to logout other sessions.', 'ERR_CCM_LOGOUT_ALL');
                          }
                        }}
                        className="h-8 gap-1.5 text-xs"
                      >
                        <LogOut className="h-3.5 w-3.5" /> Logout All Other
                      </Button>
                    </div>
                    {(sessionsQuery.data?.sessions.length ?? 0) === 0 ? (
                      <p className="text-xs text-muted-foreground">No active session records found.</p>
                    ) : (
                      <div className="space-y-2">
                        {sessionsQuery.data!.sessions.map((s) => (
                          <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background px-4 py-3 text-xs">
                            <div>
                              <p className="font-semibold text-foreground">
                                {s.is_current ? 'Current Session · ' : ''}
                                {s.user_agent}
                              </p>
                              <p className="text-muted-foreground">
                                IP: {s.ip_address ?? '—'} · Started: {formatIstTimestamp(s.created_at)}
                              </p>
                            </div>
                            {s.actions_available.can_logout ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={async () => {
                                  try {
                                    await api.logoutSession(s.id);
                                    await queryClient.invalidateQueries({ queryKey: [qk, 'sessions'] });
                                    feedbackModal.success({ title: 'Session Logged Out', description: 'Session revoked.' });
                                  } catch (err) {
                                    showErr(err, 'Unable to logout session.', 'ERR_CCM_LOGOUT');
                                  }
                                }}
                                className="h-7 text-xs"
                              >
                                Logout
                              </Button>
                            ) : (
                              <span className="rounded-full bg-emerald-tint px-2 py-0.5 text-[10px] font-bold text-emerald-tint-foreground">
                                Current
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className="border-border bg-card shadow-card">
                  <CardContent className="space-y-3 p-5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-bold text-foreground">Recent Login History</h3>
                      <Link
                        href={config.loginHistoryHref}
                        className="text-xs font-semibold text-gold-bronze hover:underline"
                      >
                        View All →
                      </Link>
                    </div>
                    {(loginHistoryQuery.data?.data.length ?? 0) === 0 ? (
                      <p className="py-4 text-center text-xs text-muted-foreground">
                        No login attempts recorded yet
                      </p>
                    ) : (
                      <div className="divide-y divide-border rounded-lg border border-border">
                        {loginHistoryQuery.data!.data.map((lh) => (
                          <div key={lh.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
                            <span className="text-foreground">
                              {formatIstTimestamp(lh.created_at)} · {lh.ip_address ?? '—'}
                              {lh.failure_reason ? ` (${lh.failure_reason})` : ''}
                            </span>
                            <span
                              className={cn(
                                'rounded-full px-2 py-0.5 text-[10px] font-bold capitalize',
                                lh.status === 'success'
                                  ? 'bg-emerald-tint text-emerald-tint-foreground'
                                  : 'bg-destructive/10 text-destructive',
                              )}
                            >
                              {lh.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            )
          ) : null}

          {/* NOTIFICATIONS TAB */}
          {activeTab === 'notifications' ? (
            <div className="space-y-4">
              <Card className="border-border bg-card shadow-card">
                <CardContent className="flex flex-wrap items-center gap-2.5 p-4">
                  <div className="min-w-[200px] flex-1">
                    <SearchInput
                      value={notifSearch}
                      onChange={(v) => { setNotifSearch(v); setNotifPage(1); }}
                      placeholder="Search notifications..."
                    />
                  </div>
                  <div className="w-36">
                    <StaticDropdown
                      options={[
                        { value: 'all', label: 'All Categories' },
                        ...(config.notificationCategories ?? [
                          { value: 'leads', label: 'Leads' },
                          { value: 'followups', label: 'Follow-ups' },
                          { value: 'account', label: 'Account' },
                        ]),
                      ]}
                      value={notifCategory}
                      onChange={(v) => { if (typeof v === 'string') { setNotifCategory(v); setNotifPage(1); } }}
                      searchable={false}
                      clearable={false}
                      className="h-9 bg-background text-xs"
                    />
                  </div>
                  <div className="w-32">
                    <StaticDropdown
                      options={[
                        { value: 'all', label: 'All Status' },
                        { value: 'unread', label: 'Unread' },
                        { value: 'read', label: 'Read' },
                      ]}
                      value={notifRead}
                      onChange={(v) => { if (typeof v === 'string') { setNotifRead(v); setNotifPage(1); } }}
                      searchable={false}
                      clearable={false}
                      className="h-9 bg-background text-xs"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      const res = await api.markAllNotificationsRead();
                      await queryClient.invalidateQueries({ queryKey: [qk] });
                      feedbackModal.success({ title: 'Done', description: res.message });
                    }}
                    className="h-9 text-xs"
                  >
                    Mark All Read
                  </Button>
                </CardContent>
              </Card>

              <Card className="border-border bg-card shadow-card">
                <CardContent className="p-0">
                  {notifsQuery.isLoading ? (
                    <div className="p-6"><LoadingState label="Loading notifications..." /></div>
                  ) : notifsQuery.isError ? (
                    <div className="p-6"><ErrorState onRetry={() => void notifsQuery.refetch()} /></div>
                  ) : (notifsQuery.data?.data.length ?? 0) === 0 ? (
                    <div className="p-8"><EmptyState title="No notifications yet" description="Team lead and security notifications will appear here." /></div>
                  ) : (
                    <>
                      <ul className="divide-y divide-border">
                        {notifsQuery.data!.data.map((n) => (
                          <li
                            key={n.id}
                            className={cn(
                              'flex flex-wrap items-start justify-between gap-3 px-5 py-4 text-xs',
                              !n.is_read && 'bg-gold-tint/25',
                            )}
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center gap-2">
                                <span className={cn('h-2 w-2 rounded-full', n.is_read ? 'bg-border' : 'bg-gold')} />
                                <span className="font-semibold text-foreground">{n.title}</span>
                                <span className="rounded bg-portal-surface-low px-1.5 py-0.5 text-[10px] text-muted-foreground">
                                  {n.type_display}
                                </span>
                              </div>
                              <p className="text-muted-foreground">{n.message}</p>
                              <p className="font-mono text-[10px] text-muted-foreground">
                                {formatRelativeTime(n.created_at)}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 text-xs"
                                onClick={async () => {
                                  if (n.is_read) await api.markNotificationUnread(n.id);
                                  else await api.markNotificationRead(n.id);
                                  await queryClient.invalidateQueries({ queryKey: [qk] });
                                }}
                              >
                                {n.is_read ? 'Mark Unread' : 'Mark Read'}
                              </Button>
                              {n.reference_type === 'lead' ? (
                                <Button
                                  asChild
                                  variant="outline"
                                  size="sm"
                                  className="h-7 text-xs"
                                  onClick={() => {
                                    if (!n.is_read) {
                                      void api.markNotificationRead(n.id).then(() =>
                                        queryClient.invalidateQueries({ queryKey: [qk] }),
                                      );
                                    }
                                  }}
                                >
                                  <Link href={n.link}>View Lead</Link>
                                </Button>
                              ) : null}
                            </div>
                          </li>
                        ))}
                      </ul>
                      <div className="border-t border-border p-4">
                        <Pagination
                          page={notifsQuery.data!.pagination.current_page}
                          totalPages={notifsQuery.data!.pagination.total_pages}
                          total={notifsQuery.data!.pagination.total}
                          onPageChange={setNotifPage}
                        />
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            </div>
          ) : null}

          {/* Modals */}
          <Dialog open={editNameOpen} onOpenChange={setEditNameOpen}>
            <DialogContent className="max-w-sm rounded-2xl p-6">
              <DialogHeader><DialogTitle>Edit Name</DialogTitle></DialogHeader>
              <form onSubmit={(e) => void handleSaveName(e)} className="space-y-3">
                <div className="space-y-1">
                  <Label>First Name *</Label>
                  <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} required minLength={2} />
                </div>
                <div className="space-y-1">
                  <Label>Last Name</Label>
                  <Input value={lastName} onChange={(e) => setLastName(e.target.value)} />
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setEditNameOpen(false)}>Cancel</Button>
                  <Button type="submit" disabled={busy}>
                    {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null} Save
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog open={emailModalOpen} onOpenChange={setEmailModalOpen}>
            <DialogContent className="max-w-sm rounded-2xl p-6">
              <DialogHeader>
                <DialogTitle>{emailStep === 1 ? 'Change Email' : 'Verify Email OTP'}</DialogTitle>
                <DialogDescription>
                  {emailStep === 1 ? `Current: ${profile?.email ?? ''}` : `OTP sent to ${newEmail}`}
                </DialogDescription>
              </DialogHeader>
              {emailStep === 1 ? (
                <form onSubmit={(e) => void handleEmailSend(e)} className="space-y-3">
                  <Input type="email" required value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="new@company.com" />
                  <Button type="submit" className="w-full" disabled={busy}>Send OTP</Button>
                </form>
              ) : (
                <form onSubmit={(e) => void handleEmailVerify(e)} className="space-y-3">
                  <Input required maxLength={6} value={emailOtp} onChange={(e) => setEmailOtp(e.target.value)} placeholder="6-digit OTP" />
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" onClick={() => setEmailStep(1)} className="flex-1">Back</Button>
                    <Button type="submit" className="flex-1" disabled={busy || emailOtp.length !== 6}>Verify &amp; Change</Button>
                  </div>
                </form>
              )}
            </DialogContent>
          </Dialog>

          <Dialog open={mobileModalOpen} onOpenChange={setMobileModalOpen}>
            <DialogContent className="max-w-sm rounded-2xl p-6">
              <DialogHeader>
                <DialogTitle>{mobileStep === 1 ? 'Change Mobile' : 'Verify OTP (sent to email)'}</DialogTitle>
                <DialogDescription>
                  {mobileStep === 1 ? 'Enter a valid 10-digit Indian mobile number.' : `Enter the OTP sent to ${profile?.email ?? 'your email'}`}
                </DialogDescription>
              </DialogHeader>
              {mobileStep === 1 ? (
                <form onSubmit={(e) => void handleMobileSend(e)} className="space-y-3">
                  <Input required maxLength={10} value={newMobile} onChange={(e) => setNewMobile(e.target.value)} placeholder="9876543210" />
                  <Button type="submit" className="w-full" disabled={busy}>Send OTP</Button>
                </form>
              ) : (
                <form onSubmit={(e) => void handleMobileVerify(e)} className="space-y-3">
                  <Input required maxLength={6} value={mobileOtp} onChange={(e) => setMobileOtp(e.target.value)} placeholder="6-digit OTP" />
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" onClick={() => setMobileStep(1)} className="flex-1">Back</Button>
                    <Button type="submit" className="flex-1" disabled={busy || mobileOtp.length !== 6}>Verify &amp; Change</Button>
                  </div>
                </form>
              )}
            </DialogContent>
          </Dialog>

          <Dialog open={pwdOpen} onOpenChange={setPwdOpen}>
            <DialogContent className="max-w-md rounded-2xl p-6">
              <DialogHeader>
                <DialogTitle>Change Password</DialogTitle>
                <DialogDescription>Other active sessions will be logged out automatically.</DialogDescription>
              </DialogHeader>
              <form onSubmit={(e) => void handleChangePassword(e)} className="space-y-3">
                <Input type="password" required value={curPwd} onChange={(e) => setCurPwd(e.target.value)} placeholder="Current password" />
                <Input type="password" required value={newPwd} onChange={(e) => setNewPwd(e.target.value)} placeholder="New password" />
                <Input type="password" required value={cnfPwd} onChange={(e) => setCnfPwd(e.target.value)} placeholder="Confirm new password" />
                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  {[
                    [pwdChecks.len, `${security?.password_policy.min_length ?? 8}+ characters`],
                    [pwdChecks.upper, '1 uppercase'],
                    [pwdChecks.lower, '1 lowercase'],
                    [pwdChecks.num, '1 number'],
                    [pwdChecks.spec, '1 special char'],
                  ].map(([ok, lbl]) => (
                    <span key={String(lbl)} className={cn('inline-flex items-center gap-1', ok ? 'text-emerald-verified' : 'text-muted-foreground')}>
                      <Check className="h-3 w-3" /> {String(lbl)}
                    </span>
                  ))}
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setPwdOpen(false)}>Cancel</Button>
                  <Button type="submit" disabled={busy || !pwdAllOk}>Change Password</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog open={setup2faOpen} onOpenChange={setSetup2faOpen}>
            <DialogContent className="max-w-md rounded-2xl p-6">
              <DialogHeader>
                <DialogTitle>{backupCodes ? 'Save Your Backup Codes' : 'Enable Two-Factor Authentication'}</DialogTitle>
                <DialogDescription>
                  {backupCodes
                    ? 'These 10 codes are shown only once. Store them safely.'
                    : 'Enter this key in Google Authenticator / Authy, then verify the 6-digit code.'}
                </DialogDescription>
              </DialogHeader>
              {backupCodes ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-portal-surface-low p-3 font-mono text-xs">
                    {backupCodes.map((c) => <span key={c}>{c}</span>)}
                  </div>
                  <label className="flex items-center gap-2 text-xs text-foreground">
                    <input type="checkbox" checked={savedBackupCheck} onChange={(e) => setSavedBackupCheck(e.target.checked)} className="accent-gold" />
                    I have saved these backup codes securely.
                  </label>
                  <Button type="button" className="w-full" disabled={!savedBackupCheck} onClick={() => setSetup2faOpen(false)}>
                    Done
                  </Button>
                </div>
              ) : (
                <form onSubmit={(e) => void handleConfirm2fa(e)} className="space-y-3">
                  <div className="rounded-lg bg-portal-surface-low p-3 text-center">
                    <p className="text-[10px] uppercase text-muted-foreground">Manual Entry Key</p>
                    <p className="mt-1 break-all font-mono text-sm font-bold text-foreground">
                      {twofaSecret?.manual_entry_key}
                    </p>
                  </div>
                  <Input required maxLength={6} value={totpCode} onChange={(e) => setTotpCode(e.target.value)} placeholder="6-digit authenticator code" />
                  <Button type="submit" className="w-full" disabled={busy || totpCode.length !== 6}>
                    Verify &amp; Enable 2FA
                  </Button>
                </form>
              )}
            </DialogContent>
          </Dialog>

          <Dialog open={disable2faOpen} onOpenChange={setDisable2faOpen}>
            <DialogContent className="max-w-sm rounded-2xl p-6">
              <DialogHeader><DialogTitle>Disable 2FA</DialogTitle></DialogHeader>
              <form onSubmit={(e) => void handleDisable2fa(e)} className="space-y-3">
                <Input type="password" required value={disablePwd} onChange={(e) => setDisablePwd(e.target.value)} placeholder="Current password" />
                <Input required value={disableCode} onChange={(e) => setDisableCode(e.target.value)} placeholder="6-digit code or backup code" />
                <Button type="submit" variant="destructive" className="w-full" disabled={busy}>Disable 2FA</Button>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog open={regenOpen} onOpenChange={setRegenOpen}>
            <DialogContent className="max-w-sm rounded-2xl p-6">
              <DialogHeader><DialogTitle>Regenerate Backup Codes</DialogTitle></DialogHeader>
              <form onSubmit={(e) => void handleRegenBackup(e)} className="space-y-3">
                <Input type="password" required value={regenPwd} onChange={(e) => setRegenPwd(e.target.value)} placeholder="Current password" />
                <Button type="submit" className="w-full" disabled={busy}>Regenerate</Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      )}
    </CrmShell>
  );
}
