'use client';

import * as React from 'react';
import { AlertTriangle } from 'lucide-react';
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
import { Textarea } from '@/components/ui/textarea';
import { ApiClientError } from '@/lib/api-client';
import { customersApi } from '../api/customers-api';

export function EditCustomerModal({
  open,
  onOpenChange,
  customer,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customer: {
    id: number;
    customer_code: string;
    first_name: string;
    last_name: string;
    email: string | null;
    mobile: string;
    address: string | null;
    source: string;
    attribution_type: string;
  } | null;
  onSuccess: (message: string) => void;
}) {
  const [firstName, setFirstName] = React.useState('');
  const [lastName, setLastName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [mobile, setMobile] = React.useState('');
  const [address, setAddress] = React.useState('');
  const [editReason, setEditReason] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open && customer) {
      setFirstName(customer.first_name);
      setLastName(customer.last_name);
      setEmail(customer.email ?? '');
      setMobile(customer.mobile);
      setAddress(customer.address ?? '');
      setEditReason('');
      setError(null);
    }
  }, [open, customer]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) return;
    if (!firstName.trim()) {
      setError('First name is required');
      return;
    }
    if (!/^\d{10}$/.test(mobile.trim())) {
      setError('Mobile must be exactly 10 digits');
      return;
    }
    if (editReason.trim().length < 10 || editReason.trim().length > 500) {
      setError('Edit reason must be between 10 and 500 characters');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await customersApi.update(customer.id, {
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        email: email.trim() || null,
        mobile: mobile.trim(),
        address: address.trim() || null,
        edit_reason: editReason.trim(),
      });
      onOpenChange(false);
      onSuccess(res.message);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update customer');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit Customer</DialogTitle>
          <DialogDescription>
            {customer ? `${customer.customer_code} · ${customer.first_name} ${customer.last_name}` : ''}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>First Name *</Label>
              <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Last Name</Label>
              <Input value={lastName} onChange={(e) => setLastName(e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Mobile *</Label>
              <Input value={mobile} onChange={(e) => setMobile(e.target.value)} maxLength={10} />
            </div>
            <div className="space-y-1">
              <Label>Email</Label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
          </div>

          <div className="space-y-1">
            <Label>Address</Label>
            <Textarea value={address} onChange={(e) => setAddress(e.target.value)} rows={2} />
          </div>

          <div className="space-y-1">
            <Label>Edit Reason * (10–500 chars)</Label>
            <Textarea
              value={editReason}
              onChange={(e) => setEditReason(e.target.value)}
              placeholder="Customer requested contact info update..."
              rows={2}
            />
          </div>

          {customer && (
            <div className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
              Locked fields: Source ({customer.source}), Attribution ({customer.attribution_type}),
              Consent
            </div>
          )}

          <div className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/10 p-2.5 text-xs text-foreground">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning-foreground" />
            <span>This edit is logged per field in customer edit history and audit logs.</span>
          </div>

          {error && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Saving...' : 'Save Changes'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
