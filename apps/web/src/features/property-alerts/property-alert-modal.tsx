'use client';

import * as React from 'react';
import { BellRing, Loader2 } from 'lucide-react';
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
import { StaticDropdown } from '@/components/common/static-dropdown';
import { feedbackModal } from '@/components/common/feedback-modal';
import { useAuthStore } from '@/stores/auth-store';
import type { DiscoveryCity } from '@/features/discovery/types/discovery.types';
import { subscribePropertyAlert } from './property-alerts-api';

interface PropertyAlertModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cities: DiscoveryCity[];
  defaultCityId?: number | null;
}

const PROPERTY_TYPE_OPTIONS = [
  { value: 'any', label: 'Any Property Type' },
  { value: 'residential', label: 'Residential (Flats / Apartments)' },
  { value: 'villa', label: 'Luxury Villas' },
  { value: 'plot', label: 'Residential Plots' },
  { value: 'commercial', label: 'Commercial Spaces' },
];

export function PropertyAlertModal({
  open,
  onOpenChange,
  cities,
  defaultCityId,
}: PropertyAlertModalProps): React.JSX.Element {
  const user = useAuthStore((s) => s.user);
  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [mobile, setMobile] = React.useState('');
  const [cityId, setCityId] = React.useState<string>('');
  const [propertyType, setPropertyType] = React.useState<string>('any');
  const [locality, setLocality] = React.useState('');
  const [budgetMin, setBudgetMin] = React.useState('');
  const [budgetMax, setBudgetMax] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setName(user ? [user.firstName, user.lastName].filter(Boolean).join(' ') : '');
    setEmail(user?.email ?? '');
    setMobile('');
    setCityId(defaultCityId ? String(defaultCityId) : cities[0] ? String(cities[0].id) : '');
    setPropertyType('any');
    setLocality('');
    setBudgetMin('');
    setBudgetMax('');
    setError(null);
  }, [open, user, defaultCityId, cities]);

  const cityOptions = React.useMemo(
    () => cities.map((c) => ({ value: String(c.id), label: c.name })),
    [cities],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedCityId = Number(cityId);
    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }
    if (!Number.isFinite(parsedCityId) || parsedCityId <= 0) {
      setError('Please select a city.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await subscribePropertyAlert({
        email: email.trim(),
        name: name.trim() || undefined,
        mobile: mobile.trim() || null,
        city_id: parsedCityId,
        property_type: propertyType === 'any' ? null : propertyType,
        locality: locality.trim() || null,
        budget_min: budgetMin ? Number(budgetMin) : null,
        budget_max: budgetMax ? Number(budgetMax) : null,
      });
      feedbackModal.success({
        title: 'Property Alert Activated',
        description: res.message,
      });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save property alert.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BellRing className="h-4 w-4 text-gold-bronze" />
            Get Property Launch Alerts
          </DialogTitle>
          <DialogDescription>
            Receive an email as soon as a verified project matching your preferences launches.
            Unsubscribe anytime in one click.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="alert-name" className="text-xs font-semibold">
                Name (optional)
              </Label>
              <Input
                id="alert-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="alert-email" className="text-xs font-semibold">
                Email *
              </Label>
              <Input
                id="alert-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="alert-mobile" className="text-xs font-semibold">
              Mobile Number (optional · for WhatsApp/SMS alerts)
            </Label>
            <Input
              id="alert-mobile"
              type="tel"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              placeholder="+91 98765 43210"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">City *</Label>
              <StaticDropdown
                options={cityOptions}
                value={cityId}
                onChange={(val) => setCityId(typeof val === 'string' ? val : '')}
                clearable={false}
                placeholder="Select city"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Property Type</Label>
              <StaticDropdown
                options={PROPERTY_TYPE_OPTIONS}
                value={propertyType}
                onChange={(val) => setPropertyType(typeof val === 'string' ? val : 'any')}
                clearable={false}
                placeholder="Any type"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="alert-locality" className="text-xs font-semibold">
              Preferred Locality (optional)
            </Label>
            <Input
              id="alert-locality"
              value={locality}
              onChange={(e) => setLocality(e.target.value)}
              placeholder="e.g. Vaishali Nagar, Jagatpura"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="alert-bmin" className="text-xs font-semibold">
                Min Budget (₹)
              </Label>
              <Input
                id="alert-bmin"
                type="number"
                min={0}
                value={budgetMin}
                onChange={(e) => setBudgetMin(e.target.value)}
                placeholder="e.g. 5000000"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="alert-bmax" className="text-xs font-semibold">
                Max Budget (₹)
              </Label>
              <Input
                id="alert-bmax"
                type="number"
                min={0}
                value={budgetMax}
                onChange={(e) => setBudgetMax(e.target.value)}
                placeholder="e.g. 12000000"
              />
            </div>
          </div>

          {error ? (
            <p className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={submitting}>
              {submitting ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
              Notify Me
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
