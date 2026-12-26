'use client';

import * as React from 'react';
import Link from 'next/link';
import { z } from 'zod';
import { CheckCircle2 } from 'lucide-react';
import type { ApiSuccessResponse, DropdownOption } from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FormFieldWrapper } from '@/components/forms/form-field';
import { useAppForm, useFormSubmit } from '@/hooks/use-app-form';
import { apiClient, ApiClientError } from '@/lib/api-client';
import { cn } from '@/lib/utils';

const earlyAccessSchema = z.object({
  fullName: z.string().trim().min(2, 'Please enter your name'),
  email: z.string().trim().email('Please enter a valid email address'),
  phone: z.string().trim().optional(),
  companyName: z.string().trim().optional(),
  notes: z.string().trim().optional(),
  role: z.enum(['customer', 'builder', 'partner']),
});

type EarlyAccessInput = z.infer<typeof earlyAccessSchema>;

interface PublicCityItem {
  id: number;
  name: string;
  state_code: string;
}

interface EarlyAccessResponse {
  reference_code: string;
  role: 'customer' | 'builder' | 'partner';
  entity_id: number;
}

const ROLE_OPTIONS: Array<{ value: EarlyAccessInput['role']; label: string }> = [
  { value: 'customer', label: 'Customer' },
  { value: 'builder', label: 'Builder' },
  { value: 'partner', label: 'Broker / Partner' },
];

