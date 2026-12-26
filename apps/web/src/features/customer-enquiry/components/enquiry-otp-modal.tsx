'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, Info, Loader2, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { ApiClientError } from '@/lib/api-client';
import {
  buildUpcomingDateOptions,
  resendCustomerEnquiryOtp,
  resendCustomerSiteVisitOtp,
  sendCustomerEnquiryOtp,
  sendCustomerSiteVisitOtp,
  SITE_VISIT_TIME_OPTIONS,
  verifyCustomerEnquiryOtp,
  verifyCustomerSiteVisitOtp,
  type VerifyEnquiryResponseData,
  type VerifySiteVisitResponseData,
} from '../api/customer-enquiry.api';
import { getStoredReferralCode } from '../utils/referral';
import { OtpDigitInput } from './otp-digit-input';

interface EnquiryOtpModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'enquiry' | 'site_visit';
  projectId: number;
  projectName: string;
}

type ModalStep = 'form' | 'otp' | 'confirmation';

const CONSENT_TEXT =
  'I confirm that I have read the privacy policy and consent to being contacted by Edno Realty and its team regarding this property enquiry.';

export function EnquiryOtpModal({
  open,
  onOpenChange,
  mode,
  projectId,
  projectName,
}: EnquiryOtpModalProps) {
  const queryClient = useQueryClient();
  const isSiteVisit = mode === 'site_visit';
  const dateOptions = React.useMemo(() => buildUpcomingDateOptions(30), []);

  const [step, setStep] = React.useState<ModalStep>('form');
  const [name, setName] = React.useState('');
  const [mobile, setMobile] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [preferredDate, setPreferredDate] = React.useState(dateOptions[0]?.value ?? '');
  const [preferredTime, setPreferredTime] = React.useState('10:00');
  const [visitMode, setVisitMode] = React.useState<'in_person' | 'live_video'>('in_person');
  const [consentGiven, setConsentGiven] = React.useState(false);
  const [honeypot, setHoneypot] = React.useState('');

  const [otpToken, setOtpToken] = React.useState('');
  const [otpCode, setOtpCode] = React.useState('');
  const [cooldownSec, setCooldownSec] = React.useState(0);

  const [submitting, setSubmitting] = React.useState(false);
  const [resending, setResending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [otpError, setOtpError] = React.useState<string | null>(null);

  const [result, setResult] = React.useState<
    VerifyEnquiryResponseData | VerifySiteVisitResponseData | null
  >(null);

  // Reset transient errors/result when modal re-opens for a different mode or project
  const prevOpenRef = React.useRef(false);
  React.useEffect(() => {
    const justOpened = open && !prevOpenRef.current;
    prevOpenRef.current = open;
    if (justOpened) {
      setError(null);
      setOtpError(null);
      setOtpCode('');
      setOtpToken('');
      setResult(null);
      setStep('form');
    }
  }, [open, mode, projectId]);

  React.useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSec((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSec]);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    const digitsOnly = mobile.replace(/\D/g, '');
    const normalizedMobile =
      digitsOnly.length === 12 && digitsOnly.startsWith('91')
        ? digitsOnly.slice(2)
        : digitsOnly;

    if (trimmedName.length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(normalizedMobile)) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (isSiteVisit && !preferredDate) {
      setError('Please select a preferred visit date.');
      return;
    }
    if (!consentGiven) {
      setError('Please accept the privacy policy and contact consent to continue.');
      return;
    }

    setSubmitting(true);
    try {
      const referralCode = getStoredReferralCode();
      const basePayload = {
        name: trimmedName,
        mobile: normalizedMobile,
        email: email.trim().toLowerCase(),
        notes: notes.trim() || undefined,
        project_id: projectId,
        consent_given: true as const,
        referral_code: referralCode,
        honeypot,
      };

      const res = isSiteVisit
        ? await sendCustomerSiteVisitOtp({
            ...basePayload,
            preferred_date: preferredDate,
            preferred_time: preferredTime,
            visit_mode: visitMode,
          })
        : await sendCustomerEnquiryOtp(basePayload);

      setOtpToken(res.otp_token);
      setOtpCode('');
      setOtpError(null);
      setCooldownSec(60);
      setStep('otp');
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to send verification code. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpError(null);
    if (!/^\d{6}$/.test(otpCode)) {
      setOtpError('Please enter the 6-digit verification code.');
      return;
    }

    setSubmitting(true);
    try {
      const data = isSiteVisit
        ? await verifyCustomerSiteVisitOtp({ otp_token: otpToken, otp: otpCode })
        : await verifyCustomerEnquiryOtp({ otp_token: otpToken, otp: otpCode });
      queryClient.removeQueries({ queryKey: ['customer-account'] });
      setResult(data);
      setStep('confirmation');
    } catch (err) {
      setOtpError(
        err instanceof ApiClientError
          ? err.message
          : 'Verification failed. Please check the code and try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    if (cooldownSec > 0 || !otpToken) return;
    setResending(true);
    setOtpError(null);
    try {
      if (isSiteVisit) {
        await resendCustomerSiteVisitOtp(otpToken);
      } else {
        await resendCustomerEnquiryOtp(otpToken);
      }
      setOtpCode('');
      setCooldownSec(60);
    } catch (err) {
      setOtpError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to resend OTP right now. Please try again.',
      );
    } finally {
      setResending(false);
    }
  };

  const visitResult =
    result && 'site_visit_code' in result ? (result as VerifySiteVisitResponseData) : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-lg overflow-y-auto rounded-2xl p-6">
        {step === 'form' ? (
          <>
            <DialogHeader className="pr-6">
              <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                {isSiteVisit ? 'Request Site Visit' : 'Enquire Now'}
              </p>
              <DialogTitle className="text-xl">{projectName}</DialogTitle>
              <DialogDescription>
                {isSiteVisit
                  ? 'Select your preferred date & time. We will verify your email with a quick OTP.'
                  : 'Verify your email with a one-time code to submit your property enquiry.'}
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={(e) => void handleSendOtp(e)} className="space-y-4">
              {/* Hidden anti-bot honeypot */}
              <div className="hidden" aria-hidden="true">
                <label htmlFor="enquiry-company-website">Website</label>
                <input
                  id="enquiry-company-website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cp03-name">Full Name *</Label>
                <Input
                  id="cp03-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Rahul Sharma"
                  required
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cp03-mobile">Mobile (10 digits) *</Label>
                  <Input
                    id="cp03-mobile"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    pattern="[6-9][0-9]{9}"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="9876543210"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cp03-email">Email Address *</Label>
                  <Input
                    id="cp03-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="rahul@example.com"
                    required
                  />
                </div>
              </div>

              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Info className="h-3.5 w-3.5 shrink-0 text-gold" />
                We&apos;ll verify this email with a 6-digit OTP before submitting.
              </p>

              {isSiteVisit ? (
                <div className="space-y-3 rounded-xl border border-border bg-portal-surface-low p-3.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Preferred Visit Date &amp; Time
                  </p>

                  <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-border bg-card p-1">
                    {(
                      [
                        { id: 'in_person', label: 'In-Person Tour' },
                        { id: 'live_video', label: 'Live Video Tour' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setVisitMode(m.id)}
                        className={`rounded-md px-2 py-1.5 text-xs font-semibold transition-colors ${
                          visitMode === m.id
                            ? 'bg-primary text-primary-foreground'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label className="text-xs">Date *</Label>
                      <StaticDropdown
                        options={dateOptions.map((d) => ({ value: d.value, label: d.label }))}
                        value={preferredDate}
                        onChange={(val) => {
                          if (!val || Array.isArray(val)) return;
                          setPreferredDate(String(val));
                        }}
                        searchable={false}
                        clearable={false}
                        className="h-9 bg-card text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Time (9 AM – 6 PM) *</Label>
                      <StaticDropdown
                        options={SITE_VISIT_TIME_OPTIONS}
                        value={preferredTime}
                        onChange={(val) => {
                          if (!val || Array.isArray(val)) return;
                          setPreferredTime(String(val));
                        }}
                        searchable={false}
                        clearable={false}
                        className="h-9 bg-card text-xs"
                      />
                    </div>
                  </div>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="cp03-notes">
                  {isSiteVisit ? 'Notes (optional)' : 'Message (optional)'}
                </Label>
                <Textarea
                  id="cp03-notes"
                  rows={2}
                  maxLength={1000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={
                    isSiteVisit
                      ? 'Any specific unit or question for the tour...'
                      : 'Interested in 2 BHK / 3 BHK, floor preference...'
                  }
                />
              </div>

              <div className="flex items-start gap-2.5">
                <Checkbox
                  id="cp03-consent"
                  checked={consentGiven}
                  onCheckedChange={(checked) => setConsentGiven(Boolean(checked))}
                  className="mt-0.5"
                />
                <Label
                  htmlFor="cp03-consent"
                  className="cursor-pointer text-xs font-normal leading-relaxed text-muted-foreground"
                >
                  {CONSENT_TEXT}
                </Label>
              </div>

              {error ? <p className="text-xs font-medium text-destructive">{error}</p> : null}

              <div className="flex justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                  disabled={submitting}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Send OTP
                </Button>
              </div>
            </form>
          </>
        ) : step === 'otp' ? (
          <>
            <DialogHeader className="pr-6">
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-verified">
                Step 2 of 2
              </p>
              <DialogTitle className="text-xl">Verify Your Email</DialogTitle>
              <DialogDescription>
                We sent a 6-digit verification code to{' '}
                <span className="font-semibold text-foreground">{email}</span>.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={(e) => void handleVerifyOtp(e)} className="space-y-5 pt-1">
              <OtpDigitInput
                value={otpCode}
                onChange={(val) => {
                  setOtpCode(val);
                  if (otpError) setOtpError(null);
                }}
                disabled={submitting}
                hasError={Boolean(otpError)}
              />

              {otpError ? (
                <p className="text-center text-xs font-medium text-destructive">{otpError}</p>
              ) : null}

              <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
                <span>Didn&apos;t receive the code?</span>
                {cooldownSec > 0 ? (
                  <span className="font-semibold tabular-nums text-foreground">
                    Resend in {cooldownSec}s
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={resending}
                    onClick={() => void handleResendOtp()}
                    className="font-bold text-gold-bronze hover:underline disabled:opacity-50"
                  >
                    {resending ? 'Sending...' : 'Resend OTP'}
                  </button>
                )}
              </div>

              <div className="flex justify-between gap-2 border-t border-border pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setStep('form');
                    setOtpError(null);
                  }}
                  disabled={submitting}
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </Button>
                <Button type="submit" disabled={submitting || otpCode.length < 6}>
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Verify &amp; Submit
                </Button>
              </div>
            </form>
          </>
        ) : (
          <div className="flex flex-col items-center gap-4 py-4 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-tint text-emerald-tint-foreground">
              <CheckCircle2 className="h-8 w-8" />
            </div>

            <div className="space-y-1">
              <h3 className="text-xl font-bold text-foreground">
                {visitResult ? 'Site Visit Requested!' : 'Thank You!'}
              </h3>
              <p className="text-sm text-muted-foreground">
                {result?.message ?? 'Your request has been received.'}
              </p>
            </div>

            <div className="w-full space-y-2 rounded-xl border border-border bg-portal-surface-low p-4 text-left text-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase text-muted-foreground">
                  Reference
                </span>
                <span className="font-mono font-bold text-foreground">{result?.lead_code}</span>
              </div>
              {visitResult ? (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase text-muted-foreground">
                      Site Visit ID
                    </span>
                    <span className="font-mono font-bold text-foreground">
                      {visitResult.site_visit_code}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase text-muted-foreground">
                      Preferred Visit
                    </span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {visitResult.preferred_visit.formatted}
                    </span>
                  </div>
                </>
              ) : null}
            </div>

            {result?.duplicate_status === 'pending_review' && result.duplicate_message ? (
              <p className="w-full rounded-lg border border-gold/40 bg-gold-tint/40 px-3 py-2 text-xs text-gold-tint-foreground">
                {result.duplicate_message}
              </p>
            ) : null}

            <div className="w-full space-y-1.5 rounded-xl bg-muted/50 p-4 text-left text-xs text-muted-foreground">
              <p className="font-bold uppercase tracking-wider text-foreground">What happens next?</p>
              <p className="flex items-start gap-1.5">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-verified" />
                <span>{result?.next_steps}</span>
              </p>
              <p>• You can track this request anytime from your account.</p>
            </div>

            <div className="flex w-full gap-2 pt-1">
              <Button asChild variant="outline" className="flex-1">
                <Link href="/account/enquiries" onClick={() => onOpenChange(false)}>
                  {visitResult ? 'View My Site Visits' : 'View My Enquiries'}
                </Link>
              </Button>
              <Button type="button" className="flex-1" onClick={() => onOpenChange(false)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
