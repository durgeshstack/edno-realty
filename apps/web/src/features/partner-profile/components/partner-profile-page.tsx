'use client';

import * as React from 'react';
import { Check, Copy, Download, Edit2, Lock, Upload } from 'lucide-react';
import { showFeedbackFromNotice } from '@/components/common/feedback-modal';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  partnerProfileApi,
  type PartnerProfileResponse,
} from '../api/partner-profile-api';

type ActiveModal =
  | null
  | 'basic'
  | 'email'
  | 'mobile'
  | 'business'
  | 'bank'
  | 'referral'
  | { type: 'kyc'; docType: string; label: string };

export function PartnerProfilePage(): React.JSX.Element {
  const [profile, setProfile] = React.useState<PartnerProfileResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [toastMsg, setToastMsg] = React.useState<string | null>(null);
  const [modal, setModal] = React.useState<ActiveModal>(null);
  const [saving, setSaving] = React.useState(false);
  const [modalError, setModalError] = React.useState<string | null>(null);

  // Basic form
  const [nameInput, setNameInput] = React.useState('');

  // Email OTP
  const [newEmail, setNewEmail] = React.useState('');
  const [emailOtpStep, setEmailOtpStep] = React.useState(false);
  const [emailOtp, setEmailOtp] = React.useState('');

  // Mobile OTP
  const [newMobile, setNewMobile] = React.useState('');
  const [mobileOtpStep, setMobileOtpStep] = React.useState(false);
  const [mobileOtp, setMobileOtp] = React.useState('');

  // Business form
  const [businessName, setBusinessName] = React.useState('');
  const [gstin, setGstin] = React.useState('');
  const [businessAddress, setBusinessAddress] = React.useState('');
  const [reraNumber, setReraNumber] = React.useState('');

  // Bank form
  const [bankName, setBankName] = React.useState('');
  const [accountHolder, setAccountHolder] = React.useState('');
  const [accountNumber, setAccountNumber] = React.useState('');
  const [ifsc, setIfsc] = React.useState('');

  // Referral code
  const [referralInput, setReferralInput] = React.useState('');
  const [referralCheck, setReferralCheck] = React.useState<{ available: boolean; message: string } | null>(null);

  // KYC file
  const [kycFile, setKycFile] = React.useState<File | null>(null);

  const [copiedField, setCopiedField] = React.useState<string | null>(null);

  const loadProfile = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await partnerProfileApi.getProfile();
      setProfile(res);
    } catch {
      setError('Unable to load partner profile.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const notify = (msg: string) => {
    setToastMsg(msg);
    showFeedbackFromNotice(msg);
    setTimeout(() => setToastMsg(null), 5000);
  };

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(key);
      notify('Copied!');
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // ignore
    }
  };

  const openBasicModal = () => {
    if (!profile) return;
    setNameInput(profile.name);
    setModalError(null);
    setModal('basic');
  };

  const openEmailModal = () => {
    setNewEmail('');
    setEmailOtp('');
    setEmailOtpStep(false);
    setModalError(null);
    setModal('email');
  };

  const openMobileModal = () => {
    setNewMobile('');
    setMobileOtp('');
    setMobileOtpStep(false);
    setModalError(null);
    setModal('mobile');
  };

  const openBusinessModal = () => {
    if (!profile?.business_info) return;
    setBusinessName(profile.business_info.business_name ?? '');
    setGstin(profile.business_info.gstin ?? '');
    setBusinessAddress(profile.business_info.business_address ?? '');
    setReraNumber(profile.business_info.rera_agent_number ?? '');
    setModalError(null);
    setModal('business');
  };

  const openBankModal = () => {
    if (!profile) return;
    setBankName(profile.bank_details.bank_name ?? '');
    setAccountHolder(profile.bank_details.account_holder ?? '');
    setAccountNumber('');
    setIfsc(profile.bank_details.ifsc ?? '');
    setModalError(null);
    setModal('bank');
  };

  const openReferralModal = () => {
    setReferralInput('');
    setReferralCheck(null);
    setModalError(null);
    setModal('referral');
  };

  const handleSaveBasic = async () => {
    setSaving(true);
    setModalError(null);
    try {
      const res = await partnerProfileApi.updateBasic(nameInput);
      setModal(null);
      notify(res.message);
      await loadProfile();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to update name.');
    } finally {
      setSaving(false);
    }
  };

  const handleSendEmailOtp = async () => {
    setSaving(true);
    setModalError(null);
    try {
      await partnerProfileApi.sendEmailOtp(newEmail);
      setEmailOtpStep(true);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to send OTP.');
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyEmailOtp = async () => {
    setSaving(true);
    setModalError(null);
    try {
      const res = await partnerProfileApi.verifyEmailOtp(newEmail, emailOtp);
      setModal(null);
      notify(res.message);
      await loadProfile();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Invalid OTP.');
    } finally {
      setSaving(false);
    }
  };

  const handleSendMobileOtp = async () => {
    setSaving(true);
    setModalError(null);
    try {
      await partnerProfileApi.sendMobileOtp(newMobile);
      setMobileOtpStep(true);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to send OTP.');
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyMobileOtp = async () => {
    setSaving(true);
    setModalError(null);
    try {
      const res = await partnerProfileApi.verifyMobileOtp(newMobile, mobileOtp);
      setModal(null);
      notify(res.message);
      await loadProfile();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Invalid OTP.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveBusiness = async () => {
    setSaving(true);
    setModalError(null);
    try {
      const res = await partnerProfileApi.updateBusiness({
        business_name: businessName || undefined,
        gstin: gstin || undefined,
        business_address: businessAddress || undefined,
        rera_agent_number: reraNumber || undefined,
      });
      setModal(null);
      notify(res.message);
      await loadProfile();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to update business info.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveBank = async () => {
    setSaving(true);
    setModalError(null);
    try {
      const res = await partnerProfileApi.updateBank({
        bank_name: bankName,
        account_holder: accountHolder,
        account_number: accountNumber,
        ifsc,
      });
      setModal(null);
      notify(res.message);
      await loadProfile();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to update bank details.');
    } finally {
      setSaving(false);
    }
  };

  const handleCheckReferral = async () => {
    setSaving(true);
    setModalError(null);
    try {
      const res = await partnerProfileApi.checkReferralCode(referralInput);
      setReferralCheck({ available: res.available, message: res.message });
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Invalid referral code.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveReferral = async () => {
    setSaving(true);
    setModalError(null);
    try {
      const res = await partnerProfileApi.updateReferralCode(referralInput);
      setModal(null);
      notify(res.message);
      await loadProfile();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to update referral code.');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadKyc = async (docType: string) => {
    try {
      const res = await partnerProfileApi.downloadKyc(docType);
      if (res.signed_url) {
        window.open(res.signed_url, '_blank', 'noopener,noreferrer');
      }
    } catch {
      notify('Unable to download document.');
    }
  };

  const handleUploadKyc = async () => {
    if (!kycFile || !modal || typeof modal !== 'object' || modal.type !== 'kyc') return;
    setSaving(true);
    setModalError(null);
    try {
      await partnerProfileApi.reuploadKyc(modal.docType, kycFile);
      setModal(null);
      setKycFile(null);
      notify('Document uploaded. Pending Admin review.');
      await loadProfile();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <PageContainer>
        <div className="h-64 animate-pulse rounded-xl bg-muted" />
      </PageContainer>
    );
  }

  if (error || !profile) {
    return (
      <PageContainer>
        <Card className="flex items-center justify-between p-6 text-sm text-destructive">
          <span>{error ?? 'Profile unavailable.'}</span>
          <Button variant="outline" size="sm" onClick={() => void loadProfile()}>
            Retry
          </Button>
        </Card>
      </PageContainer>
    );
  }

  const kycItems = [
    { key: 'pan_card', label: 'PAN Card', url: profile.kyc_documents.pan_image_url },
    { key: 'aadhaar_id', label: 'Aadhaar / ID', url: profile.kyc_documents.aadhaar_image_url },
    ...(profile.category === 'professional'
      ? [
          { key: 'business_proof', label: 'Business Proof', url: profile.kyc_documents.business_proof_url },
          { key: 'rera_cert', label: 'RERA Certificate', url: profile.kyc_documents.rera_cert_url },
        ]
      : []),
  ];

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title={`My Profile · ${profile.name}`}
        description="Manage your partner profile, contact verification, bank details, and referral code."
      />

      {toastMsg ? (
        <Card className="border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-400">
          {toastMsg}
        </Card>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Basic Info */}
        <Card className="space-y-4 p-5 text-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-foreground">Basic Info</h2>
            <Button variant="outline" size="sm" onClick={openBasicModal}>
              <Edit2 className="mr-1.5 h-3.5 w-3.5" /> Edit Name
            </Button>
          </div>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Partner Code</span>
              <span className="inline-flex items-center gap-1 font-mono font-medium">
                {profile.partner_code} <Lock className="h-3 w-3 text-muted-foreground" />
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Category</span>
              <span className="inline-flex items-center gap-1 font-medium">
                {profile.category_display} <Lock className="h-3 w-3 text-muted-foreground" />
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Name</span>
              <span className="font-medium text-foreground">{profile.name}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Email</span>
              <div className="flex items-center gap-2">
                <span>{profile.email ?? '—'}</span>
                <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
                  {profile.email_verified ? 'Verified' : 'Pending'}
                </span>
                <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={openEmailModal}>
                  Change
                </Button>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Mobile</span>
              <div className="flex items-center gap-2">
                <span>{profile.mobile}</span>
                <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
                  {profile.mobile_verified ? 'Verified' : 'Pending'}
                </span>
                <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={openMobileModal}>
                  Change
                </Button>
              </div>
            </div>
          </div>
        </Card>

        {/* Business Info */}
        <Card className="space-y-4 p-5 text-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-foreground">Business Info</h2>
            {profile.actions_available.can_edit_business_info ? (
              <Button variant="outline" size="sm" onClick={openBusinessModal}>
                <Edit2 className="mr-1.5 h-3.5 w-3.5" /> Edit
              </Button>
            ) : null}
          </div>
          {profile.business_info ? (
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Business Name</span>
                <span className="font-medium">{profile.business_info.business_name ?? '—'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">GSTIN</span>
                <span className="font-mono">{profile.business_info.gstin ?? '—'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">RERA Agent Number</span>
                <span className="font-mono">{profile.business_info.rera_agent_number ?? '—'}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-muted-foreground">Address</span>
                <span className="text-right">{profile.business_info.business_address ?? '—'}</span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              Not applicable — individual partner account.
            </p>
          )}
        </Card>

        {/* Bank Details */}
        <Card id="bank" className="space-y-4 p-5 text-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-foreground">Bank Details</h2>
            <Button variant="outline" size="sm" onClick={openBankModal}>
              <Edit2 className="mr-1.5 h-3.5 w-3.5" /> Edit Bank Details
            </Button>
          </div>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Bank Name</span>
              <span className="font-medium">{profile.bank_details.bank_name ?? '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Account Holder</span>
              <span>{profile.bank_details.account_holder ?? '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Account Number</span>
              <span className="font-mono">{profile.bank_details.account_number}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">IFSC</span>
              <span className="font-mono">{profile.bank_details.ifsc ?? '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Verification</span>
              <span
                className={
                  profile.bank_details.verified
                    ? 'font-medium text-emerald-600 dark:text-emerald-400'
                    : 'font-medium text-amber-600 dark:text-amber-400'
                }
              >
                {profile.bank_details.verified ? 'Verified' : 'Pending Re-verification'}
              </span>
            </div>
          </div>
        </Card>

        {/* Referral Code */}
        <Card id="referral-code" className="space-y-4 p-5 text-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-foreground">Referral Code</h2>
            <Button
              variant="outline"
              size="sm"
              disabled={!profile.actions_available.can_customize_referral_code}
              onClick={openReferralModal}
            >
              Customize
            </Button>
          </div>
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Code</span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold text-foreground">
                  {profile.referral_code}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2"
                  onClick={() => void handleCopy('code', profile.referral_code)}
                >
                  {copiedField === 'code' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                </Button>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Share Link</span>
              <div className="flex items-center gap-2">
                <span className="max-w-[220px] truncate font-mono text-[11px] text-muted-foreground">
                  {profile.share_link}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2"
                  onClick={() => void handleCopy('link', profile.share_link)}
                >
                  {copiedField === 'link' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                </Button>
              </div>
            </div>
            {profile.referral_code_next_change_allowed_at ? (
              <p className="text-[11px] text-muted-foreground">
                Next change allowed:{' '}
                {new Date(profile.referral_code_next_change_allowed_at).toLocaleDateString('en-IN')}
              </p>
            ) : null}
          </div>
        </Card>

        {/* KYC Documents */}
        <Card id="kyc" className="space-y-4 p-5 text-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-foreground">KYC Documents</h2>
            <span className="text-xs font-medium text-muted-foreground">
              Status: <strong className="text-foreground">{profile.kyc_status_display}</strong>
            </span>
          </div>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">PAN</span>
              <span className="inline-flex items-center gap-1 font-mono font-medium">
                {profile.pan ?? '—'} <Lock className="h-3 w-3 text-muted-foreground" />
              </span>
            </div>
            {kycItems.map((doc) => (
              <div key={doc.key} className="flex items-center justify-between border-t border-border pt-2">
                <span>{doc.label}</span>
                <div className="flex gap-2">
                  {doc.url ? (
                    <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => void handleDownloadKyc(doc.key)}>
                      <Download className="mr-1 h-3 w-3" /> Download
                    </Button>
                  ) : (
                    <span className="text-muted-foreground">Not uploaded</span>
                  )}
                  {profile.actions_available.can_reupload_kyc ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => {
                        setKycFile(null);
                        setModalError(null);
                        setModal({ type: 'kyc', docType: doc.key, label: doc.label });
                      }}
                    >
                      <Upload className="mr-1 h-3 w-3" /> Re-upload
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Mapped Cities */}
        <Card className="space-y-3 p-5 text-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-foreground">Mapped Cities</h2>
            <Lock className="h-3.5 w-3.5 text-muted-foreground" />
          </div>
          {profile.mapped_cities.length === 0 ? (
            <p className="text-xs text-muted-foreground">No cities mapped. Contact Super Admin.</p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {profile.mapped_cities.map((c) => (
                <li key={c.id} className="flex justify-between">
                  <span className="font-medium text-foreground">
                    {c.name} ({c.state_code})
                  </span>
                  <span className="text-muted-foreground">
                    {c.mapped_since ? `Since ${new Date(c.mapped_since).toLocaleDateString('en-IN')}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-[11px] text-muted-foreground">City mapping is managed by Super Admin.</p>
        </Card>
      </div>

      {/* Modals */}
      {modal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <Card className="max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto p-6">
            {modalError ? (
              <div className="rounded-md border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
                {modalError}
              </div>
            ) : null}

            {modal === 'basic' ? (
              <>
                <h3 className="text-base font-semibold">Edit Basic Info</h3>
                <div className="space-y-1.5">
                  <Label htmlFor="pf-name">Name</Label>
                  <Input id="pf-name" value={nameInput} onChange={(e) => setNameInput(e.target.value)} />
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" size="sm" onClick={() => setModal(null)}>Cancel</Button>
                  <Button size="sm" disabled={saving} onClick={() => void handleSaveBasic()}>Save Changes</Button>
                </div>
              </>
            ) : null}

            {modal === 'email' ? (
              <>
                <h3 className="text-base font-semibold">Change Email</h3>
                {!emailOtpStep ? (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="pf-email">New Email</Label>
                      <Input id="pf-email" type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" size="sm" onClick={() => setModal(null)}>Cancel</Button>
                      <Button size="sm" disabled={saving} onClick={() => void handleSendEmailOtp()}>Send OTP</Button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="text-xs text-muted-foreground">OTP sent to {newEmail}</p>
                    <div className="space-y-1.5">
                      <Label htmlFor="pf-email-otp">6-digit OTP</Label>
                      <Input id="pf-email-otp" value={emailOtp} onChange={(e) => setEmailOtp(e.target.value)} maxLength={6} />
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" size="sm" onClick={() => setEmailOtpStep(false)}>Back</Button>
                      <Button size="sm" disabled={saving} onClick={() => void handleVerifyEmailOtp()}>Verify & Change</Button>
                    </div>
                  </>
                )}
              </>
            ) : null}

            {modal === 'mobile' ? (
              <>
                <h3 className="text-base font-semibold">Change Mobile</h3>
                {!mobileOtpStep ? (
                  <>
                    <p className="text-xs text-muted-foreground">
                      OTP will be sent to your current email ({profile.email}).
                    </p>
                    <div className="space-y-1.5">
                      <Label htmlFor="pf-mobile">New Mobile</Label>
                      <Input
                        id="pf-mobile"
                        type="tel"
                        inputMode="numeric"
                        pattern="[6-9][0-9]{9}"
                        value={newMobile}
                        onChange={(e) => setNewMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                        maxLength={10}
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" size="sm" onClick={() => setModal(null)}>Cancel</Button>
                      <Button size="sm" disabled={saving} onClick={() => void handleSendMobileOtp()}>Send OTP</Button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="text-xs text-muted-foreground">OTP sent to {profile.email}</p>
                    <div className="space-y-1.5">
                      <Label htmlFor="pf-mobile-otp">6-digit OTP</Label>
                      <Input id="pf-mobile-otp" value={mobileOtp} onChange={(e) => setMobileOtp(e.target.value)} maxLength={6} />
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" size="sm" onClick={() => setMobileOtpStep(false)}>Back</Button>
                      <Button size="sm" disabled={saving} onClick={() => void handleVerifyMobileOtp()}>Verify & Change</Button>
                    </div>
                  </>
                )}
              </>
            ) : null}

            {modal === 'business' ? (
              <>
                <h3 className="text-base font-semibold">Edit Business Info</h3>
                <div className="space-y-3">
                  <div className="space-y-1">
                    <Label>Business Name</Label>
                    <Input value={businessName} onChange={(e) => setBusinessName(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label>GSTIN</Label>
                    <Input value={gstin} onChange={(e) => setGstin(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label>Business Address</Label>
                    <Input value={businessAddress} onChange={(e) => setBusinessAddress(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label>RERA Agent Number</Label>
                    <Input value={reraNumber} onChange={(e) => setReraNumber(e.target.value)} />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" size="sm" onClick={() => setModal(null)}>Cancel</Button>
                  <Button size="sm" disabled={saving} onClick={() => void handleSaveBusiness()}>Save Changes</Button>
                </div>
              </>
            ) : null}

            {modal === 'bank' ? (
              <>
                <h3 className="text-base font-semibold">Edit Bank Details</h3>
                <p className="text-xs text-amber-600 dark:text-amber-400">
                  Changing bank details requires Super Admin re-verification. Payout requests will be blocked until verified.
                </p>
                <div className="space-y-3">
                  <div className="space-y-1">
                    <Label>Bank Name</Label>
                    <Input value={bankName} onChange={(e) => setBankName(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label>Account Holder Name</Label>
                    <Input value={accountHolder} onChange={(e) => setAccountHolder(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label>Account Number</Label>
                    <Input value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label>IFSC</Label>
                    <Input value={ifsc} onChange={(e) => setIfsc(e.target.value.toUpperCase())} />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" size="sm" onClick={() => setModal(null)}>Cancel</Button>
                  <Button size="sm" disabled={saving} onClick={() => void handleSaveBank()}>Save Changes</Button>
                </div>
              </>
            ) : null}

            {modal === 'referral' ? (
              <>
                <h3 className="text-base font-semibold">Customize Referral Code</h3>
                <div className="space-y-2">
                  <Label>New Referral Code (6–12 uppercase alphanumeric)</Label>
                  <div className="flex gap-2">
                    <Input
                      value={referralInput}
                      onChange={(e) => {
                        setReferralInput(e.target.value.toUpperCase());
                        setReferralCheck(null);
                      }}
                      maxLength={12}
                    />
                    <Button variant="outline" size="sm" disabled={saving} onClick={() => void handleCheckReferral()}>
                      Check
                    </Button>
                  </div>
                  {referralCheck ? (
                    <p className={referralCheck.available ? 'text-xs text-emerald-600' : 'text-xs text-destructive'}>
                      {referralCheck.message}
                    </p>
                  ) : null}
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" size="sm" onClick={() => setModal(null)}>Cancel</Button>
                  <Button size="sm" disabled={saving || !referralCheck?.available} onClick={() => void handleSaveReferral()}>
                    Update
                  </Button>
                </div>
              </>
            ) : null}

            {typeof modal === 'object' && modal.type === 'kyc' ? (
              <>
                <h3 className="text-base font-semibold">Re-upload {modal.label}</h3>
                <Input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={(e) => setKycFile(e.target.files?.[0] ?? null)}
                />
                <div className="flex justify-end gap-2">
                  <Button variant="outline" size="sm" onClick={() => setModal(null)}>Cancel</Button>
                  <Button size="sm" disabled={saving || !kycFile} onClick={() => void handleUploadKyc()}>
                    Upload
                  </Button>
                </div>
              </>
            ) : null}
          </Card>
        </div>
      ) : null}
    </PageContainer>
  );
}
