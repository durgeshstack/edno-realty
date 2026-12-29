'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Lock,
  MapPin,
  Pencil,
  ShieldCheck,
} from 'lucide-react';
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
import {
  builderProfileApi,
  type BuilderProfileResponse,
  type BuilderType,
} from '../api/builder-profile-api';

export function BuilderProfilePage(): React.JSX.Element {
  const [profile, setProfile] = React.useState<BuilderProfileResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [toastMsg, setToastMsg] = React.useState<string | null>(null);

  // Company Edit modal
  const [companyOpen, setCompanyOpen] = React.useState(false);
  const [compName, setCompName] = React.useState('');
  const [compType, setCompType] = React.useState<BuilderType>('local');
  const [compRera, setCompRera] = React.useState('');
  const [savingCompany, setSavingCompany] = React.useState(false);

  // Contacts Edit modal
  const [contactsOpen, setContactsOpen] = React.useState(false);
  const [authContact, setAuthContact] = React.useState('');
  const [contactMobile, setContactMobile] = React.useState('');
  const [contactEmail, setContactEmail] = React.useState('');
  const [savingContacts, setSavingContacts] = React.useState(false);

  // Login Email 2-step OTP modal
  const [emailOpen, setEmailOpen] = React.useState(false);
  const [emailStep, setEmailStep] = React.useState<'enter' | 'verify'>('enter');
  const [newEmail, setNewEmail] = React.useState('');
  const [otpCode, setOtpCode] = React.useState('');
  const [cooldown, setCooldown] = React.useState(0);
  const [submittingEmail, setSubmittingEmail] = React.useState(false);
  const [modalError, setModalError] = React.useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    showFeedbackFromNotice(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const loadProfile = React.useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await builderProfileApi.getProfile();
      setProfile(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load profile.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const openCompanyModal = () => {
    if (!profile) return;
    setModalError(null);
    setCompName(profile.name);
    setCompType(profile.type);
    setCompRera(profile.rera_number ?? '');
    setCompanyOpen(true);
  };

  const openContactsModal = () => {
    if (!profile) return;
    setModalError(null);
    setAuthContact(profile.contacts.authorized_contact);
    setContactMobile(profile.contacts.contact_mobile);
    setContactEmail(profile.contacts.contact_email);
    setContactsOpen(true);
  };

  const openEmailModal = () => {
    setModalError(null);
    setEmailStep('enter');
    setNewEmail('');
    setOtpCode('');
    setEmailOpen(true);
  };

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setSavingCompany(true);
    try {
      const res = await builderProfileApi.updateCompany({
        name: compName.trim(),
        type: compType,
        rera_number: compRera.trim() || null,
      });
      setProfile(res.profile);
      setCompanyOpen(false);
      showToast(res.message);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to update company info.');
    } finally {
      setSavingCompany(false);
    }
  };

  const handleSaveContacts = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setSavingContacts(true);
    try {
      const res = await builderProfileApi.updateContacts({
        authorized_contact: authContact.trim(),
        contact_mobile: contactMobile.trim(),
        contact_email: contactEmail.trim(),
      });
      setProfile(res.profile);
      setContactsOpen(false);
      showToast(res.message);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to update contacts.');
    } finally {
      setSavingContacts(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setSubmittingEmail(true);
    try {
      await builderProfileApi.sendLoginEmailOtp(newEmail.trim());
      setEmailStep('verify');
      setCooldown(60);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to send OTP.');
    } finally {
      setSubmittingEmail(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setSubmittingEmail(true);
    try {
      const res = await builderProfileApi.verifyLoginEmailOtp(newEmail.trim(), otpCode.trim());
      setEmailOpen(false);
      showToast(res.message);
      await loadProfile();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setSubmittingEmail(false);
    }
  };

  const handleAgreementAction = async (mode: 'view' | 'download') => {
    setErrorMsg(null);
    try {
      const res = await builderProfileApi.downloadAgreement();
      if (mode === 'view') {
        window.open(res.signed_url, '_blank', 'noopener,noreferrer');
      } else {
        const a = document.createElement('a');
        a.href = res.signed_url;
        a.download = res.file_name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        showToast('Agreement downloaded');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Agreement download failed.');
    }
  };

  if (loading && !profile) {
    return (
      <PageContainer>
        <Card className="p-8 text-center text-sm text-muted-foreground">Loading profile...</Card>
      </PageContainer>
    );
  }

  if (!profile) {
    return (
      <PageContainer>
        <Card className="p-6 text-sm text-destructive">{errorMsg || 'Profile not found.'}</Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title={`My Profile · ${profile.name}`}
        description="Manage your company details, contact information, agreement document, and mapped cities."
      />

      {toastMsg ? (
        <Card className="border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-400">
          {toastMsg}
        </Card>
      ) : null}

      {errorMsg ? (
        <Card className="flex items-center justify-between border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          <span>{errorMsg}</span>
          <Button variant="outline" size="sm" onClick={() => void loadProfile()}>
            Retry
          </Button>
        </Card>
      ) : null}

      {/* Section 1: Company Info */}
      <Card className="space-y-4 p-5 text-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Company Info</h2>
          <Button variant="outline" size="sm" onClick={openCompanyModal}>
            <Pencil className="mr-1.5 h-3.5 w-3.5" /> Edit Company Info
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-muted-foreground">Builder Code</p>
            <p className="mt-1 inline-flex items-center gap-1 font-mono font-semibold">
              {profile.builder_code} <Lock className="h-3 w-3 text-muted-foreground" aria-label="Locked" />
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">Company Name</p>
            <p className="mt-1 font-medium">{profile.name}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Builder Type</p>
            <p className="mt-1 font-medium capitalize">{profile.type}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Status</p>
            <p className="mt-1 inline-flex items-center gap-1 font-medium capitalize">
              {profile.status} <Lock className="h-3 w-3 text-muted-foreground" aria-label="Locked" />
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">GSTIN</p>
            <p className="mt-1 inline-flex items-center gap-1 font-mono">
              {profile.gstin || '—'} <Lock className="h-3 w-3 text-muted-foreground" aria-label="Locked" />
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">PAN</p>
            <p className="mt-1 inline-flex items-center gap-1 font-mono">
              {profile.pan || '—'} <Lock className="h-3 w-3 text-muted-foreground" aria-label="Locked" />
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">RERA Number</p>
            <p className="mt-1 font-medium">{profile.rera_number || 'No RERA number added'}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Onboarded At</p>
            <p className="mt-1">
              {profile.onboarded_at
                ? new Date(profile.onboarded_at).toLocaleDateString('en-IN')
                : '—'}
            </p>
          </div>
        </div>
      </Card>

      {/* Section 2: Contact Details */}
      <Card className="space-y-4 p-5 text-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Contact Details</h2>
          <Button variant="outline" size="sm" onClick={openContactsModal}>
            <Pencil className="mr-1.5 h-3.5 w-3.5" /> Edit Contact Details
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-muted-foreground">Authorized Contact</p>
            <p className="mt-1 font-medium">{profile.contacts.authorized_contact || '—'}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Contact Mobile</p>
            <p className="mt-1 font-medium">{profile.contacts.contact_mobile || '—'}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Contact Email</p>
            <p className="mt-1 font-medium">{profile.contacts.contact_email || '—'}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Login Email</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="font-medium">{profile.contacts.login_email}</span>
              {profile.contacts.login_email_verified ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-label="Verified" />
              ) : null}
              <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={openEmailModal}>
                Change
              </Button>
            </div>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Section 3: Agreement Document */}
        <Card className="space-y-3 p-5 text-xs">
          <h2 className="text-sm font-semibold">Agreement Document</h2>
          {!profile.agreement.uploaded ? (
            <p className="text-muted-foreground">
              No agreement document uploaded yet. Contact Super Admin.
            </p>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border p-3">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-primary" />
                <div>
                  <p className="font-medium">{profile.agreement.file_name}</p>
                  <p className="text-muted-foreground">
                    {profile.agreement.signed_at
                      ? `Signed ${new Date(profile.agreement.signed_at).toLocaleDateString('en-IN')}`
                      : 'Uploaded by Super Admin'}
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => void handleAgreementAction('view')}>
                  <ExternalLink className="mr-1 h-3.5 w-3.5" /> View
                </Button>
                <Button variant="outline" size="sm" onClick={() => void handleAgreementAction('download')}>
                  <Download className="mr-1 h-3.5 w-3.5" /> Download
                </Button>
              </div>
            </div>
          )}
        </Card>

        {/* Section 4: Mapped Cities */}
        <Card className="space-y-3 p-5 text-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Mapped Cities ({profile.mapped_cities.length})</h2>
            <MapPin className="h-4 w-4 text-muted-foreground" />
          </div>
          {profile.mapped_cities.length === 0 ? (
            <p className="text-muted-foreground">No cities mapped yet. Contact Super Admin.</p>
          ) : (
            <div className="space-y-2">
              {profile.mapped_cities.map((c) => (
                <div key={c.id} className="flex items-center justify-between rounded border border-border px-3 py-2">
                  <span className="font-medium">
                    {c.name} ({c.state_code})
                  </span>
                  <span className="text-muted-foreground">
                    {c.mapped_since ? `Since ${new Date(c.mapped_since).toLocaleDateString('en-IN')}` : ''}
                  </span>
                </div>
              ))}
              <p className="text-[11px] text-muted-foreground">
                City mapping is managed by Super Admin (read-only).
              </p>
            </div>
          )}
        </Card>
      </div>

      {/* Section 5: Security Summary */}
      <Card className="flex flex-wrap items-center justify-between gap-4 p-5 text-xs">
        <div className="space-y-1">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold">
            <ShieldCheck className="h-4 w-4 text-primary" /> Security
          </h2>
          <p className="text-muted-foreground">
            2FA Status: {profile.security.twofa_enabled ? 'Enabled (mandatory)' : 'Pending setup'} ·
            Last Login:{' '}
            {profile.security.last_login_at
              ? `${new Date(profile.security.last_login_at).toLocaleString('en-IN')} (${profile.security.last_login_ip || '—'})`
              : '—'}
          </p>
        </div>
        <Button variant="outline" size="sm" asChild>
          <Link href="/builder/security">
            Manage Security <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
          </Link>
        </Button>
      </Card>

      {/* Edit Company Info Modal */}
      <Dialog open={companyOpen} onOpenChange={setCompanyOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Company Info</DialogTitle>
            <DialogDescription>
              GSTIN ({profile.gstin || '—'}) and PAN ({profile.pan || '—'}) are compliance-locked.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleSaveCompany(e)} className="space-y-4">
            {modalError ? (
              <div className="rounded border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
                {modalError}
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="comp-name">Company Name *</Label>
              <Input
                id="comp-name"
                value={compName}
                onChange={(e) => setCompName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Builder Type *</Label>
              <div className="flex gap-4 text-xs">
                {(['international', 'national', 'regional', 'local'] as const).map((t) => (
                  <label key={t} className="flex items-center gap-1.5 capitalize">
                    <input
                      type="radio"
                      checked={compType === t}
                      onChange={() => setCompType(t)}
                    />
                    {t}
                  </label>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="comp-rera">RERA Number</Label>
              <Input
                id="comp-rera"
                value={compRera}
                onChange={(e) => setCompRera(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCompanyOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingCompany}>
                {savingCompany ? 'Saving...' : 'Save Changes'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Contact Details Modal */}
      <Dialog open={contactsOpen} onOpenChange={setContactsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Contact Details</DialogTitle>
            <DialogDescription>
              Login email is changed separately with OTP verification.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleSaveContacts(e)} className="space-y-4">
            {modalError ? (
              <div className="rounded border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
                {modalError}
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="auth-contact">Authorized Contact *</Label>
              <Input
                id="auth-contact"
                value={authContact}
                onChange={(e) => setAuthContact(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="contact-mobile">Contact Mobile *</Label>
              <Input
                id="contact-mobile"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                pattern="[6-9][0-9]{9}"
                value={contactMobile}
                onChange={(e) => setContactMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="contact-email">Contact Email *</Label>
              <Input
                id="contact-email"
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setContactsOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingContacts}>
                {savingContacts ? 'Saving...' : 'Save Changes'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Change Login Email 2-Step OTP Modal */}
      <Dialog open={emailOpen} onOpenChange={setEmailOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change Login Email</DialogTitle>
            <DialogDescription>
              Current Login Email: {profile.contacts.login_email}
            </DialogDescription>
          </DialogHeader>
          {emailStep === 'enter' ? (
            <form onSubmit={(e) => void handleSendOtp(e)} className="space-y-4">
              {modalError ? (
                <div className="rounded border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
                  {modalError}
                </div>
              ) : null}
              <div className="space-y-1.5">
                <Label htmlFor="new-login-email">New Login Email *</Label>
                <Input
                  id="new-login-email"
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  required
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEmailOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submittingEmail}>
                  {submittingEmail ? 'Sending...' : 'Send OTP'}
                </Button>
              </DialogFooter>
            </form>
          ) : (
            <form onSubmit={(e) => void handleVerifyOtp(e)} className="space-y-4">
              {modalError ? (
                <div className="rounded border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
                  {modalError}
                </div>
              ) : null}
              <p className="text-xs text-muted-foreground">OTP sent to: {newEmail}</p>
              <div className="space-y-1.5">
                <Label htmlFor="login-email-otp">6-digit OTP *</Label>
                <Input
                  id="login-email-otp"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  required
                />
              </div>
              <div className="text-xs text-muted-foreground">
                {cooldown > 0 ? (
                  <span>Resend available in {cooldown}s</span>
                ) : (
                  <button
                    type="button"
                    className="text-primary hover:underline"
                    onClick={() => void handleSendOtp(new Event('submit') as unknown as React.FormEvent)}
                  >
                    Resend OTP
                  </button>
                )}
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEmailStep('enter')}>
                  Back
                </Button>
                <Button type="submit" disabled={submittingEmail}>
                  {submittingEmail ? 'Verifying...' : 'Verify & Change'}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
