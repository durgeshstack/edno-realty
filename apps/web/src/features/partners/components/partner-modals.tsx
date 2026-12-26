'use client';

import * as React from 'react';
import { AlertTriangle, Building2, Lock, User } from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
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
import { cn } from '@/lib/utils';
import { useCitiesStore } from '@/features/cities/stores/cities-store';
import type { CityRecord } from '@/features/cities/types';
import { PARTNER_CITIES_CATALOG, formatINR, isValidIFSC, isValidPAN } from '../data/mock-partners-data';
import type { PartnerCategory, PartnerDeleteBlockDetails, PartnerRecord } from '../types';

type MaybePromise<T> = T | Promise<T>;

export function mergePartnerCities(storeCities: CityRecord[]): { id: number; name: string; state_code: string }[] {
  const byId = new Map<number, { id: number; name: string; state_code: string }>();
  for (const c of PARTNER_CITIES_CATALOG) byId.set(c.id, c);
  for (const c of storeCities) {
    if (c.is_deleted || c.status !== 'active') continue;
    byId.set(c.id, { id: c.id, name: c.name, state_code: c.state.code });
  }
  return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name));
}

interface DirectCreatePartnerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: {
    category: PartnerCategory;
    name: string;
    email: string;
    mobile: string;
    business_name: string;
    gstin: string;
    business_address: string;
    rera_agent_number: string;
    pan: string;
    bank_account_name: string;
    bank_account_number: string;
    bank_ifsc: string;
    bank_name: string;
    city_ids: number[];
  }) => MaybePromise<{ ok: boolean; error?: string }>;
}