export function EarlyAccessCard({
  cities = [],
  defaultRole,
}: {
  cities?: PublicCityItem[];
  defaultRole?: EarlyAccessInput['role'];
}) {
  const [submittedData, setSubmittedData] = React.useState<{
    input: EarlyAccessInput;
    referenceCode: string;
  } | null>(null);
  const [apiError, setApiError] = React.useState<string | null>(null);
  const [selectedCityId, setSelectedCityId] = React.useState<number | undefined>(
    cities[0]?.id,
  );

  React.useEffect(() => {
    if (selectedCityId === undefined && cities.length > 0) {
      setSelectedCityId(cities[0]!.id);
    }
  }, [cities, selectedCityId]);

  const form = useAppForm<EarlyAccessInput>({
    schema: earlyAccessSchema,
    defaultValues: {
      fullName: '',
      email: '',
      phone: '',
      companyName: '',
      notes: '',
      role: defaultRole ?? 'customer',
    },
  });

  React.useEffect(() => {
    if (defaultRole) {
      form.setValue('role', defaultRole);
    }
  }, [defaultRole, form]);

  const selectedRole = form.watch('role');

  const cityOptions = React.useMemo<DropdownOption<number>[]>(
    () => cities.map((c) => ({ value: c.id, label: `${c.name} (${c.state_code})` })),
    [cities],
  );

  const { onSubmit, isSubmitting } = useFormSubmit(form, async (values) => {
    setApiError(null);
    try {
      const res = await apiClient.post<ApiSuccessResponse<EarlyAccessResponse>>(
        '/public/early-access',
        {
          role: values.role,
          full_name: values.fullName,
          email: values.email,
          phone: values.phone ?? '',
          company_name: values.companyName ?? '',
          notes: values.notes ?? '',
          city_id: selectedCityId,
        },
      );
      setSubmittedData({
        input: values,
        referenceCode: res.data.reference_code,
      });
    } catch (err) {
      setApiError(
        err instanceof ApiClientError
          ? err.message
          : 'Failed to submit your request. Please try again.',
      );
    }
  });

  return (
    <Card className="rounded-3xl p-1 md:p-2">
      <CardHeader className="border-b border-border pb-5">
        <CardTitle className="text-xl md:text-2xl">Connect With EDNO Realty</CardTitle>
        <CardDescription>
          Submit your inquiry as a Customer, register as a Builder, or apply as a Channel Partner.
        </CardDescription>
      </CardHeader>

      <CardContent className="pt-6">
        {submittedData ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-muted/40 px-6 py-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-card shadow-card-inner">
              <CheckCircle2 className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
            </span>
            <h3 className="text-base font-semibold">Thanks, {submittedData.input.fullName}!</h3>
            <p className="max-w-md text-sm text-muted-foreground">
              Your{' '}
              <span className="font-medium text-foreground">{submittedData.input.role}</span>{' '}
              request has been saved (Ref:{' '}
              <span className="font-mono font-semibold text-foreground">
                {submittedData.referenceCode}
              </span>
              ).{' '}
              {submittedData.input.role === 'builder'
                ? 'We sent an invite email to set up your Builder Portal password.'
                : 'A confirmation email has been sent to your inbox.'}
            </p>
            <Button
              type="button"
              variant="glass"
              size="pill"
              onClick={() => {
                setSubmittedData(null);
                form.reset();
              }}
            >
              Submit another
            </Button>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-5">
            {apiError ? (
              <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-xs text-destructive">
                {apiError}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-2">
                <p className="text-sm font-medium">I am joining as</p>
                <div className="flex flex-wrap gap-2">
                  {ROLE_OPTIONS.map((option) => {
                    const active = selectedRole === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => form.setValue('role', option.value, { shouldValidate: true })}
                        className={cn(
                          'rounded-full border px-4 py-1.5 text-xs font-medium transition-all',
                          active
                            ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                            : 'border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground',
                        )}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              {selectedRole === 'partner' ? (
                <Link
                  href="/partner-register"
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Open full KYC Partner Registration →
                </Link>
              ) : null}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormFieldWrapper
                label="Full name"
                htmlFor="fullName"
                required
                error={form.formState.errors.fullName?.message}
              >
                <Input
                  id="fullName"
                  placeholder="Your full name"
                  className="rounded-xl"
                  {...form.register('fullName')}
                />
              </FormFieldWrapper>

              <FormFieldWrapper
                label="Email address"
                htmlFor="early-email"
                required
                error={form.formState.errors.email?.message}
              >
                <Input
                  id="early-email"
                  type="email"
                  placeholder="you@example.com"
                  className="rounded-xl"
                  {...form.register('email')}
                />
              </FormFieldWrapper>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormFieldWrapper
                label="Phone"
                htmlFor="phone"
                error={form.formState.errors.phone?.message}
              >
                <Input
                  id="phone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  pattern="[6-9][0-9]{9}"
                  placeholder="9876543210"
                  className="rounded-xl"
                  {...form.register('phone', {
                    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
                      e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10);
                    },
                  })}
                />
              </FormFieldWrapper>

              {cityOptions.length > 0 ? (
                <div className="space-y-1.5">
                  <Label>City</Label>
                  <StaticDropdown<number>
                    options={cityOptions}
                    value={selectedCityId}
                    onChange={(v) => setSelectedCityId(typeof v === 'number' ? v : undefined)}
                    placeholder="Select city..."
                  />
                </div>
              ) : null}
            </div>

            {selectedRole !== 'customer' ? (
              <FormFieldWrapper
                label={selectedRole === 'builder' ? 'Company / Builder Name' : 'Agency / Business Name (optional)'}
                htmlFor="companyName"
                error={form.formState.errors.companyName?.message}
              >
                <Input
                  id="companyName"
                  placeholder={selectedRole === 'builder' ? 'ABC Developers Pvt. Ltd.' : 'Sharma Properties'}
                  className="rounded-xl"
                  {...form.register('companyName')}
                />
              </FormFieldWrapper>
            ) : (
              <FormFieldWrapper
                label="Requirement / Preferred Location (optional)"
                htmlFor="notes"
                error={form.formState.errors.notes?.message}
              >
                <Input
                  id="notes"
                  placeholder="Looking for 3 BHK in Vaishali Nagar..."
                  className="rounded-xl"
                  {...form.register('notes')}
                />
              </FormFieldWrapper>
            )}

            <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-muted-foreground">
                Saved directly to our platform — our team will follow up shortly.
              </p>
              <Button type="submit" size="pill" disabled={isSubmitting}>
                {isSubmitting
                  ? 'Submitting...'
                  : selectedRole === 'builder'
                    ? 'Register as Builder'
                    : selectedRole === 'partner'
                      ? 'Submit Partner Inquiry'
                      : 'Submit Inquiry'}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
