'use client';

import * as React from 'react';
import Link from 'next/link';
import { z } from 'zod';
import { AlertCircle, CheckCircle2, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import {
  confirmEmailChangeSchema,
  passwordSchema,
  requestEmailChangeSchema,
} from '@real-estate/validation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { FormFieldWrapper } from '@/components/forms/form-field';
import { authAccountService } from '@/features/auth/services/auth-account.service';
import { useAppForm, useFormSubmit } from '@/hooks/use-app-form';
import { useAuthStore } from '@/stores/auth-store';

const changePasswordFormSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

type ChangePasswordFormInput = z.infer<typeof changePasswordFormSchema>;

function ChangePasswordCard() {
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);
  const form = useAppForm<ChangePasswordFormInput>({
    schema: changePasswordFormSchema,
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const { onSubmit, isSubmitting, serverError } = useFormSubmit(form, async (values) => {
    setSuccessMsg(null);
    await authAccountService.changePassword({
      currentPassword: values.currentPassword,
      newPassword: values.newPassword,
    });
    setSuccessMsg('Password updated successfully. Other active sessions have been revoked.');
    form.reset();
  });

  return (
    <Card>
      <CardHeader className="border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-muted shadow-card-inner">
            <KeyRound className="h-4 w-4 text-foreground" />
          </span>
          <div>
            <CardTitle>Change Password</CardTitle>
            <CardDescription>
              Update your account password. Applies across all login roles.
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-5">
        <form onSubmit={onSubmit} className="space-y-4">
          <FormFieldWrapper
            label="Current password"
            htmlFor="current-password"
            required
            error={form.formState.errors.currentPassword?.message}
          >
            <Input
              id="current-password"
              type="password"
              autoComplete="current-password"
              className="rounded-xl"
              {...form.register('currentPassword')}
            />
          </FormFieldWrapper>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormFieldWrapper
              label="New password"
              htmlFor="sec-new-password"
              required
              error={form.formState.errors.newPassword?.message}
            >
              <Input
                id="sec-new-password"
                type="password"
                autoComplete="new-password"
                className="rounded-xl"
                {...form.register('newPassword')}
              />
            </FormFieldWrapper>

            <FormFieldWrapper
              label="Confirm new password"
              htmlFor="sec-confirm-password"
              required
              error={form.formState.errors.confirmPassword?.message}
            >
              <Input
                id="sec-confirm-password"
                type="password"
                autoComplete="new-password"
                className="rounded-xl"
                {...form.register('confirmPassword')}
              />
            </FormFieldWrapper>
          </div>

          {serverError ? (
            <p role="alert" className="text-xs font-medium text-destructive">
              {serverError}
            </p>
          ) : null}

          {successMsg ? (
            <p className="flex items-center gap-1.5 text-xs font-medium text-foreground">
              <CheckCircle2 className="h-4 w-4" />
              {successMsg}
            </p>
          ) : null}

          <div className="flex justify-end">
            <Button type="submit" size="pill" disabled={isSubmitting}>
              {isSubmitting ? 'Updating...' : 'Update Password'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function ChangeEmailCard() {
  const user = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);
  const setSession = useAuthStore((s) => s.setSession);
  const [step, setStep] = React.useState<'request' | 'verify'>('request');
  const [pendingEmail, setPendingEmail] = React.useState('');
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);

  const requestForm = useAppForm({
    schema: requestEmailChangeSchema,
    defaultValues: { newEmail: '', currentPassword: '' },
  });

  const confirmForm = useAppForm({
    schema: confirmEmailChangeSchema,
    defaultValues: { newEmail: '', code: '' },
  });

  const requestSubmit = useFormSubmit(requestForm, async (values) => {
    setSuccessMsg(null);
    await authAccountService.requestEmailChange(values);
    setPendingEmail(values.newEmail);
    confirmForm.reset({ newEmail: values.newEmail, code: '' });
    setStep('verify');
  });

  const confirmSubmit = useFormSubmit(confirmForm, async (values) => {
    setSuccessMsg(null);
    const emailToVerify = values.newEmail || pendingEmail;
    const res = await authAccountService.confirmEmailChange({
      newEmail: emailToVerify,
      code: values.code,
    });
    if (user && accessToken) {
      setSession({ ...user, email: res.data.email }, accessToken);
    }
    setSuccessMsg(`Email updated and verified to ${res.data.email}.`);
    setStep('request');
    setPendingEmail('');
    requestForm.reset();
    confirmForm.reset({ newEmail: '', code: '' });
  });

  return (
    <Card>
      <CardHeader className="border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-muted shadow-card-inner">
            <Mail className="h-4 w-4 text-foreground" />
          </span>
          <div>
            <CardTitle>Change Email Address</CardTitle>
            <CardDescription>
              A 6-digit verification code will be sent to your new email before updating.
              {user?.email ? (
                <>
                  {' '}
                  Current: <span className="font-medium text-foreground">{user.email}</span>
                </>
              ) : null}
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-5">
        {step === 'request' ? (
          <form onSubmit={requestSubmit.onSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormFieldWrapper
                label="New email address"
                htmlFor="change-new-email"
                required
                error={requestForm.formState.errors.newEmail?.message}
              >
                <Input
                  id="change-new-email"
                  type="email"
                  placeholder="new@ednorealty.com"
                  className="rounded-xl"
                  {...requestForm.register('newEmail')}
                />
              </FormFieldWrapper>

              <FormFieldWrapper
                label="Current password"
                htmlFor="change-email-password"
                required
                error={requestForm.formState.errors.currentPassword?.message}
              >
                <Input
                  id="change-email-password"
                  type="password"
                  autoComplete="current-password"
                  className="rounded-xl"
                  {...requestForm.register('currentPassword')}
                />
              </FormFieldWrapper>
            </div>

            {requestSubmit.serverError ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {requestSubmit.serverError}
              </p>
            ) : null}

            {successMsg ? (
              <p className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                <CheckCircle2 className="h-4 w-4" />
                {successMsg}
              </p>
            ) : null}

            <div className="flex justify-end">
              <Button type="submit" size="pill" disabled={requestSubmit.isSubmitting}>
                {requestSubmit.isSubmitting ? 'Sending code...' : 'Send Verification Code'}
              </Button>
            </div>
          </form>
        ) : (
          <form onSubmit={confirmSubmit.onSubmit} className="space-y-4">
            <input type="hidden" value={pendingEmail} {...confirmForm.register('newEmail')} />

            <div className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/40 p-3.5 text-xs text-muted-foreground">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-foreground" />
              <span>
                We sent a 6-digit verification code to{' '}
                <strong className="text-foreground">{pendingEmail}</strong>. Enter it below to
                complete your email change.
              </span>
            </div>

            <FormFieldWrapper
              label="6-digit verification code"
              htmlFor="email-otp-code"
              required
              error={confirmForm.formState.errors.code?.message}
            >
              <Input
                id="email-otp-code"
                inputMode="numeric"
                maxLength={6}
                placeholder="123456"
                className="rounded-xl tracking-widest tabular-nums"
                {...confirmForm.register('code')}
              />
            </FormFieldWrapper>

            {confirmForm.formState.errors.newEmail?.message ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {confirmForm.formState.errors.newEmail.message}
              </p>
            ) : null}

            {confirmSubmit.serverError ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {confirmSubmit.serverError}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                variant="glass"
                size="pill"
                onClick={() => {
                  confirmSubmit.clearServerError();
                  requestSubmit.clearServerError();
                  setStep('request');
                  setPendingEmail('');
                  confirmForm.reset({ newEmail: '', code: '' });
                }}
              >
                Use different email
              </Button>
              <Button type="submit" size="pill" disabled={confirmSubmit.isSubmitting}>
                {confirmSubmit.isSubmitting ? 'Verifying...' : 'Verify & Update Email'}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * Common account security settings panel reusable across all portals
 * (Super Admin, City Admin, Builder, Partner, Customer).
 */
export function AccountSecuritySettings() {
  const accessToken = useAuthStore((s) => s.accessToken);

  return (
    <div className="space-y-6">
      {!accessToken ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-muted/50 p-4 text-sm">
          <div className="flex items-center gap-2.5 text-muted-foreground">
            <AlertCircle className="h-4 w-4 shrink-0 text-foreground" />
            <span>
              No active auth token found in this session. Please sign in again before changing your
              email or password.
            </span>
          </div>
          <Button asChild variant="glass" size="sm">
            <Link href="/login">Sign in</Link>
          </Button>
        </div>
      ) : null}
      <ChangeEmailCard />
      <ChangePasswordCard />
    </div>
  );
}