export function DirectCreatePartnerModal({
  open,
  onOpenChange,
  onSubmit,
}: DirectCreatePartnerModalProps): React.JSX.Element {
  const storeCities = useCitiesStore((s) => s.cities);
  const CITY_OPTIONS = React.useMemo<DropdownOption<number>[]>(
    () => mergePartnerCities(storeCities).map((c) => ({ value: c.id, label: `${c.name} (${c.state_code})` })),
    [storeCities],
  );
  const [category, setCategory] = React.useState<PartnerCategory>('professional');
  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [mobile, setMobile] = React.useState('');
  const [businessName, setBusinessName] = React.useState('');
  const [gstin, setGstin] = React.useState('');
  const [businessAddress, setBusinessAddress] = React.useState('');
  const [reraAgentNumber, setReraAgentNumber] = React.useState('');
  const [pan, setPan] = React.useState('');
  const [bankAccountName, setBankAccountName] = React.useState('');
  const [bankAccountNumber, setBankAccountNumber] = React.useState('');
  const [bankIfsc, setBankIfsc] = React.useState('');
  const [bankName, setBankName] = React.useState('');
  const [cityIds, setCityIds] = React.useState<number[]>([]);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setCategory('professional');
      setName('');
      setEmail('');
      setMobile('');
      setBusinessName('');
      setGstin('');
      setBusinessAddress('');
      setReraAgentNumber('');
      setPan('');
      setBankAccountName('');
      setBankAccountNumber('');
      setBankIfsc('');
      setBankName('');
      setCityIds([]);
      setError(null);
    }
  }, [open]);

  async function handleSave(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    if (!isValidPAN(pan)) {
      setError('Invalid PAN format (e.g., AAACA1234A).');
      return;
    }
    if (bankIfsc.trim() && !isValidIFSC(bankIfsc)) {
      setError('Invalid IFSC format (e.g., HDFC0001234).');
      return;
    }
    if (cityIds.length === 0) {
      setError('Please select at least 1 active city.');
      return;
    }

    const res = await onSubmit({
      category,
      name,
      email,
      mobile,
      business_name: category === 'professional' ? businessName : '',
      gstin: category === 'professional' ? gstin : '',
      business_address: category === 'professional' ? businessAddress : '',
      rera_agent_number: category === 'professional' ? reraAgentNumber : '',
      pan,
      bank_account_name: bankAccountName,
      bank_account_number: bankAccountNumber,
      bank_ifsc: bankIfsc,
      bank_name: bankName,
      city_ids: cityIds,
    });
    if (!res.ok) {
      setError(res.error ?? 'Failed to create partner.');
      return;
    }
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader className="shrink-0">
          <DialogTitle>Direct Add Partner</DialogTitle>
          <DialogDescription>
            Bypass the approval queue for a trusted partner. A password setup email will be sent automatically.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="min-w-0 space-y-4">
          {error ? (
            <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label>Partner Category</Label>
            <div className="grid grid-cols-2 gap-2">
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
                      'flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-xs font-medium transition-colors',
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
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="direct-partner-name">Full Name *</Label>
              <Input
                id="direct-partner-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Rajesh Kumar"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="direct-partner-email">Email Address *</Label>
              <Input
                id="direct-partner-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="partner@example.com"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="direct-partner-mobile">Mobile Number *</Label>
              <Input
                id="direct-partner-mobile"
                value={mobile}
                onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder="9876543210"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="direct-partner-pan">PAN Number *</Label>
              <Input
                id="direct-partner-pan"
                value={pan}
                onChange={(e) => setPan(e.target.value.toUpperCase().slice(0, 10))}
                placeholder="AAACA1234A"
                required
              />
            </div>
          </div>

          {category === 'professional' ? (
            <div className="grid gap-3 rounded-lg border border-border/60 bg-muted/20 p-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="direct-partner-business">Business Name *</Label>
                <Input
                  id="direct-partner-business"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Sharma Properties"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="direct-partner-gstin">GSTIN (Optional)</Label>
                <Input
                  id="direct-partner-gstin"
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value.toUpperCase().slice(0, 15))}
                  placeholder="08AAACA1234A1Z5"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="direct-partner-address">Business Address</Label>
                <Input
                  id="direct-partner-address"
                  value={businessAddress}
                  onChange={(e) => setBusinessAddress(e.target.value)}
                  placeholder="123, MG Road, Jaipur"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="direct-partner-rera">RERA Agent Number (Optional)</Label>
                <Input
                  id="direct-partner-rera"
                  value={reraAgentNumber}
                  onChange={(e) => setReraAgentNumber(e.target.value)}
                  placeholder="RJ/RERA/AG/2026/001"
                />
              </div>
            </div>
          ) : null}

          <div className="space-y-2 rounded-lg border border-border/60 bg-muted/20 p-3">
            <p className="text-xs font-semibold text-foreground">Bank Details (Optional at creation)</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="direct-bank-name">Account Holder Name</Label>
                <Input
                  id="direct-bank-name"
                  value={bankAccountName}
                  onChange={(e) => setBankAccountName(e.target.value)}
                  placeholder="Same as partner name"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="direct-bank-acc">Account Number</Label>
                <Input
                  id="direct-bank-acc"
                  value={bankAccountNumber}
                  onChange={(e) => setBankAccountNumber(e.target.value.replace(/\D/g, ''))}
                  placeholder="1234567890"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="direct-bank-ifsc">IFSC Code</Label>
                <Input
                  id="direct-bank-ifsc"
                  value={bankIfsc}
                  onChange={(e) => setBankIfsc(e.target.value.toUpperCase().slice(0, 11))}
                  placeholder="HDFC0001234"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="direct-bank-bank">Bank Name</Label>
                <Input
                  id="direct-bank-bank"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="HDFC Bank"
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Cities Mapped *</Label>
            <StaticDropdown<number>
              multiple
              options={CITY_OPTIONS}
              value={cityIds}
              onChange={(val) => setCityIds((val as number[]) ?? [])}
              placeholder="Select 1 or more active cities..."
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">Create & Send Setup Link</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface EditPartnerModalProps {
  partner: PartnerRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (
    partnerId: number,
    input: {
      name: string;
      email: string;
      mobile: string;
      business_name: string;
      business_address: string;
    },
  ) => MaybePromise<{ ok: boolean; error?: string }>;
}

export function EditPartnerModal({
  partner,
  open,
  onOpenChange,
  onSubmit,
}: EditPartnerModalProps): React.JSX.Element {
  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [mobile, setMobile] = React.useState('');
  const [businessName, setBusinessName] = React.useState('');
  const [businessAddress, setBusinessAddress] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (partner && open) {
      setName(partner.name);
      setEmail(partner.email);
      setMobile(partner.mobile);
      setBusinessName(partner.business_name);
      setBusinessAddress(partner.business_address);
      setError(null);
    }
  }, [partner, open]);

  if (!partner) return <></>;

  async function handleSave(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!partner) return;
    setError(null);
    const res = await onSubmit(partner.id, {
      name,
      email,
      mobile,
      business_name: businessName,
      business_address: businessAddress,
    });
    if (!res.ok) {
      setError(res.error ?? 'Failed to update partner.');
      return;
    }
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit Partner</DialogTitle>
          <DialogDescription>
            Partner code, category, PAN, and referral code are immutable after approval.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="space-y-4">
          {error ? (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-2 rounded-lg border border-border/60 bg-muted/30 p-3 text-xs">
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Lock className="h-3 w-3" />
              <span>Code:</span>
              <span className="font-mono font-medium text-foreground">{partner.partner_code}</span>
            </div>
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Lock className="h-3 w-3" />
              <span>Referral:</span>
              <span className="font-mono font-medium text-foreground">{partner.referral_code}</span>
            </div>
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Lock className="h-3 w-3" />
              <span>Category:</span>
              <span className="capitalize font-medium text-foreground">{partner.category}</span>
            </div>
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Lock className="h-3 w-3" />
              <span>PAN:</span>
              <span className="font-mono font-medium text-foreground">{partner.pan}</span>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="edit-partner-name">Full Name *</Label>
              <Input id="edit-partner-name" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-partner-mobile">Mobile *</Label>
              <Input
                id="edit-partner-mobile"
                value={mobile}
                onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                required
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="edit-partner-email">Email *</Label>
              <Input
                id="edit-partner-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            {partner.category === 'professional' ? (
              <>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="edit-partner-biz">Business Name</Label>
                  <Input
                    id="edit-partner-biz"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="edit-partner-addr">Business Address</Label>
                  <Input
                    id="edit-partner-addr"
                    value={businessAddress}
                    onChange={(e) => setBusinessAddress(e.target.value)}
                  />
                </div>
              </>
            ) : null}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Changes</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface AddPartnerCitiesModalProps {
  partner: PartnerRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (partnerId: number, cityIds: number[]) => MaybePromise<{ ok: boolean; error?: string }>;
}

