'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Eye, EyeOff, Lock, Mail, ShieldCheck } from 'lucide-react';
import { loginSchema, type LoginInput } from '@real-estate/validation';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { EdnoLogo } from '@/components/common/edno-logo';
import { FormFieldWrapper } from '@/components/forms/form-field';
import { getRoleDashboardPath } from '@/config/navigation';
import { useAppForm, useFormSubmit } from '@/hooks/use-app-form';

export default function LoginPage() {
  const router = useRouter();
  const [showPassword, setShowPassword] = React.useState(false);
  const [rememberMe, setRememberMe] = React.useState(true);
  const [previewNotice, setPreviewNotice] = React.useState(false);

  const form = useAppForm<LoginInput>({
    schema: loginSchema,
    defaultValues: { email: '', password: '' },
  });

  const { onSubmit, isSubmitting, serverError } = useFormSubmit(form, async (values) => {
    // UI-only preview redirect based on role until backend auth API is active.
    const email = values.email.toLowerCase();
    const role = email.includes('super')
      ? 'super_admin'
      : email.includes('city')
        ? 'city_admin'
        : 'city_admin';
    router.push(getRoleDashboardPath(role));
  });

  return (
    <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl border border-border bg-card shadow-card md:grid-cols-2">
      {/* Left Column: Architectural Image Showcase */}
      <div className="relative hidden min-h-[560px] overflow-hidden border-r border-border md:block">
        <img
          src="/images/auth-showcase.jpg"
          alt="EDNO Realty modern architectural residence"
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-black/15" />

        <div className="absolute inset-0 flex flex-col justify-between p-8 text-white">
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-white/25 bg-black/25 px-3.5 py-1.5 text-xs font-medium backdrop-blur-md">
            <ShieldCheck className="h-3.5 w-3.5" />
            Real Estate Ecosystem
          </div>

          <div className="space-y-3">
            <h2 className="text-2xl font-bold leading-snug tracking-tight">
              Connecting customers, builders, and channel partners in one place.
            </h2>
            <p className="text-sm leading-relaxed text-white/80">
              Manage verified properties, site visits, referrals, and project showcases with
              clarity and speed.
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              {['Residential', 'Commercial', 'Verified Partners'].map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium backdrop-blur-sm"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Sign-In Form */}
      <div className="flex flex-col justify-between p-6 sm:p-10">
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <EdnoLogo variant="horizontal" />
            <Button asChild variant="ghost" size="sm" className="text-muted-foreground">
              <Link href="/">
                <ArrowLeft className="h-3.5 w-3.5" />
                Home
              </Link>
            </Button>
          </div>

          <div className="space-y-1.5">
            <h1 className="text-2xl font-bold tracking-tight">Welcome back</h1>
            <p className="text-sm text-muted-foreground">
              Sign in to your EDNO Realty account to continue.
            </p>
          </div>

          <form onSubmit={onSubmit} className="space-y-4">
            <FormFieldWrapper
              label="Email address"
              htmlFor="email"
              required
              error={form.formState.errors.email?.message}
            >
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@ednorealty.com"
                  className="h-10 rounded-xl pl-9"
                  {...form.register('email')}
                />
              </div>
            </FormFieldWrapper>

            <FormFieldWrapper
              label="Password"
              htmlFor="password"
              required
              error={form.formState.errors.password?.message}
            >
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  className="h-10 rounded-xl pl-9 pr-10"
                  {...form.register('password')}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </FormFieldWrapper>

            <div className="flex items-center justify-between pt-0.5">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="remember-me"
                  checked={rememberMe}
                  onCheckedChange={(checked) => setRememberMe(checked === true)}
                />
                <Label htmlFor="remember-me" className="cursor-pointer text-xs font-normal text-muted-foreground">
                  Remember me
                </Label>
              </div>
              <a
                href="#forgot-password"
                onClick={(e) => {
                  e.preventDefault();
                  setPreviewNotice(true);
                }}
                className="text-xs font-medium text-foreground underline-offset-4 hover:underline"
              >
                Forgot password?
              </a>
            </div>

            {serverError ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {serverError}
              </p>
            ) : null}

            {previewNotice ? (
              <div className="rounded-xl border border-border bg-muted/50 px-3.5 py-2.5 text-xs text-muted-foreground">
                UI preview mode: form validated successfully. Connect to{' '}
                <code className="font-medium text-foreground">POST /api/v1/auth/login</code> when
                your database is running.
              </div>
            ) : null}

            <Button type="submit" size="pill" className="h-10 w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Signing in...' : 'Sign in'}
            </Button>
          </form>
        </div>

        <div className="mt-8 border-t border-border pt-5 text-center text-xs text-muted-foreground">
          New to EDNO Realty?{' '}
          <Link href="/#early-access" className="font-medium text-foreground underline-offset-4 hover:underline">
            Request early access
          </Link>
        </div>
      </div>
    </div>
  );
}
