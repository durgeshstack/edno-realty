'use client';

import * as React from 'react';
import { AlertTriangle, Info, Lock } from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import {
  INDIAN_GSTIN_REGEX,
  INDIAN_MOBILE_REGEX,
  INDIAN_PAN_REGEX,
  normalizeIndianMobile,
} from '@real-estate/validation';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { Button } from '@/components/ui/button';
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
import { useCitiesStore } from '@/features/cities/stores/cities-store';
import type { CityRecord } from '@/features/cities/types';
import { ACTIVE_CITIES_LIST } from '../data/mock-builders-data';
import type { BuilderDeleteBlockDetails, BuilderRecord, BuilderType } from '../types';

type MaybePromise<T> = T | Promise<T>;

const TYPE_OPTIONS: DropdownOption<BuilderType>[] = [
  { value: 'national', label: 'National' },
  { value: 'regional', label: 'Regional' },
  { value: 'local', label: 'Local' },
];

export function mergeBuilderCities(storeCities: CityRecord[]): DropdownOption<number>[] {
  const byId = new Map<number, DropdownOption<number>>();
  for (const c of ACTIVE_CITIES_LIST) {
    byId.set(c.id, { value: c.id, label: `${c.name} (${c.state_code})` });
  }
  for (const c of storeCities) {
    if (c.is_deleted || c.status !== 'active') continue;
    byId.set(c.id, { value: c.id, label: `${c.name} (${c.state.code})` });
  }
  return Array.from(byId.values()).sort((a, b) => a.label.localeCompare(b.label));
}

interface AddBuilderModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: {
    name: string;
    type: BuilderType;
    gstin: string;
    pan: string;
    rera_number: string;
    authorized_contact: string;
    contact_mobile: string;
    contact_email: string;
    login_email: string;
    city_ids: number[];
    invite_expiry_hours: number;
  }) => MaybePromise<{ ok: boolean; error?: string }>;
}

