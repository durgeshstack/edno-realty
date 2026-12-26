'use client';

import * as React from 'react';
import { CheckCircle2, FileUp, Loader2, X } from 'lucide-react';
import {
  INDIAN_GSTIN_REGEX,
  INDIAN_MOBILE_REGEX,
  INDIAN_PAN_REGEX,
  normalizeIndianMobile,
} from '@real-estate/validation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiClientError } from '@/lib/api-client';
import { submitCustomerEnquiry } from '../api/discovery.api';

interface BuilderOnboardingDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cityId?: number;
}

export function BuilderOnboardingDrawer({
  open,
  onOpenChange,
  cityId,
}: BuilderOnboardingDrawerProps) {
  const [companyName, setCompanyName] = React.useState('');
  const [directorName, setDirectorName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [mobile, setMobile] = React.useState('');
  const [gstin, setGstin] = React.useState('');
  const [pan, setPan] = React.useState('');
  const [reraNumber, setReraNumber] = React.useState('');
  const [agreementFileName, setAgreementFileName] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<{
    mobile?: string;
    gstin?: string;
    pan?: string;
  }>({});
  const [referenceCode, setReferenceCode] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) {
      setError(null);
      setFieldErrors({});
      setReferenceCode(null);
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const normalizedMobile = normalizeIndianMobile(mobile);
    const normalizedGstin = gstin.trim().toUpperCase();
    const normalizedPan = pan.trim().toUpperCase();
    const nextErrors: { mobile?: string; gstin?: string; pan?: string } = {};

    if (!INDIAN_MOBILE_REGEX.test(normalizedMobile)) {
      nextErrors.mobile = 'Enter a valid 10-digit Indian mobile number starting with 6-9.';
    }
    if (!INDIAN_GSTIN_REGEX.test(normalizedGstin)) {
      nextErrors.gstin = 'Enter a valid 15-character GSTIN (e.g. 08AABCA4829K1Z5).';
    }
    if (normalizedPan && !INDIAN_PAN_REGEX.test(normalizedPan)) {
      nextErrors.pan = 'Enter a valid 10-character PAN (e.g. AAACA1234A).';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setError('Please fix the highlighted validation errors.');
      return;
    }
    if (companyName.trim().length < 2 || directorName.trim().length < 2) {
      setError('Please enter both company name and authorized director name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid corporate email address.');
      return;
    }
    if (reraNumber.trim().length < 3) {
      setError('Please enter your RERA Registration ID.');
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const notes = [
        '[Builder Onboarding Application]',
        `Company: ${companyName.trim()}`,
        `Director: ${directorName.trim()}`,
        `GSTIN: ${normalizedGstin}`,
        `RERA ID: ${reraNumber.trim().toUpperCase()}`,
        normalizedPan ? `PAN: ${normalizedPan}` : null,
        agreementFileName ? `Agreement PDF: ${agreementFileName}` : null,
      ]
        .filter(Boolean)
        .join(' | ');

      const res = await submitCustomerEnquiry({
        full_name: directorName.trim(),
        email: email.trim(),
        phone: normalizedMobile,
        city_id: cityId,
        notes,
      });

      setReferenceCode(res.reference_code);
      setCompanyName('');
      setDirectorName('');
      setEmail('');
      setMobile('');
      setGstin('');
      setPan('');
      setReraNumber('');
      setAgreementFileName(null);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to submit builder application. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="builder-drawer-title"
      onClick={() => onOpenChange(false)}
    >
      <div
        className="flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-border bg-card shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-border bg-card px-6 py-5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
              Single-Login Owner Portal
            </p>
            <h2
              id="builder-drawer-title"
              className="mt-1 text-xl font-bold tracking-tight text-foreground"
            >
              Builder Onboarding
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Submit RERA &amp; GST credentials for dual-control verification.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Close builder onboarding drawer"
            onClick={() => onOpenChange(false)}
            className="h-9 w-9 shrink-0 rounded-full"
          >
            <X className="h-4 w-4" />
          </Button>
        </header>

        {referenceCode ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-8 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-tint text-emerald-tint-foreground">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h3 className="text-xl font-bold text-foreground">Builder Dossier Submitted</h3>
            <p className="max-w-sm text-sm text-muted-foreground">
              Reference{' '}
              <span className="font-mono font-semibold text-foreground">{referenceCode}</span>. Your
              RERA &amp; GST credentials are queued for dual-control compliance review. Single-login
              owner credentials will be issued within 24 hours.
            </p>
            <Button type="button" onClick={() => onOpenChange(false)} className="mt-2">
              Return to Portal
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-1 flex-col gap-4 p-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label
                  htmlFor="ob-bld-company"
                  className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  Company Name *
                </Label>
                <Input
                  id="ob-bld-company"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Ashadeep Buildcon Pvt. Ltd."
                  className="h-10 bg-background focus-visible:border-gold focus-visible:ring-gold"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label
                  htmlFor="ob-bld-owner"
                  className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  Owner / Authorized Director *
                </Label>
                <Input
                  id="ob-bld-owner"
                  value={directorName}
                  onChange={(e) => setDirectorName(e.target.value)}
                  placeholder="Rajendra Agarwal"
                  className="h-10 bg-background focus-visible:border-gold focus-visible:ring-gold"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label
                  htmlFor="ob-bld-email"
                  className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  Corporate Email *
                </Label>
                <Input
                  id="ob-bld-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="compliance@ashadeep.in"
                  className="h-10 bg-background focus-visible:border-gold focus-visible:ring-gold"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label
                  htmlFor="ob-bld-mobile"
                  className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  Mobile Number *
                </Label>
                <Input
                  id="ob-bld-mobile"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  pattern="[6-9][0-9]{9}"
                  autoComplete="tel"
                  value={mobile}
                  onChange={(e) => {
                    setMobile(e.target.value.replace(/\D/g, '').slice(0, 10));
                    setFieldErrors((p) => ({ ...p, mobile: undefined }));
                    setError(null);
                  }}
                  aria-invalid={Boolean(fieldErrors.mobile)}
                  placeholder="+91 98290 11220"
                  className="h-10 bg-background tabular-nums focus-visible:border-gold focus-visible:ring-gold"
                  required
                />
                {fieldErrors.mobile ? (
                  <p className="text-[11px] font-medium text-destructive">{fieldErrors.mobile}</p>
                ) : null}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label
                  htmlFor="ob-bld-gstin"
                  className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  GSTIN *
                </Label>
                <Input
                  id="ob-bld-gstin"
                  value={gstin}
                  maxLength={15}
                  onChange={(e) => {
                    setGstin(e.target.value.toUpperCase().slice(0, 15));
                    setFieldErrors((p) => ({ ...p, gstin: undefined }));
                    setError(null);
                  }}
                  aria-invalid={Boolean(fieldErrors.gstin)}
                  placeholder="08AABCA4829K1Z5"
                  className="h-10 bg-background font-mono uppercase focus-visible:border-gold focus-visible:ring-gold"
                  required
                />
                {fieldErrors.gstin ? (
                  <p className="text-[11px] font-medium text-destructive">{fieldErrors.gstin}</p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label
                  htmlFor="ob-bld-rera"
                  className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  RERA Registration ID *
                </Label>
                <Input
                  id="ob-bld-rera"
                  value={reraNumber}
                  maxLength={100}
                  onChange={(e) => {
                    setReraNumber(e.target.value.toUpperCase());
                    setError(null);
                  }}
                  placeholder="RAJ/P/2026/2481"
                  className="h-10 bg-background font-mono uppercase focus-visible:border-gold focus-visible:ring-gold"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="ob-bld-pan"
                className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
              >
                Company PAN (optional)
              </Label>
              <Input
                id="ob-bld-pan"
                value={pan}
                maxLength={10}
                onChange={(e) => {
                  setPan(e.target.value.toUpperCase().slice(0, 10));
                  setFieldErrors((p) => ({ ...p, pan: undefined }));
                  setError(null);
                }}
                aria-invalid={Boolean(fieldErrors.pan)}
                placeholder="AAACA1234A"
                className="h-10 bg-background font-mono uppercase focus-visible:border-gold focus-visible:ring-gold"
              />
              {fieldErrors.pan ? (
                <p className="text-[11px] font-medium text-destructive">{fieldErrors.pan}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Signed Platform Agreement (PDF)
              </span>
              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-md border border-dashed border-border bg-portal-surface-low px-4 py-3 transition-colors hover:border-gold">
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  <FileUp className="h-4 w-4 text-gold-bronze" />
                  <span className="truncate">
                    {agreementFileName ?? 'Upload executed builder mandate & RERA certificate'}
                  </span>
                </span>
                <span className="shrink-0 rounded border border-border bg-card px-3 py-1 text-[11px] font-semibold text-foreground">
                  Browse File
                </span>
                <input
                  type="file"
                  accept=".pdf"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    setAgreementFileName(file ? file.name : null);
                  }}
                />
              </label>
            </div>

            {error ? <p className="text-xs font-medium text-destructive">{error}</p> : null}

            <div className="mt-auto flex items-center justify-end gap-2.5 border-t border-border pt-4">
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
                Submit Builder Application
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
