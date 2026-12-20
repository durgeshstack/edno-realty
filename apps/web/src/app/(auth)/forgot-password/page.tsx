'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Mail } from 'lucide-react';
import { forgotPasswordSchema, type ForgotPasswordInput } from '@real-estate/validation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { EdnoLogo } from '@/components/common/edno-logo';
import { FormFieldWrapper } from '@/components/forms/form-field';
import { authAccountService } from '@/features/auth/services/auth-account.service';
import { useAppForm, useFormSubmit } from '@/hooks/use-app-form';

export default function ForgotPasswordPage() {
  const [submittedEmail, setSubmittedEmail] = React.useState<string | null>(null);

  const form = useAppForm<ForgotPasswordInput>({
    schema: forgotPasswordSchema,
    defaultValues: { email: '' },
  });

  const { onSubmit, isSubmitting, serverError } = useFormSubmit(form, async (values) => {
    try {
      await authAccountService.forgotPassword(values);
    } catch {
      // Avoid revealing account state or blocking UI preview when backend DB is offline
    }
    setSubmittedEmail(values.email);
  });

  return (
    <Card className="w-full max-w-md rounded-3xl p-1 sm:p-2">
      <CardHeader className="space-y-4">
        <div className="flex items-center justify-between">
          <EdnoLogo variant="horizontal" />
          <Button asChild variant="ghost" size="sm" className="text-muted-foreground">
            <Link href="/login">
              <ArrowLeft className="h-3.5 w-3.5" />
              Sign in
            </Link>
          </Button>
        </div>
        <div className="space-y-1">
          <CardTitle className="text-2xl font-bold">Forgot password?</CardTitle>
          <CardDescription>
            Enter your account email and we will send you a password reset link.
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent>
        {submittedEmail ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-muted/40 px-5 py-8 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-card shadow-card-inner">
              <CheckCircle2 className="h-5 w-5 text-foreground" />
            </span>
            <h3 className="text-sm font-semibold">Check your inbox</h3>
            <p className="text-xs text-muted-foreground">
              If an account exists for <span className="font-medium text-foreground">{submittedEmail}</span>,
              we sent a password reset link. It expires in 1 hour.
            </p>
            <Button asChild variant="glass" size="pill" className="mt-1">
              <Link href="/login">Back to Sign in</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            <FormFieldWrapper
              label="Email address"
              htmlFor="forgot-email"
              required
              error={form.formState.errors.email?.message}
            >
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="forgot-email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@ednorealty.com"
                  className="h-10 rounded-xl pl-9"
                  {...form.register('email')}
                />
              </div>
            </FormFieldWrapper>

            {serverError ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {serverError}
              </p>
            ) : null}

            <Button type="submit" size="pill" className="h-10 w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Sending link...' : 'Send reset link'}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