export function AddBuilderModal({ open, onOpenChange, onSubmit }: AddBuilderModalProps) {
  const storeCities = useCitiesStore((s) => s.cities);
  const CITY_OPTIONS = React.useMemo(() => mergeBuilderCities(storeCities), [storeCities]);
  const [name, setName] = React.useState('');
  const [type, setType] = React.useState<BuilderType>('regional');
  const [gstin, setGstin] = React.useState('');
  const [pan, setPan] = React.useState('');
  const [reraNumber, setReraNumber] = React.useState('');
  const [authorizedContact, setAuthorizedContact] = React.useState('');
  const [contactMobile, setContactMobile] = React.useState('');
  const [contactEmail, setContactEmail] = React.useState('');
  const [loginEmail, setLoginEmail] = React.useState('');
  const [cityIds, setCityIds] = React.useState<number[]>([]);
  const [expiryHours, setExpiryHours] = React.useState('48');
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<{
    gstin?: string;
    pan?: string;
    contact_mobile?: string;
  }>({});
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setName('');
      setType('regional');
      setGstin('');
      setPan('');
      setReraNumber('');
      setAuthorizedContact('');
      setContactMobile('');
      setContactEmail('');
      setLoginEmail('');
      setCityIds([]);
      setExpiryHours('48');
      setError(null);
      setFieldErrors({});
      setSubmitting(false);
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedMobile = normalizeIndianMobile(contactMobile);
    const normalizedGstin = gstin.trim().toUpperCase();
    const normalizedPan = pan.trim().toUpperCase();
    const nextFieldErrors: { gstin?: string; pan?: string; contact_mobile?: string } = {};

    if (!INDIAN_MOBILE_REGEX.test(normalizedMobile)) {
      nextFieldErrors.contact_mobile =
        'Enter a valid 10-digit Indian mobile number starting with 6-9 (no letters)';
    }
    if (!INDIAN_GSTIN_REGEX.test(normalizedGstin)) {
      nextFieldErrors.gstin = 'Enter a valid 15-character GSTIN (e.g. 08AAACA1234A1Z5)';
    }
    if (!INDIAN_PAN_REGEX.test(normalizedPan)) {
      nextFieldErrors.pan = 'Enter a valid 10-character PAN (e.g. AAACA1234A)';
    }
    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setError('Please fix the highlighted validation errors.');
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    const res = await onSubmit({
      name,
      type,
      gstin: normalizedGstin,
      pan: normalizedPan,
      rera_number: reraNumber,
      authorized_contact: authorizedContact,
      contact_mobile: normalizedMobile,
      contact_email: contactEmail,
      login_email: loginEmail,
      city_ids: cityIds,
      invite_expiry_hours: Number(expiryHours) || 48,
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error ?? 'Failed to onboard builder.');
      return;
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Add Builder</DialogTitle>
          <DialogDescription>
            Invite-based onboarding for a builder company (single Owner login).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="bld-name">
                Company Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="bld-name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError(null);
                }}
                placeholder="ABC Developers"
              />
            </div>
            <div className="space-y-1.5">
              <Label>
                Type <span className="text-destructive">*</span>
              </Label>
              <StaticDropdown<BuilderType>
                options={TYPE_OPTIONS}
                value={type}
                onChange={(val) => {
                  if (val === 'national' || val === 'regional' || val === 'local') setType(val);
                }}
                searchable={false}
                clearable={false}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="bld-gstin">
                GSTIN <span className="text-destructive">*</span>
              </Label>
              <Input
                id="bld-gstin"
                value={gstin}
                maxLength={15}
                onChange={(e) => {
                  setGstin(e.target.value.toUpperCase().slice(0, 15));
                  setFieldErrors((p) => ({ ...p, gstin: undefined }));
                  setError(null);
                }}
                aria-invalid={Boolean(fieldErrors.gstin)}
                placeholder="08AAACA1234A1Z5"
              />
              {fieldErrors.gstin ? (
                <p className="text-[11px] font-medium text-destructive">{fieldErrors.gstin}</p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bld-pan">
                PAN <span className="text-destructive">*</span>
              </Label>
              <Input
                id="bld-pan"
                value={pan}
                maxLength={10}
                onChange={(e) => {
                  setPan(e.target.value.toUpperCase().slice(0, 10));
                  setFieldErrors((p) => ({ ...p, pan: undefined }));
                  setError(null);
                }}
                aria-invalid={Boolean(fieldErrors.pan)}
                placeholder="AAACA1234A"
              />
              {fieldErrors.pan ? (
                <p className="text-[11px] font-medium text-destructive">{fieldErrors.pan}</p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bld-rera">RERA Number</Label>
              <Input
                id="bld-rera"
                value={reraNumber}
                onChange={(e) => setReraNumber(e.target.value)}
                placeholder="Optional (stored only)"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="bld-contact">
                Authorized Contact <span className="text-destructive">*</span>
              </Label>
              <Input
                id="bld-contact"
                value={authorizedContact}
                onChange={(e) => setAuthorizedContact(e.target.value)}
                placeholder="Mr. Sharma"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bld-mobile">
                Contact Mobile <span className="text-destructive">*</span>
              </Label>
              <Input
                id="bld-mobile"
                type="tel"
                inputMode="numeric"
                maxLength={16}
                autoComplete="tel"
                value={contactMobile}
                onChange={(e) => {
                  const raw = e.target.value;
                  setContactMobile(raw);
                  const normalized = normalizeIndianMobile(raw);
                  if (raw.trim() && !INDIAN_MOBILE_REGEX.test(normalized) && /[a-zA-Z]/.test(raw)) {
                    setFieldErrors((p) => ({
                      ...p,
                      contact_mobile: 'Mobile number cannot contain letters',
                    }));
                  } else {
                    setFieldErrors((p) => ({ ...p, contact_mobile: undefined }));
                  }
                  setError(null);
                }}
                aria-invalid={Boolean(fieldErrors.contact_mobile)}
                placeholder="9876543210 or +91 9876543210"
              />
              {fieldErrors.contact_mobile ? (
                <p className="text-[11px] font-medium text-destructive">
                  {fieldErrors.contact_mobile}
                </p>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="bld-contact-email">
                Contact Email <span className="text-destructive">*</span>
              </Label>
              <Input
                id="bld-contact-email"
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="info@abcdev.com"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bld-login-email">
                Login Email (unique) <span className="text-destructive">*</span>
              </Label>
              <Input
                id="bld-login-email"
                type="email"
                value={loginEmail}
                onChange={(e) => {
                  setLoginEmail(e.target.value);
                  setError(null);
                }}
                placeholder="owner@abcdev.com"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Cities (Optional — multi-select)</Label>
              <StaticDropdown<number>
                options={CITY_OPTIONS}
                value={cityIds.length > 0 ? cityIds : null}
                multiple
                onChange={(val) => {
                  const next = Array.isArray(val)
                    ? val.map(Number)
                    : typeof val === 'number'
                      ? [val]
                      : [];
                  setCityIds(next);
                }}
                placeholder="Map cities later..."
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bld-expiry">Invite Expiry (hrs)</Label>
              <Input
                id="bld-expiry"
                type="number"
                min={24}
                max={168}
                value={expiryHours}
                onChange={(e) => setExpiryHours(e.target.value)}
              />
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
            <span>
              Invite email will be sent to <strong>Login Email</strong>. Contact email may match
              login email. Builder Owner will set their password to activate the account.
            </span>
          </div>

          {error ? <p className="text-xs font-medium text-destructive">{error}</p> : null}

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>{submitting ? 'Sending...' : 'Send Invite'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface EditBuilderModalProps {
  builder: BuilderRecord | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (
    builderId: number,
    input: {
      name: string;
      type: BuilderType;
      gstin: string;
      pan: string;
      rera_number: string;
      authorized_contact: string;
      contact_mobile: string;
      contact_email: string;
      login_email: string;
    },
  ) => MaybePromise<{ ok: boolean; error?: string }>;
}

export function EditBuilderModal({ builder, onOpenChange, onSubmit }: EditBuilderModalProps) {
  const [name, setName] = React.useState('');
  const [type, setType] = React.useState<BuilderType>('regional');
  const [gstin, setGstin] = React.useState('');
  const [pan, setPan] = React.useState('');
  const [reraNumber, setReraNumber] = React.useState('');
  const [authorizedContact, setAuthorizedContact] = React.useState('');
  const [contactMobile, setContactMobile] = React.useState('');
  const [contactEmail, setContactEmail] = React.useState('');
  const [loginEmail, setLoginEmail] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<{
    gstin?: string;
    pan?: string;
    contact_mobile?: string;
  }>({});
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (builder) {
      setName(builder.name);
      setType(builder.type);
      setGstin(builder.gstin);
      setPan(builder.pan);
      setReraNumber(builder.rera_number);
      setAuthorizedContact(builder.authorized_contact);
      setContactMobile(builder.contact_mobile);
      setContactEmail(builder.contact_email);
      setLoginEmail(builder.login_email);
      setError(null);
      setFieldErrors({});
      setSubmitting(false);
    }
  }, [builder]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!builder) return;
    const normalizedMobile = normalizeIndianMobile(contactMobile);
    const normalizedGstin = gstin.trim().toUpperCase();
    const normalizedPan = pan.trim().toUpperCase();
    const nextFieldErrors: { gstin?: string; pan?: string; contact_mobile?: string } = {};

    if (!INDIAN_MOBILE_REGEX.test(normalizedMobile)) {
      nextFieldErrors.contact_mobile =
        'Enter a valid 10-digit Indian mobile number starting with 6-9 (no letters)';
    }
    if (!INDIAN_GSTIN_REGEX.test(normalizedGstin)) {
      nextFieldErrors.gstin = 'Enter a valid 15-character GSTIN (e.g. 08AAACA1234A1Z5)';
    }
    if (!INDIAN_PAN_REGEX.test(normalizedPan)) {
      nextFieldErrors.pan = 'Enter a valid 10-character PAN (e.g. AAACA1234A)';
    }
    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setError('Please fix the highlighted validation errors.');
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    const res = await onSubmit(builder.id, {
      name,
      type,
      gstin: normalizedGstin,
      pan: normalizedPan,
      rera_number: reraNumber,
      authorized_contact: authorizedContact,
      contact_mobile: normalizedMobile,
      contact_email: contactEmail,
      login_email: loginEmail,
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error ?? 'Failed to update builder.');
      return;
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={Boolean(builder)} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Edit Builder — {builder?.name}</DialogTitle>
          <DialogDescription>Builder code is locked after creation.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1.5">
            <Label className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Lock className="h-3 w-3" /> Builder Code (locked)
            </Label>
            <Input value={builder?.builder_code ?? ''} disabled className="bg-muted/50 text-xs" />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="edit-bld-name">Company Name</Label>
              <Input
                id="edit-bld-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Type</Label>
              <StaticDropdown<BuilderType>
                options={TYPE_OPTIONS}
                value={type}
                onChange={(val) => {
                  if (val === 'national' || val === 'regional' || val === 'local') setType(val);
                }}
                searchable={false}
                clearable={false}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="edit-bld-gstin">GSTIN</Label>
              <Input
                id="edit-bld-gstin"
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase().slice(0, 15))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-bld-pan">PAN</Label>
              <Input
                id="edit-bld-pan"
                value={pan}
                onChange={(e) => setPan(e.target.value.toUpperCase().slice(0, 10))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-bld-rera">RERA Number</Label>
              <Input
                id="edit-bld-rera"
                value={reraNumber}
                onChange={(e) => setReraNumber(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="edit-bld-contact">Authorized Contact</Label>
              <Input
                id="edit-bld-contact"
                value={authorizedContact}
                onChange={(e) => setAuthorizedContact(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-bld-mobile">Contact Mobile</Label>
              <Input
                id="edit-bld-mobile"
                type="tel"
                inputMode="numeric"
                maxLength={16}
                autoComplete="tel"
                value={contactMobile}
                onChange={(e) => {
                  const raw = e.target.value;
                  setContactMobile(raw);
                  const normalized = normalizeIndianMobile(raw);
                  if (raw.trim() && !INDIAN_MOBILE_REGEX.test(normalized) && /[a-zA-Z]/.test(raw)) {
                    setFieldErrors((p) => ({
                      ...p,
                      contact_mobile: 'Mobile number cannot contain letters',
                    }));
                  } else {
                    setFieldErrors((p) => ({ ...p, contact_mobile: undefined }));
                  }
                  setError(null);
                }}
                aria-invalid={Boolean(fieldErrors.contact_mobile)}
              />
              {fieldErrors.contact_mobile ? (
                <p className="text-[11px] font-medium text-destructive">
                  {fieldErrors.contact_mobile}
                </p>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="edit-bld-cemail">Contact Email</Label>
              <Input
                id="edit-bld-cemail"
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-bld-lemail">Login Email</Label>
              <Input
                id="edit-bld-lemail"
                type="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
              />
            </div>
          </div>

          {error ? <p className="text-xs font-medium text-destructive">{error}</p> : null}

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>{submitting ? 'Saving...' : 'Save Changes'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface AddBuilderCitiesModalProps {
  builder: BuilderRecord | null;
  onOpenChange: (open: boolean) => void;
  onAddCities: (builderId: number, cityIds: number[]) => void;
}

export function AddBuilderCitiesModal({
  builder,
  onOpenChange,
  onAddCities,
}: AddBuilderCitiesModalProps) {
  const storeCities = useCitiesStore((s) => s.cities);
  const CITY_OPTIONS = React.useMemo(() => mergeBuilderCities(storeCities), [storeCities]);
  const [selectedIds, setSelectedIds] = React.useState<number[]>([]);

  React.useEffect(() => {
    if (builder) setSelectedIds([]);
  }, [builder]);

  const availableOptions = React.useMemo(() => {
    if (!builder) return [];
    const mapped = new Set(builder.cities.map((c) => c.id));
    return CITY_OPTIONS.filter((opt) => !mapped.has(opt.value));
  }, [builder, CITY_OPTIONS]);

  return (
    <Dialog open={Boolean(builder)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add Cities — {builder?.name}</DialogTitle>
          <DialogDescription>Select one or more active cities to map.</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {availableOptions.length > 0 ? (
            <StaticDropdown<number>
              options={availableOptions}
              value={selectedIds.length > 0 ? selectedIds : null}
              multiple
              onChange={(val) => {
                const next = Array.isArray(val)
                  ? val.map(Number)
                  : typeof val === 'number'
                    ? [val]
                    : [];
                setSelectedIds(next);
              }}
              placeholder="Choose cities..."
            />
          ) : (
            <p className="text-sm text-muted-foreground">All active cities are already mapped.</p>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={() => {
              if (builder) onAddCities(builder.id, selectedIds);
              onOpenChange(false);
            }}
          >
            Add Cities
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface DeleteBuilderBlockedModalProps {
  blocked: { name: string; details: BuilderDeleteBlockDetails } | null;
  onOpenChange: (open: boolean) => void;
}

export function DeleteBuilderBlockedModal({
  blocked,
  onOpenChange,
}: DeleteBuilderBlockedModalProps) {
  return (
    <Dialog open={Boolean(blocked)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-warning" />
            Cannot Delete &ldquo;{blocked?.name}&rdquo;
          </DialogTitle>
          <DialogDescription>
            Archive published projects and complete/cancel active bookings before deleting.
          </DialogDescription>
        </DialogHeader>

        {blocked ? (
          <div className="space-y-1.5 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm tabular-nums">
            {blocked.details.published_projects_count > 0 ? (
              <p>
                • <strong>{blocked.details.published_projects_count}</strong> published project(s)
              </p>
            ) : null}
            {blocked.details.active_bookings_count > 0 ? (
              <p>
                • <strong>{blocked.details.active_bookings_count}</strong> active booking(s)
              </p>
            ) : null}
          </div>
        ) : null}

        <DialogFooter>
          <Button type="button" onClick={() => onOpenChange(false)}>
            Understood
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
