'use client';

import * as React from 'react';
import { CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { INDIAN_MOBILE_REGEX, normalizeIndianMobile } from '@real-estate/validation';
import { Button } from '@/components/ui/button';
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
import { ApiClientError } from '@/lib/api-client';
import { submitCustomerEnquiry } from '../api/discovery.api';

interface EnquiryModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contextLabel: string;
  cityId?: number;
}

export function EnquiryModal({ open, onOpenChange, contextLabel, cityId }: EnquiryModalProps) {
  const [fullName, setFullName] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [mobileError, setMobileError] = React.useState<string | null>(null);
  const [referenceCode, setReferenceCode] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) {
      setError(null);
      setMobileError(null);
      setReferenceCode(null);
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMobileError(null);

    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }

    const normalizedMobile = normalizeIndianMobile(phone);
    if (!INDIAN_MOBILE_REGEX.test(normalizedMobile)) {
      setMobileError('Enter a valid 10-digit Indian mobile number starting with 6-9.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitCustomerEnquiry({
        full_name: fullName.trim(),
        email: email.trim(),
        phone: normalizedMobile,
        city_id: cityId,
        notes: `[${contextLabel}] ${notes.trim()}`.trim(),
      });
      setReferenceCode(res.reference_code);
      setFullName('');
      setPhone('');
      setEmail('');
      setNotes('');
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to submit your request. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg overflow-hidden rounded-xl border border-border bg-card p-0 shadow-2xl">
        <DialogHeader className="border-b border-border px-6 py-5 text-left">
          <p className="text-[11px] font-bold uppercase tracking-wider text-gold">
            {contextLabel || 'National Advisory Desk'}
          </p>
          <DialogTitle className="mt-1 text-xl font-bold tracking-tight text-foreground">
            Enquire &amp; Request Callback
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            Share your details to receive verified floor plans, pricing breakdowns &amp; a callback.
          </DialogDescription>
        </DialogHeader>

        {referenceCode ? (
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-tint text-emerald-tint-foreground">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-bold text-foreground">Callback Request Queued</h3>
            <p className="max-w-sm text-sm text-muted-foreground">
              Reference{' '}
              <span className="font-mono font-semibold text-foreground">{referenceCode}</span>. Our
              advisory specialist will reach out within 30 minutes with verified project dossiers.
            </p>
            <Button type="button" onClick={() => onOpenChange(false)} className="mt-2">
              Return to Portal
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 p-6">
            <div className="space-y-1.5">
              <Label
                htmlFor="enq-full-name"
                className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
              >
                Full Name
              </Label>
              <Input
                id="enq-full-name"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setError(null);
                }}
                placeholder="Meera Rathore"
                className="h-10 bg-background focus-visible:border-gold focus-visible:ring-gold"
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label
                  htmlFor="enq-phone"
                  className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  Mobile Number
                </Label>
                <Input
                  id="enq-phone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  pattern="[6-9][0-9]{9}"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value.replace(/\D/g, '').slice(0, 10));
                    setMobileError(null);
                    setError(null);
                  }}
                  aria-invalid={Boolean(mobileError)}
                  placeholder="+91 98290 44510"
                  className="h-10 bg-background tabular-nums focus-visible:border-gold focus-visible:ring-gold"
                  required
                />
                {mobileError ? (
                  <p className="text-[11px] font-medium text-destructive">{mobileError}</p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label
                  htmlFor="enq-email"
                  className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  Email Address
                </Label>
                <Input
                  id="enq-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError(null);
                  }}
                  placeholder="meera.rathore@domain.in"
                  className="h-10 bg-background focus-visible:border-gold focus-visible:ring-gold"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="enq-notes"
                className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
              >
                Preferred Visit Date / Notes (optional)
              </Label>
              <Textarea
                id="enq-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Share preferred BHK, budget, or visit time..."
                className="bg-background focus-visible:border-gold focus-visible:ring-gold"
              />
            </div>

            <div className="flex items-start gap-2.5 rounded-md border border-border bg-portal-surface-low px-3.5 py-3 text-xs text-muted-foreground">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-verified" />
              <p>
                Direct bookings are finalized at the builder&apos;s office with our team&apos;s
                end-to-end verification.
              </p>
            </div>

            {error ? <p className="text-xs font-medium text-destructive">{error}</p> : null}

            <div className="flex items-center justify-end gap-2.5 pt-2">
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
                Request Callback
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
