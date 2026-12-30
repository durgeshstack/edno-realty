'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Loader2, X } from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import {
  INDIAN_GSTIN_REGEX,
  INDIAN_MOBILE_REGEX,
  INDIAN_PAN_REGEX,
  normalizeIndianMobile,
} from '@real-estate/validation';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiClientError } from '@/lib/api-client';
import {
  extractFieldErrors,
  FIELD_ERROR_CLASS,
  FIELD_INVALID_BORDER_CLASS,
} from '@/lib/form-errors';
import { cn } from '@/lib/utils';
import { fetchDiscoveryCities, submitBuilderOnboarding } from '../api/discovery.api';

type BuilderType = 'international' | 'national' | 'regional' | 'local';

const BUILDER_TYPE_OPTIONS: DropdownOption<BuilderType>[] = [
  { value: 'international', label: 'International' },
  { value: 'national', label: 'National' },
  { value: 'regional', label: 'Regional' },
  { value: 'local', label: 'Local' },
];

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
  const onClose = React.useCallback(() => onOpenChange(false), [onOpenChange]);
  const [companyName, setCompanyName] = React.useState('');
  const [builderType, setBuilderType] = React.useState<BuilderType>('local');
  const [gstin, setGstin] = React.useState('');
  const [pan, setPan] = React.useState('');
  const [reraNumber, setReraNumber] = React.useState('');
  const [authorizedContact, setAuthorizedContact] = React.useState('');
  const [mobile, setMobile] = React.useState('');
  const [contactEmail, setContactEmail] = React.useState('');
  const [loginEmail, setLoginEmail] = React.useState('');
  const [loginEmailTouched, setLoginEmailTouched] = React.useState(false);
  const [selectedCityId, setSelectedCityId] = React.useState<string>(cityId ? String(cityId) : '');

  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [referenceCode, setReferenceCode] = React.useState<string | null>(null);
  const [sentToEmail, setSentToEmail] = React.useState<string>('');

  const citiesQuery = useQuery({
    queryKey: ['discovery', 'cities'],
    enabled: open,
    queryFn: fetchDiscoveryCities,
    staleTime: 5 * 60 * 1000,
  });

  const cityOptions = React.useMemo<DropdownOption<string>[]>(
    () =>
      (citiesQuery.data ?? []).map((c) => ({
        value: String(c.id),
        label: c.name,
      })),
    [citiesQuery.data],
  );

  React.useEffect(() => {
    if (open && !selectedCityId) {
      if (cityId) {
        setSelectedCityId(String(cityId));
      } else if (citiesQuery.data && citiesQuery.data.length > 0) {
        setSelectedCityId(String(citiesQuery.data[0]!.id));
      }
    }
  }, [citiesQuery.data, cityId, open, selectedCityId]);

  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const clearError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setError(null);
  };

  const resetForm = () => {
    setCompanyName('');
    setBuilderType('local');
    setGstin('');
    setPan('');
    setReraNumber('');
    setAuthorizedContact('');
    setMobile('');
    setContactEmail('');
    setLoginEmail('');
    setLoginEmailTouched(false);
    setFieldErrors({});
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const nextErrors: Record<string, string> = {};
    if (companyName.trim().length < 2) {
      nextErrors.company_name = 'Company name is required.';
    }

    const normalizedGstin = gstin.trim().toUpperCase();
    if (!INDIAN_GSTIN_REGEX.test(normalizedGstin)) {
      nextErrors.gstin = 'Enter a valid 15-character GSTIN (e.g. 08AAACA1234A1Z5).';
    }

    const normalizedPan = pan.trim().toUpperCase();
    if (!INDIAN_PAN_REGEX.test(normalizedPan)) {
      nextErrors.pan = 'Enter a valid 10-character PAN (e.g. AAACA1234A).';
    }

    if (authorizedContact.trim().length < 2) {
      nextErrors.full_name = 'Authorized contact name is required.';
    }

    const normalizedMobile = normalizeIndianMobile(mobile);
    if (!INDIAN_MOBILE_REGEX.test(normalizedMobile)) {
      nextErrors.phone = 'Enter a valid 10-digit Indian mobile number.';
    }

    const cleanContactEmail = contactEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanContactEmail)) {
      nextErrors.contact_email = 'Enter a valid contact email.';
    }

    const cleanLoginEmail = (loginEmail.trim() || cleanContactEmail).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanLoginEmail)) {
      nextErrors.email = 'Enter a valid login email.';
    }

    if (!selectedCityId) {
      nextErrors.city_id = 'Please select an operating city.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const targetCityId = Number(selectedCityId);
      const res = await submitBuilderOnboarding({
        company_name: companyName.trim(),
        builder_type: builderType,
        gstin: normalizedGstin,
        pan: normalizedPan,
        rera_number: reraNumber.trim() || undefined,
        full_name: authorizedContact.trim(),
        phone: normalizedMobile,
        contact_email: cleanContactEmail,
        email: cleanLoginEmail,
        city_id: targetCityId,
        city_ids: [targetCityId],
        notes: [
          'Public Builder Onboarding Form',
          reraNumber.trim() ? `RERA: ${reraNumber.trim().toUpperCase()}` : null,
        ]
          .filter(Boolean)
          .join(' | '),
      });

      setSentToEmail(cleanLoginEmail);
      setReferenceCode(res.reference_code);
      resetForm();
    } catch (err) {
      if (err instanceof ApiClientError) {
        const parsed = extractFieldErrors(err);
        if (Object.keys(parsed.fieldErrors).length > 0) {
          setFieldErrors(parsed.fieldErrors);
        }
        setError(parsed.generalError);
      } else {
        setError('Unable to submit builder onboarding. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="builder-drawer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-5">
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
            <p className="mt-1 text-xs text-muted-foreground">
              Enter company details to create your builder account and receive a 48-hour password setup invite email.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close builder onboarding drawer"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {referenceCode ? (
            <div className="flex flex-col items-center justify-center gap-4 py-12 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-tint text-emerald-tint-foreground">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-lg font-bold text-foreground">
                  Builder Account Created
                </h3>
                <p className="max-w-sm text-sm text-muted-foreground">
                  Reference code:{' '}
                  <span className="font-mono font-bold text-foreground">{referenceCode}</span>
                </p>
                <p className="max-w-sm text-xs text-muted-foreground">
                  We have sent a password setup invite email (valid for 48 hours) to{' '}
                  <strong className="text-foreground">{sentToEmail}</strong>. Use the link in that email to set your password and sign in to the Builder Portal.
                </p>
              </div>
              <Button
                type="button"
                onClick={() => {
                  setReferenceCode(null);
                  setSentToEmail('');
                  onClose();
                }}
                className="mt-2"
              >
                Done
              </Button>
            </div>
          ) : (
            <form
              id="builder-onboarding-form"
              noValidate
              onSubmit={(e) => void handleSubmit(e)}
              className="space-y-4"
            >
              {error ? (
                <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs font-medium text-destructive">
                  {error}
                </div>
              ) : null}

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="onboard-company" className="text-xs font-semibold">
                    Company Name <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="onboard-company"
                    value={companyName}
                    aria-invalid={Boolean(fieldErrors.company_name)}
                    onChange={(e) => {
                      setCompanyName(e.target.value);
                      clearError('company_name');
                    }}
                    placeholder="ABC Developers Pvt. Ltd."
                    className={cn(fieldErrors.company_name && FIELD_INVALID_BORDER_CLASS)}
                  />
                  {fieldErrors.company_name ? (
                    <p className={FIELD_ERROR_CLASS}>{fieldErrors.company_name}</p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">
                    Type <span className="text-destructive">*</span>
                  </Label>
                  <StaticDropdown<BuilderType>
                    options={BUILDER_TYPE_OPTIONS}
                    value={builderType}
                    onChange={(val) => {
                      if (
                        val === 'international' ||
                        val === 'national' ||
                        val === 'regional' ||
                        val === 'local'
                      ) {
                        setBuilderType(val);
                      }
                    }}
                    searchable={false}
                    clearable={false}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="onboard-gstin" className="text-xs font-semibold">
                    GSTIN <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="onboard-gstin"
                    value={gstin}
                    maxLength={15}
                    aria-invalid={Boolean(fieldErrors.gstin)}
                    onChange={(e) => {
                      setGstin(e.target.value.toUpperCase().slice(0, 15));
                      clearError('gstin');
                    }}
                    placeholder="08AAACA1234A1Z5"
                    className={cn(
                      'font-mono uppercase',
                      fieldErrors.gstin && FIELD_INVALID_BORDER_CLASS,
                    )}
                  />
                  {fieldErrors.gstin ? (
                    <p className={FIELD_ERROR_CLASS}>{fieldErrors.gstin}</p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="onboard-pan" className="text-xs font-semibold">
                    PAN <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="onboard-pan"
                    value={pan}
                    maxLength={10}
                    aria-invalid={Boolean(fieldErrors.pan)}
                    onChange={(e) => {
                      setPan(e.target.value.toUpperCase().slice(0, 10));
                      clearError('pan');
                    }}
                    placeholder="AAACA1234A"
                    className={cn(
                      'font-mono uppercase',
                      fieldErrors.pan && FIELD_INVALID_BORDER_CLASS,
                    )}
                  />
                  {fieldErrors.pan ? (
                    <p className={FIELD_ERROR_CLASS}>{fieldErrors.pan}</p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="onboard-rera" className="text-xs font-semibold">
                    RERA Number
                  </Label>
                  <Input
                    id="onboard-rera"
                    value={reraNumber}
                    onChange={(e) => setReraNumber(e.target.value.toUpperCase())}
                    placeholder="Optional"
                    className="font-mono uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="onboard-contact" className="text-xs font-semibold">
                    Authorized Contact <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="onboard-contact"
                    value={authorizedContact}
                    aria-invalid={Boolean(fieldErrors.full_name)}
                    onChange={(e) => {
                      setAuthorizedContact(e.target.value);
                      clearError('full_name');
                    }}
                    placeholder="Director / Owner Name"
                    className={cn(fieldErrors.full_name && FIELD_INVALID_BORDER_CLASS)}
                  />
                  {fieldErrors.full_name ? (
                    <p className={FIELD_ERROR_CLASS}>{fieldErrors.full_name}</p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="onboard-mobile" className="text-xs font-semibold">
                    Contact Mobile <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="onboard-mobile"
                    value={mobile}
                    aria-invalid={Boolean(fieldErrors.phone)}
                    onChange={(e) => {
                      setMobile(e.target.value);
                      clearError('phone');
                    }}
                    placeholder="+91 98290 11220"
                    className={cn(fieldErrors.phone && FIELD_INVALID_BORDER_CLASS)}
                  />
                  {fieldErrors.phone ? (
                    <p className={FIELD_ERROR_CLASS}>{fieldErrors.phone}</p>
                  ) : null}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="onboard-contact-email" className="text-xs font-semibold">
                    Contact Email <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="onboard-contact-email"
                    type="email"
                    value={contactEmail}
                    aria-invalid={Boolean(fieldErrors.contact_email)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setContactEmail(val);
                      if (!loginEmailTouched) setLoginEmail(val);
                      clearError('contact_email');
                    }}
                    placeholder="compliance@company.com"
                    className={cn(fieldErrors.contact_email && FIELD_INVALID_BORDER_CLASS)}
                  />
                  {fieldErrors.contact_email ? (
                    <p className={FIELD_ERROR_CLASS}>{fieldErrors.contact_email}</p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="onboard-login-email" className="text-xs font-semibold">
                    Login Email <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="onboard-login-email"
                    type="email"
                    value={loginEmail}
                    aria-invalid={Boolean(fieldErrors.email)}
                    onChange={(e) => {
                      setLoginEmailTouched(true);
                      setLoginEmail(e.target.value);
                      clearError('email');
                    }}
                    placeholder="owner@company.com"
                    className={cn(fieldErrors.email && FIELD_INVALID_BORDER_CLASS)}
                  />
                  {fieldErrors.email ? (
                    <p className={FIELD_ERROR_CLASS}>{fieldErrors.email}</p>
                  ) : null}
                  <p className="text-[11px] text-muted-foreground">
                    Password setup invite link will be sent here.
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">
                  Operating City <span className="text-destructive">*</span>
                </Label>
                <StaticDropdown<string>
                  options={cityOptions}
                  value={selectedCityId}
                  invalid={Boolean(fieldErrors.city_id)}
                  onChange={(val) => {
                    setSelectedCityId(typeof val === 'string' ? val : '');
                    clearError('city_id');
                  }}
                  placeholder={citiesQuery.isLoading ? 'Loading cities...' : 'Select city'}
                  clearable={false}
                />
                {fieldErrors.city_id ? (
                  <p className={FIELD_ERROR_CLASS}>{fieldErrors.city_id}</p>
                ) : null}
              </div>
            </form>
          )}
        </div>

        {/* Footer */}
        {!referenceCode ? (
          <div className="flex items-center justify-end gap-2.5 border-t border-border px-6 py-4">
            <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="builder-onboarding-form"
              disabled={submitting}
              className="gap-1.5"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {submitting ? 'Submitting & Sending Invite...' : 'Submit & Send Invite Email'}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
