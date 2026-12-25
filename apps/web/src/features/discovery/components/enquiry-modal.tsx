'use client';

import * as React from 'react';
import { CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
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
  const [referenceCode, setReferenceCode] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) {
      setError(null);
      setReferenceCode(null);
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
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
        phone: phone.trim(),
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
      <DialogContent className="max-w-lg rounded-2xl p-6">
        <DialogHeader>
          <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
            {contextLabel}
          </p>
          <DialogTitle className="text-xl">Enquire &amp; Request Callback</DialogTitle>
          <DialogDescription>
            Receive verified project dossiers, pricing breakdowns, and guided site visit scheduling.
          </DialogDescription>
        </DialogHeader>

        {referenceCode ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-tint text-emerald-tint-foreground">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-bold text-foreground">Callback Request Queued</h3>
            <p className="max-w-sm text-sm text-muted-foreground">
              Reference{' '}
              <span className="font-mono font-semibold text-foreground">{referenceCode}</span>. Our
              advisory specialist will contact you shortly.
            </p>
            <Button type="button" onClick={() => onOpenChange(false)} className="mt-2">
              Return to Portal
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="enq-full-name">Full Name *</Label>
              <Input
                id="enq-full-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Meera Rathore"
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="enq-phone">Mobile Number *</Label>
                <Input
                  id="enq-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98290 44510"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="enq-email">Email Address *</Label>
                <Input
                  id="enq-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="meera@domain.in"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="enq-notes">Preferred Visit Date / Notes (optional)</Label>
              <Textarea
                id="enq-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Share preferred BHK, budget, or visit time..."
              />
            </div>

            <div className="flex items-start gap-2 rounded-lg border border-border bg-portal-surface-low px-3 py-2.5 text-xs text-muted-foreground">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-verified" />
              <p>
                Direct bookings are finalized offline at the builder&apos;s office with end-to-end
                verification. Zero online payment risk.
              </p>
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
                Submit Enquiry
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
