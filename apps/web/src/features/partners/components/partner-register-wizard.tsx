'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  FileUp,
  Landmark,
  MailCheck,
  MapPin,
  ShieldCheck,
  User,
} from 'lucide-react';
import type { ApiSuccessResponse } from '@real-estate/shared';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { EdnoLogo } from '@/components/common/edno-logo';
import { ThemeSwitcher } from '@/components/common/theme-switcher';
import { apiClient, ApiClientError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { PARTNER_CITIES_CATALOG, isValidIFSC, isValidPAN } from '../data/mock-partners-data';
import type { PartnerCategory } from '../types';

const STEPS = [
  { id: 1, title: 'Basic Info', icon: User },
  { id: 2, title: 'Email OTP', icon: MailCheck },
  { id: 3, title: 'KYC Docs', icon: FileUp },
  { id: 4, title: 'Bank Details', icon: Landmark },
  { id: 5, title: 'Cities', icon: MapPin },
  { id: 6, title: 'Review', icon: ShieldCheck },
];

export function PartnerRegisterWizard(): React.JSX.Element {
  const [publicCities, setPublicCities] = React.useState<
    Array<{ id: number; name: string; state_code: string }>
  >([]);

  React.useEffect(() => {
    apiClient
      .get<ApiSuccessResponse<{ cities: Array<{ id: number; name: string; state_code: string }> }>>(
        '/public/cities',
      )
      .then((res) => setPublicCities(res.data.cities))
      .catch(() => {
        // Fallback to catalog if offline.
      });
  }, []);

  const availableCities = React.useMemo(() => {
    const byId = new Map<number, { id: number; name: string; state_code: string }>();
    for (const c of PARTNER_CITIES_CATALOG) byId.set(c.id, c);
    for (const c of publicCities) byId.set(c.id, c);
    return Array.from(byId.values());
  }, [publicCities]);

  const [step, setStep] = React.useState(1);
  const [submittedRef, setSubmittedRef] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [sendingOtp, setSendingOtp] = React.useState(false);
  const [verifyingOtp, setVerifyingOtp] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  // Step 1
  const [category, setCategory] = React.useState<PartnerCategory>('professional');
  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [mobile, setMobile] = React.useState('');
  const [businessName, setBusinessName] = React.useState('');
  const [gstin, setGstin] = React.useState('');
  const [businessAddress, setBusinessAddress] = React.useState('');
  const [reraAgentNumber, setReraAgentNumber] = React.useState('');

  // Step 2
  const [otp, setOtp] = React.useState('');
  const [otpVerified, setOtpVerified] = React.useState(false);
  const [resendCooldown, setResendCooldown] = React.useState(0);

  // Step 3
  const [pan, setPan] = React.useState('');
  const [panFile, setPanFile] = React.useState('');
  const [aadhaarFile, setAadhaarFile] = React.useState('');
  const [businessProofFile, setBusinessProofFile] = React.useState('');
  const [reraFile, setReraFile] = React.useState('');

  // Step 4
  const [accountName, setAccountName] = React.useState('');
  const [accountNumber, setAccountNumber] = React.useState('');
  const [ifsc, setIfsc] = React.useState('');
  const [bankName, setBankName] = React.useState('');

  // Step 5
  const [cityIds, setCityIds] = React.useState<number[]>([]);

  // Step 6
  const [confirmed, setConfirmed] = React.useState(false);

  React.useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  function toggleCity(id: number): void {
    setCityIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function sendEmailOtp(): Promise<boolean> {
    setSendingOtp(true);
    setError(null);
    try {
      await apiClient.post('/public/partner-registration/send-otp', {
        email: email.trim(),
        name: name.trim(),
      });
      setResendCooldown(30);
      return true;
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Failed to send OTP email. Please try again.',
      );
      return false;
    } finally {
      setSendingOtp(false);
    }
  }

  async function handleVerifyOtp(): Promise<void> {
    setError(null);
    if (otp.trim().length !== 6) {
      setError('Enter the 6-digit OTP sent to your email.');
      return;
    }
    setVerifyingOtp(true);
    try {
      await apiClient.post('/public/partner-registration/verify-otp', {
        email: email.trim(),
        otp: otp.trim(),
      });
      setOtpVerified(true);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Invalid or expired OTP.');
    } finally {
      setVerifyingOtp(false);
    }
  }

  function validateStep(): boolean {
    setError(null);
    if (step === 1) {
      if (name.trim().length < 2) {
        setError('Please enter your full name.');
        return false;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setError('Please enter a valid email address.');
        return false;
      }
      if (!/^\d{10}$/.test(mobile.trim())) {
        setError('Mobile number must be 10 digits.');
        return false;
      }
      if (category === 'professional' && !businessName.trim()) {
        setError('Business name is required for Professional partners.');
        return false;
      }
      setResendCooldown(30);
    } else if (step === 2) {
      if (!otpVerified) {
        setError('Please verify your email OTP before continuing.');
        return false;
      }
    } else if (step === 3) {
      if (!isValidPAN(pan)) {
        setError('Invalid PAN format (e.g., AAACA1234A).');
        return false;
      }
      if (!panFile || !aadhaarFile) {
        setError('Please select both PAN Card and Aadhaar / ID Proof files.');
        return false;
      }
    } else if (step === 4) {
      if (!accountName.trim() || !accountNumber.trim() || !bankName.trim()) {
        setError('Please fill in all required bank details.');
        return false;
      }
      if (!isValidIFSC(ifsc)) {
        setError('Invalid IFSC code format (e.g., HDFC0001234).');
        return false;
      }
    } else if (step === 5) {
      if (cityIds.length === 0) {
        setError('Please select at least 1 preferred city.');
        return false;
      }
    } else if (step === 6) {
      if (!confirmed) {
        setError('Please confirm that the submitted details are accurate.');
        return false;
      }
    }
    return true;
  }

  async function handleNext(): Promise<void> {
    if (!validateStep()) return;
    if (step === 1) {
      const ok = await sendEmailOtp();
      if (ok) setStep(2);
      return;
    }
    if (step < 6) {
      setStep((prev) => prev + 1);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const kycDocuments = [
        { key: 'pan', label: 'PAN Card', file_name: panFile, uploaded: Boolean(panFile) },
        { key: 'aadhaar', label: 'Aadhaar / ID Proof', file_name: aadhaarFile, uploaded: Boolean(aadhaarFile) },
        ...(businessProofFile
          ? [{ key: 'business_proof', label: 'Business Proof', file_name: businessProofFile, uploaded: true }]
          : []),
        ...(reraFile
          ? [{ key: 'rera_cert', label: 'RERA Certificate', file_name: reraFile, uploaded: true }]
          : []),
      ];
      const res = await apiClient.post<ApiSuccessResponse<{ id: number; reference_code: string }>>(
        '/public/partner-registration/submit',
        {
          category,
          name: name.trim(),
          email: email.trim(),
          mobile: mobile.trim(),
          business_name: businessName.trim(),
          gstin: gstin.trim(),
          business_address: businessAddress.trim(),
          rera_agent_number: reraAgentNumber.trim(),
          pan: pan.trim().toUpperCase(),
          kyc_documents: kycDocuments,
          bank_account_name: accountName.trim(),
          bank_account_number: accountNumber.trim(),
          bank_ifsc: ifsc.trim().toUpperCase(),
          bank_name: bankName.trim(),
          city_ids: cityIds,
        },
      );
      setSubmittedRef(res.data.reference_code);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Failed to submit registration. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (submittedRef) {
    return (
      <div className="mx-auto flex min-h-screen max-w-xl items-center justify-center p-6">
        <Card className="w-full space-y-5 p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl font-bold text-foreground">Registration Submitted!</h1>
            <p className="text-sm text-muted-foreground">
              Our team will review your KYC documents and activate your account within 24–48 hours.
            </p>
          </div>
          <div className="rounded-lg border border-border bg-muted/30 p-4">
            <p className="text-xs text-muted-foreground">Application Reference ID</p>
            <p className="mt-1 font-mono text-xl font-bold text-foreground">{submittedRef}</p>
          </div>
          <p className="text-xs text-muted-foreground">
            A confirmation email has been sent to <strong>{email}</strong>. Once approved, you will receive a password setup link.
          </p>
          <Button variant="outline" asChild>
            <Link href="/partners">Go to Partner Login</Link>
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-4 px-4 md:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Link href="/" aria-label="EDNO Realty Home" className="flex items-center">
              <EdnoLogo variant="horizontal" className="h-7" />
            </Link>
            <span className="hidden h-4 w-px bg-border sm:inline-block" aria-hidden="true" />
            <span className="hidden items-center gap-1.5 rounded-full bg-emerald-badge px-3 py-1 text-xs font-medium text-emerald-badge-foreground sm:inline-flex">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Partner Registration
            </span>
          </div>

          <div className="flex items-center gap-2">
            <ThemeSwitcher />
            <Button asChild variant="outline" size="sm" className="hidden h-9 sm:inline-flex">
              <Link href="/partner-status">Check Status</Link>
            </Button>
            <Button asChild variant="ghost" size="sm" className="h-9">
              <Link href="/partners">
                <ArrowLeft className="h-4 w-4" />
                Partner Login
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[720px] flex-1 flex-col items-center gap-6 px-4 py-8 sm:px-6 md:py-10">
        <div className="max-w-[540px] space-y-1.5 text-center">
          <h1 className="text-2xl font-bold leading-8 tracking-[-0.4px] text-foreground">
            Channel Partner Registration
          </h1>
          <p className="text-[13px] leading-[18px] text-muted-foreground">
            Apply to become an authorized real estate channel partner. Email verification only — no
            mobile OTP required.
          </p>
        </div>

        {/* 6-Step Stepper */}
        <nav
          aria-label="Registration steps"
          className="grid w-full grid-cols-3 gap-2 sm:grid-cols-6"
        >
          {STEPS.map((s) => {
            const Icon = s.icon;
            const active = step === s.id;
            const done = step > s.id;
            return (
              <div
                key={s.id}
                className={cn(
                  'flex flex-col items-center justify-center gap-1 rounded border px-2 py-3 text-center text-[11px] font-semibold transition-colors duration-150 ease-out',
                  active
                    ? 'border-primary bg-card text-foreground'
                    : done
                      ? 'border-emerald-badge-foreground/30 bg-emerald-badge text-emerald-badge-foreground'
                      : 'border-border bg-surface-low text-muted-foreground',
                )}
              >
                <Icon className="h-[18px] w-[18px]" />
                <span>{s.title}</span>
              </div>
            );
          })}
        </nav>

        <Card className="w-full p-6">
        {error ? (
          <div className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {error}
          </div>
        ) : null}

        {step === 1 ? (
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-foreground">Step 1: Basic Information</h2>
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  { id: 'professional', label: 'Professional (Agency)', icon: Building2 },
                  { id: 'individual', label: 'Individual (Freelancer)', icon: User },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = category === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCategory(item.id)}
                    className={cn(
                      'flex items-center gap-2 rounded-lg border p-3 text-left text-sm font-medium transition-colors',
                      active
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border bg-background text-muted-foreground hover:bg-muted',
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="reg-name">Full Name *</Label>
                <Input id="reg-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Rajesh Kumar" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reg-mobile">Mobile Number *</Label>
                <Input
                  id="reg-mobile"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="9876543210"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="reg-email">Email Address *</Label>
                <Input
                  id="reg-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="rajesh@sharmaproperties.com"
                />
              </div>
            </div>
            {category === 'professional' ? (
              <div className="grid gap-3 rounded-lg border border-border/60 bg-muted/20 p-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="reg-biz">Business / Agency Name *</Label>
                  <Input
                    id="reg-biz"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="Sharma Properties"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="reg-gst">GSTIN (Optional)</Label>
                  <Input
                    id="reg-gst"
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value.toUpperCase().slice(0, 15))}
                    placeholder="08AAACA1234A1Z5"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="reg-addr">Business Address</Label>
                  <Input
                    id="reg-addr"
                    value={businessAddress}
                    onChange={(e) => setBusinessAddress(e.target.value)}
                    placeholder="123, MG Road, Jaipur"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="reg-rera">RERA Agent Number (Optional)</Label>
                  <Input
                    id="reg-rera"
                    value={reraAgentNumber}
                    onChange={(e) => setReraAgentNumber(e.target.value)}
                    placeholder="RJ/RERA/AG/2026/001"
                  />
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-foreground">Step 2: Email Verification (OTP)</h2>
            <p className="text-sm text-muted-foreground">
              We sent a 6-digit verification code to <strong>{email}</strong>.
            </p>
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-48 space-y-1.5">
                <Label htmlFor="reg-otp">6-Digit OTP</Label>
                <Input
                  id="reg-otp"
                  value={otp}
                  disabled={otpVerified}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="123456"
                  className="font-mono tracking-widest"
                />
              </div>
              {!otpVerified ? (
                <Button type="button" disabled={verifyingOtp} onClick={() => void handleVerifyOtp()}>
                  {verifyingOtp ? 'Verifying...' : 'Verify OTP'}
                </Button>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  <MailCheck className="h-4 w-4" /> Email Verified
                </span>
              )}
              {!otpVerified ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={resendCooldown > 0 || sendingOtp}
                  onClick={() => void sendEmailOtp()}
                >
                  {sendingOtp
                    ? 'Sending...'
                    : resendCooldown > 0
                      ? `Resend in ${resendCooldown}s`
                      : 'Resend OTP'}
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-foreground">Step 3: KYC Documents</h2>
            <div className="space-y-1.5 sm:max-w-xs">
              <Label htmlFor="reg-pan">PAN Number *</Label>
              <Input
                id="reg-pan"
                value={pan}
                onChange={(e) => setPan(e.target.value.toUpperCase().slice(0, 10))}
                placeholder="AAACA1234A"
                className="font-mono"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="reg-pan-file">PAN Card Scan *</Label>
                <Input
                  id="reg-pan-file"
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) => setPanFile(e.target.files?.[0]?.name ?? '')}
                />
                {panFile ? <p className="text-[11px] text-emerald-600">{panFile}</p> : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reg-aadhaar-file">Aadhaar / ID Proof *</Label>
                <Input
                  id="reg-aadhaar-file"
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) => setAadhaarFile(e.target.files?.[0]?.name ?? '')}
                />
                {aadhaarFile ? <p className="text-[11px] text-emerald-600">{aadhaarFile}</p> : null}
              </div>
              {category === 'professional' ? (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="reg-biz-file">Business Proof (Optional)</Label>
                    <Input
                      id="reg-biz-file"
                      type="file"
                      accept="image/*,.pdf"
                      onChange={(e) => setBusinessProofFile(e.target.files?.[0]?.name ?? '')}
                    />
                    {businessProofFile ? <p className="text-[11px] text-emerald-600">{businessProofFile}</p> : null}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="reg-rera-file">RERA Agent Certificate (Optional)</Label>
                    <Input
                      id="reg-rera-file"
                      type="file"
                      accept="image/*,.pdf"
                      onChange={(e) => setReraFile(e.target.files?.[0]?.name ?? '')}
                    />
                    {reraFile ? <p className="text-[11px] text-emerald-600">{reraFile}</p> : null}
                  </div>
                </>
              ) : null}
            </div>
          </div>
        ) : null}

        {step === 4 ? (
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-foreground">Step 4: Bank Account Details</h2>
            <p className="text-xs text-muted-foreground">
              Required for commission payouts after booking verification.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="reg-acc-name">Account Holder Name *</Label>
                <Input
                  id="reg-acc-name"
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                  placeholder="Rajesh Kumar"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reg-bank-name">Bank Name *</Label>
                <Input
                  id="reg-bank-name"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="HDFC Bank"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reg-acc-num">Account Number *</Label>
                <Input
                  id="reg-acc-num"
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ''))}
                  placeholder="1234567890"
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reg-ifsc">IFSC Code *</Label>
                <Input
                  id="reg-ifsc"
                  value={ifsc}
                  onChange={(e) => setIfsc(e.target.value.toUpperCase().slice(0, 11))}
                  placeholder="HDFC0001234"
                  className="font-mono"
                />
              </div>
            </div>
          </div>
        ) : null}

        {step === 5 ? (
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-foreground">Step 5: City Preferences</h2>
            <p className="text-xs text-muted-foreground">
              Select the active cities where you want to source buyers and submit leads.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {availableCities.map((city) => {
                const checked = cityIds.includes(city.id);
                return (
                  <label
                    key={city.id}
                    className={cn(
                      'flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm transition-colors',
                      checked
                        ? 'border-primary bg-primary/5 font-medium text-foreground'
                        : 'border-border bg-background text-muted-foreground hover:bg-muted',
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCity(city.id)}
                      className="h-4 w-4 accent-primary"
                    />
                    <span>{city.name}</span>
                    <span className="ml-auto text-xs text-muted-foreground">{city.state_code}</span>
                  </label>
                );
              })}
            </div>
          </div>
        ) : null}

        {step === 6 ? (
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-foreground">Step 6: Review & Submit</h2>
            <dl className="grid gap-3 rounded-lg border border-border bg-muted/20 p-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">Category</dt>
                <dd className="capitalize font-medium text-foreground">{category}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Name</dt>
                <dd className="font-medium text-foreground">{name}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Email (Verified)</dt>
                <dd className="font-medium text-foreground">{email}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">PAN</dt>
                <dd className="font-mono font-medium text-foreground">{pan}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Bank / IFSC</dt>
                <dd className="font-medium text-foreground">
                  {bankName} ({ifsc})
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Preferred Cities</dt>
                <dd className="font-medium text-foreground">
                  {cityIds
                    .map((id) => availableCities.find((c) => c.id === id)?.name)
                    .filter(Boolean)
                    .join(', ')}
                </dd>
              </div>
            </dl>
            <label className="flex items-start gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-primary"
              />
              <span>
                I confirm that all submitted business, KYC, and bank details are accurate and belong to me or my registered entity.
              </span>
            </label>
          </div>
        ) : null}

        <div className="mt-6 flex items-center justify-between border-t border-border pt-4">
          <Button
            type="button"
            variant="outline"
            disabled={step === 1}
            onClick={() => {
              setError(null);
              setStep((prev) => Math.max(1, prev - 1));
            }}
          >
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back
          </Button>
          <Button
            type="button"
            disabled={sendingOtp || submitting}
            onClick={() => void handleNext()}
          >
            {sendingOtp
              ? 'Sending OTP...'
              : submitting
                ? 'Submitting...'
                : step === 6
                  ? 'Submit Application'
                  : 'Continue'}
            {step < 6 && !sendingOtp ? <ArrowRight className="ml-1.5 h-4 w-4" /> : null}
          </Button>
        </div>
        </Card>
      </main>
    </div>
  );
}
