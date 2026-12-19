'use client';

import * as React from 'react';
import { z } from 'zod';
import { CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { FormFieldWrapper } from '@/components/forms/form-field';
import { useAppForm, useFormSubmit } from '@/hooks/use-app-form';
import { cn } from '@/lib/utils';

const earlyAccessSchema = z.object({
  fullName: z.string().trim().min(2, 'Please enter your name'),
  email: z.string().trim().email('Please enter a valid email address'),
  phone: z.string().trim().optional(),
  role: z.enum(['customer', 'builder', 'partner']),
});

type EarlyAccessInput = z.infer<typeof earlyAccessSchema>;

const ROLE_OPTIONS: Array<{ value: EarlyAccessInput['role']; label: string }> = [
  { value: 'customer', label: 'Customer' },
  { value: 'builder', label: 'Builder' },
  { value: 'partner', label: 'Broker / Partner' },
];

export function EarlyAccessCard() {
  const [submittedData, setSubmittedData] = React.useState<EarlyAccessInput | null>(null);

  const form = useAppForm<EarlyAccessInput>({
    schema: earlyAccessSchema,
    defaultValues: {
      fullName: '',
      email: '',
      phone: '',
      role: 'customer',
    },
  });

  const selectedRole = form.watch('role');

  const { onSubmit, isSubmitting } = useFormSubmit(form, async (values) => {
    // UI-only preview: no backend API call is made.
    setSubmittedData(values);
  });

  return (
    <Card className="rounded-3xl p-1 md:p-2">
      <CardHeader className="border-b border-border pb-5">
        <CardTitle className="text-xl md:text-2xl">Request Early Access</CardTitle>
        <CardDescription>
          Launching first in Jaipur. Join the waitlist as a customer, builder, or channel partner.
          (UI preview only — no API request is sent.)
        </CardDescription>
      </CardHeader>

      <CardContent className="pt-6">
        {submittedData ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-muted/40 px-6 py-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-card shadow-card-inner">
              <CheckCircle2 className="h-6 w-6 text-foreground" />
            </span>
            <h3 className="text-base font-semibold">Thanks, {submittedData.fullName}!</h3>
            <p className="max-w-md text-sm text-muted-foreground">
              Your early access preview request as{' '}
              <span className="font-medium text-foreground">{submittedData.role}</span> has been
              captured locally. Connect this form to your API when ready.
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

            <FormFieldWrapper
              label="Phone (optional)"
              htmlFor="phone"
              error={form.formState.errors.phone?.message}
            >
              <Input
                id="phone"
                type="tel"
                placeholder="+91 98XXX XXXXX"
                className="rounded-xl"
                {...form.register('phone')}
              />
            </FormFieldWrapper>

            <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-muted-foreground">
                No spam. Preview mode stores nothing on the server.
              </p>
              <Button type="submit" size="pill" disabled={isSubmitting}>
                {isSubmitting ? 'Submitting...' : 'Join Early Access'}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