export function AddPartnerCitiesModal({
  partner,
  open,
  onOpenChange,
  onSubmit,
}: AddPartnerCitiesModalProps): React.JSX.Element {
  const storeCities = useCitiesStore((s) => s.cities);
  const [selected, setSelected] = React.useState<number[]>([]);

  React.useEffect(() => {
    if (open) setSelected([]);
  }, [open]);

  if (!partner) return <></>;

  const mappedIds = new Set(partner.cities.map((c) => c.id));
  const availableOptions: DropdownOption<number>[] = mergePartnerCities(storeCities)
    .filter((c) => !mappedIds.has(c.id))
    .map((c) => ({ value: c.id, label: `${c.name} (${c.state_code})` }));

  async function handleSave(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!partner || selected.length === 0) return;
    await onSubmit(partner.id, selected);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Add Cities for {partner.name}</DialogTitle>
          <DialogDescription>
            Map additional active cities where this partner can submit leads.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSave} className="space-y-4">
          {availableOptions.length === 0 ? (
            <p className="text-sm text-muted-foreground">All active cities are already mapped.</p>
          ) : (
            <div className="space-y-1.5">
              <Label>Available Cities</Label>
              <StaticDropdown<number>
                multiple
                options={availableOptions}
                value={selected}
                onChange={(val) => setSelected((val as number[]) ?? [])}
                placeholder="Select cities to add..."
              />
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={selected.length === 0}>
              Add Cities
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface RejectPartnerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  partnerName: string;
  onConfirm: (reason: string) => void;
}

export function RejectPartnerModal({
  open,
  onOpenChange,
  partnerName,
  onConfirm,
}: RejectPartnerModalProps): React.JSX.Element {
  const [reason, setReason] = React.useState('');

  React.useEffect(() => {
    if (open) setReason('');
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Reject Registration</DialogTitle>
          <DialogDescription>
            Reject {partnerName}&apos;s partner application. The reason will be emailed to the applicant so they can fix and resubmit.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="reject-reason">Rejection Reason *</Label>
          <textarea
            id="reject-reason"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g., PAN card document is blurry. Please re-register with a clear scan."
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={reason.trim().length < 3}
            onClick={() => {
              onConfirm(reason);
              onOpenChange(false);
            }}
          >
            Confirm Reject
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface DeletePartnerBlockedModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  partnerName: string;
  details: PartnerDeleteBlockDetails | null;
}

export function DeletePartnerBlockedModal({
  open,
  onOpenChange,
  partnerName,
  details,
}: DeletePartnerBlockedModalProps): React.JSX.Element {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="h-5 w-5" />
            Cannot Delete Partner
          </DialogTitle>
          <DialogDescription>
            {partnerName} cannot be deleted because historical financial or lead records exist. You can deactivate or suspend them instead.
          </DialogDescription>
        </DialogHeader>
        {details ? (
          <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-muted/30 p-3 text-center">
            <div>
              <p className="text-lg font-bold text-foreground">{details.total_leads}</p>
              <p className="text-[11px] text-muted-foreground">Total Leads</p>
            </div>
            <div>
              <p className="text-lg font-bold text-foreground">{formatINR(details.commission_total)}</p>
              <p className="text-[11px] text-muted-foreground">Commission</p>
            </div>
            <div>
              <p className="text-lg font-bold text-foreground">{details.payouts_count}</p>
              <p className="text-[11px] text-muted-foreground">Payouts</p>
            </div>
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
