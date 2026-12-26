'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Info,
  Loader2,
  MapPin,
  ShieldCheck,
  Video,
} from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { fetchDiscoveryProjects } from '@/features/discovery/api/discovery.api';
import {
  buildUpcomingDateOptions,
  resendCustomerSiteVisitOtp,
  sendCustomerSiteVisitOtp,
  SITE_VISIT_TIME_OPTIONS,
  verifyCustomerSiteVisitOtp,
  type VerifySiteVisitResponseData,
} from '@/features/customer-enquiry/api/customer-enquiry.api';
import { OtpDigitInput } from '@/features/customer-enquiry/components/otp-digit-input';
import { getStoredReferralCode } from '@/features/customer-enquiry/utils/referral';
import { ApiClientError } from '@/lib/api-client';
import { cn } from '@/lib/utils';

interface BookSiteVisitDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultProjectId?: number | null;
  customer: {
    name: string;
    email: string;
    mobile: string | null;
  };
}

type DrawerStep = 'form' | 'otp' | 'success';

const RESEND_COOLDOWN_SECONDS = 60;

export function BookSiteVisitDrawer({
  open,
  onOpenChange,
  defaultProjectId,
  customer,
}: BookSiteVisitDrawerProps) {
  const queryClient = useQueryClient();

  const dateOptions = React.useMemo(() => buildUpcomingDateOptions(30), []);
  const projectDropdownQuery = useQuery({
    queryKey: ['discovery', 'projects', 'book-visit-options'],
    queryFn: () => fetchDiscoveryProjects({ page: 1, limit: 50, sort_by: 'name' }),
    enabled: open,
    staleTime: 2 * 60 * 1000,
  });

  const projectOptions = React.useMemo<DropdownOption<number>[]>(() => {
    const items = projectDropdownQuery.data?.results ?? [];
    return items.map((p) => ({
      value: p.id,
      label: `${p.name}${p.location ? ` — ${p.location}` : p.city?.name ? ` — ${p.city.name}` : ''}`,
    }));
  }, [projectDropdownQuery.data]);

  const [step, setStep] = React.useState<DrawerStep>('form');
  const [projectId, setProjectId] = React.useState<number | null>(defaultProjectId ?? null);
  const [preferredDate, setPreferredDate] = React.useState<string>(dateOptions[0]?.value ?? '');
  const [preferredTime, setPreferredTime] = React.useState<string>('10:30');
  const [visitMode, setVisitMode] = React.useState<'in_person' | 'live_video'>('in_person');
  const [notes, setNotes] = React.useState('');
  const [name, setName] = React.useState(customer.name);
  const [mobile, setMobile] = React.useState(customer.mobile ?? '');
  const [email, setEmail] = React.useState(customer.email);
  const [consentGiven, setConsentGiven] = React.useState(true);
  const [honeypot, setHoneypot] = React.useState('');

  const [otpToken, setOtpToken] = React.useState('');
  const [otpCode, setOtpCode] = React.useState('');
  const [resendCooldown, setResendCooldown] = React.useState(0);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<VerifySiteVisitResponseData | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setStep('form');
    setProjectId(defaultProjectId ?? null);
    setPreferredDate(dateOptions[0]?.value ?? '');
    setPreferredTime('10:30');
    setVisitMode('in_person');
    setNotes('');
    setName(customer.name);
    setMobile(customer.mobile ?? '');
    setEmail(customer.email);
    setConsentGiven(true);
    setHoneypot('');
    setOtpToken('');
    setOtpCode('');
    setResendCooldown(0);
    setError(null);
    setResult(null);
  }, [open, defaultProjectId, customer.email, customer.mobile, customer.name, dateOptions]);

  React.useEffect(() => {
    if (open && !projectId && projectOptions.length > 0 && !defaultProjectId) {
      setProjectId(projectOptions[0]!.value);
    }
  }, [open, projectId, projectOptions, defaultProjectId]);

  React.useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!projectId) {
      setError('Please select a project to visit.');
      return;
    }
    const cleanMobile = mobile.replace(/\D/g, '').slice(-10);
    if (cleanMobile.length !== 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!name.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }
    if (!consentGiven) {
      setError('Please accept the consent statement to continue.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await sendCustomerSiteVisitOtp({
        project_id: projectId,
        name: name.trim(),
        mobile: cleanMobile,
        email: email.trim().toLowerCase(),
        preferred_date: preferredDate,
        preferred_time: preferredTime,
        visit_mode: visitMode,
        notes: notes.trim() || undefined,
        consent_given: true,
        referral_code: getStoredReferralCode(),
        honeypot: honeypot || undefined,
      });
      setOtpToken(res.otp_token);
      setOtpCode('');
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      setStep('otp');
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to send OTP right now. Please retry.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    if (!otpToken || resendCooldown > 0 || isSubmitting) return;
    setError(null);
    setIsSubmitting(true);
    try {
      await resendCustomerSiteVisitOtp(otpToken);
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to resend OTP.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otpCode.length < 6) {
      setError('Please enter all 6 digits of your verification code.');
      return;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      const verified = await verifyCustomerSiteVisitOtp({ otp_token: otpToken, otp: otpCode });
      setResult(verified);
      setStep('success');
      await queryClient.invalidateQueries({ queryKey: ['customer-account'] });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Invalid or expired OTP.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent
        side="right"
        className="flex h-full w-full max-w-md flex-col overflow-hidden border-l border-border bg-card p-0"
      >
        <div className="border-b border-border px-6 py-5 pr-12">
          <DrawerHeader>
            <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
              Guided Tour Request
            </p>
            <DrawerTitle className="text-xl font-bold text-foreground">
              {step === 'success' ? 'Site Visit Requested' : 'Book Site Visit'}
            </DrawerTitle>
          </DrawerHeader>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {step === 'form' ? (
            <form id="book-site-visit-drawer-form" onSubmit={(e) => void handleSendOtp(e)} className="space-y-4">
              {/* Honeypot */}
              <input
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
                className="hidden"
                aria-hidden="true"
              />

              <div className="space-y-1.5">
                <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Select Project *
                </Label>
                <StaticDropdown
                  options={projectOptions}
                  value={projectId}
                  onChange={(val) => setProjectId(typeof val === 'number' ? val : null)}
                  isLoading={projectDropdownQuery.isLoading}
                  placeholder="Choose a verified project"
                  searchPlaceholder="Search project name..."
                  clearable={false}
                  className="bg-background"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Preferred Date *
                  </Label>
                  <StaticDropdown
                    options={dateOptions.map((d) => ({ value: d.value, label: d.short }))}
                    value={preferredDate}
                    onChange={(val) => {
                      if (typeof val === 'string') setPreferredDate(val);
                    }}
                    searchable={false}
                    clearable={false}
                    className="bg-background"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Time Slot *
                  </Label>
                  <StaticDropdown
                    options={SITE_VISIT_TIME_OPTIONS}
                    value={preferredTime}
                    onChange={(val) => {
                      if (typeof val === 'string') setPreferredTime(val);
                    }}
                    searchable={false}
                    clearable={false}
                    className="bg-background"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Visit Mode
                </Label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setVisitMode('in_person')}
                    className={cn(
                      'inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors',
                      visitMode === 'in_person'
                        ? 'border-gold bg-gold-tint text-gold-tint-foreground'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    In-Person Visit
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisitMode('live_video')}
                    className={cn(
                      'inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors',
                      visitMode === 'live_video'
                        ? 'border-gold bg-gold-tint text-gold-tint-foreground'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <Video className="h-3.5 w-3.5" />
                    Live Video Tour
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-portal-surface-low p-3.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Contact Details (OTP Sent to Email)
                </p>
                <div className="space-y-1">
                  <Label htmlFor="sv-name" className="text-xs">Full Name *</Label>
                  <Input
                    id="sv-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="h-9 bg-background"
                  />
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="sv-mobile" className="text-xs">Mobile (10 digits) *</Label>
                    <Input
                      id="sv-mobile"
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      pattern="[6-9][0-9]{9}"
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder="98XXXXXXXX"
                      required
                      className="h-9 bg-background tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="sv-email" className="text-xs">Email *</Label>
                    <Input
                      id="sv-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      className="h-9 bg-background"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sv-notes" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Pickup / Visit Notes
                </Label>
                <Textarea
                  id="sv-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional pickup point, preferred floor, or unit configuration..."
                  className="bg-background"
                />
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border bg-portal-surface-low p-3 text-xs text-muted-foreground">
                <Checkbox
                  checked={consentGiven}
                  onCheckedChange={(checked) => setConsentGiven(Boolean(checked))}
                  className="mt-0.5"
                />
                <span>
                  I authorize EDNO Realty&apos;s team to contact me regarding this site visit request.
                </span>
              </label>

              <div className="flex items-start gap-2 rounded-lg bg-emerald-tint px-3.5 py-2.5 text-xs text-emerald-tint-foreground">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-emerald-verified" />
                <span>
                  Our team will confirm gate access &amp; tour timing shortly. Zero online fees required.
                </span>
              </div>

              {error ? (
                <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
                  {error}
                </p>
              ) : null}
            </form>
          ) : step === 'otp' ? (
            <form id="book-site-visit-otp-form" onSubmit={(e) => void handleVerifyOtp(e)} className="space-y-5">
              <div className="flex items-start gap-3 rounded-xl border border-border bg-portal-surface-low p-4">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-verified" />
                <div className="space-y-1 text-xs">
                  <p className="font-bold text-foreground">Verify your email to confirm request</p>
                  <p className="text-muted-foreground">
                    We sent a 6-digit verification code to{' '}
                    <span className="font-semibold text-foreground">{email}</span>.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Enter 6-digit OTP
                </Label>
                <OtpDigitInput
                  value={otpCode}
                  onChange={setOtpCode}
                  disabled={isSubmitting}
                  hasError={Boolean(error)}
                />
              </div>

              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setStep('form');
                  }}
                  className="inline-flex items-center gap-1 font-semibold hover:text-foreground"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Edit details
                </button>
                <button
                  type="button"
                  disabled={resendCooldown > 0 || isSubmitting}
                  onClick={() => void handleResendOtp()}
                  className="font-semibold text-gold-bronze hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}
                </button>
              </div>

              {error ? (
                <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
                  {error}
                </p>
              ) : null}
            </form>
          ) : result ? (
            <div className="space-y-5 py-2">
              <div className="flex flex-col items-center rounded-2xl border border-emerald-verified/30 bg-emerald-tint/60 px-5 py-6 text-center">
                <CheckCircle2 className="h-10 w-10 text-emerald-verified" />
                <h3 className="mt-3 text-lg font-bold text-foreground">
                  Site Visit Request Submitted!
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">{result.next_steps}</p>
              </div>

              <dl className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-portal-surface-low text-sm">
                <div className="flex items-center justify-between px-4 py-3">
                  <dt className="text-muted-foreground">Visit Code</dt>
                  <dd className="font-mono font-bold tabular-nums text-foreground">
                    {result.site_visit_code}
                  </dd>
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <dt className="text-muted-foreground">Enquiry Code</dt>
                  <dd className="font-mono font-semibold tabular-nums text-foreground">
                    {result.lead_code}
                  </dd>
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <dt className="text-muted-foreground">Project</dt>
                  <dd className="max-w-[60%] truncate text-right font-semibold text-foreground">
                    {result.project.name}
                  </dd>
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <dt className="text-muted-foreground">Preferred Slot</dt>
                  <dd className="text-right font-semibold tabular-nums text-foreground">
                    {result.preferred_visit.formatted}
                  </dd>
                </div>
              </dl>

              <div className="flex flex-col gap-2">
                <Button asChild className="w-full">
                  <Link href="/account/site-visits" onClick={() => onOpenChange(false)}>
                    <Calendar className="h-4 w-4" />
                    View My Site Visits
                  </Link>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => onOpenChange(false)}
                >
                  Back to Dashboard
                </Button>
              </div>
            </div>
          ) : null}
        </div>

        {step !== 'success' ? (
          <div className="border-t border-border bg-card px-6 py-4">
            {step === 'form' ? (
              <Button
                type="submit"
                form="book-site-visit-drawer-form"
                disabled={isSubmitting || projectDropdownQuery.isLoading}
                className="w-full"
              >
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Calendar className="h-4 w-4" />}
                Send OTP &amp; Request Visit
              </Button>
            ) : (
              <Button
                type="submit"
                form="book-site-visit-otp-form"
                disabled={isSubmitting || otpCode.length < 6}
                className="w-full"
              >
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                Verify &amp; Confirm Visit
              </Button>
            )}
          </div>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}
