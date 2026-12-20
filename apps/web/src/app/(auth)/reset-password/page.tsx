'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { z } from 'zod';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Lock } from 'lucide-react';
import { passwordSchema } from '@real-estate/validation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { EdnoLogo } from '@/components/common/edno-logo';
import { FormFieldWrapper } from '@/components/forms/form-field';
import { authAccountService } from '@/features/auth/services/auth-account.service';
import { useAppForm, useFormSubmit } from '@/hooks/use-app-form';

const resetFormSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

type ResetFormInput = z.infer<typeof resetFormSchema>;

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [showPassword, setShowPassword] = React.useState(false);
  const [completed, setCompleted] = React.useState(false);

  const form = useAppForm<ResetFormInput>({
    schema: resetFormSchema,
    defaultValues: { password: '', confirmPassword: '' },
  });

  const { onSubmit, isSubmitting, serverError } = useFormSubmit(form, async (values) => {
    await authAccountService.resetPassword({
      token,
      password: values.password,
    });
    setCompleted(true);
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
          <CardTitle className="text-2xl font-bold">Reset password</CardTitle>
          <CardDescription>Choose a strong new password for your account.</CardDescription>
        </div>
      </CardHeader>

      <CardContent>
        {completed ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-muted/40 px-5 py-8 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-card shadow-card-inner">
              <CheckCircle2 className="h-5 w-5 text-foreground" />
            </span>
            <h3 className="text-sm font-semibold">Password updated</h3>
            <p className="text-xs text-muted-foreground">
              Your password has been reset. You can now sign in with your new password.
            </p>
            <Button asChild size="pill" className="mt-1">
              <Link href="/login">Go to Sign in</Link>
            </Button>
          </div>
        ) : !token ? (
          <div className="space-y-4 rounded-2xl border border-destructive/30 bg-destructive/5 p-5 text-center">
            <p className="text-sm font-medium text-destructive">Missing reset token</p>
            <p className="text-xs text-muted-foreground">
              Please open the link sent to your email, or request a new password reset link.
            </p>
            <Button asChild variant="glass" size="pill">
              <Link href="/forgot-password">Request new link</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            <FormFieldWrapper
              label="New password"
              htmlFor="new-password"
              required
              error={form.formState.errors.password?.message}
            >
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="new-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  className="h-10 rounded-xl pl-9 pr-10"
                  {...form.register('password')}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </FormFieldWrapper>

            <FormFieldWrapper
              label="Confirm new password"
              htmlFor="confirm-password"
              required
              error={form.formState.errors.confirmPassword?.message}
            >
              <Input
                id="confirm-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                className="h-10 rounded-xl"
                {...form.register('confirmPassword')}
              />
            </FormFieldWrapper>

            {serverError ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {serverError}
              </p>
            ) : null}

            <Button type="submit" size="pill" className="h-10 w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Resetting...' : 'Reset password'}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

export default function ResetPasswordPage() {
  return (
    <React.Suspense fallback={<div className="text-sm text-muted-foreground">Loading...</div>}>
      <ResetPasswordForm />
    </React.Suspense>
  );
}
