'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  History,
  Lock,
  ShieldCheck,
  UserCog,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EdnoLogo } from '@/components/common/edno-logo';
import { ThemeSwitcher } from '@/components/common/theme-switcher';
import { PortalAuthCard } from '@/features/auth/components/portal-auth-card';
import { RedirectIfAuthenticated } from '@/features/auth/components/redirect-if-authenticated';

const BENEFITS = [
  {
    icon: ShieldCheck,
    title: 'Role-Scoped Access Control',
    description:
      'Dedicated workspaces for Super Admin, City Admin, Accountant, Sales, and Call Center teams.',
  },
  {
    icon: Users,
    title: 'End-to-End Operations',
    description:
      'Approve projects and partners, manage leads and site visits, and oversee commission rules.',
  },
  {
    icon: History,
    title: 'Immutable Audit Trail',
    description:
      'Every approval, status change, booking verification, and payout action is logged with timestamps.',
  },
];

export default function StaffLoginPage() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <RedirectIfAuthenticated />
      <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-4 px-4 md:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Link href="/" aria-label="EDNO Realty Home" className="flex items-center">
              <EdnoLogo variant="horizontal" className="h-7" />
            </Link>
            <span className="hidden h-4 w-px bg-border sm:block" aria-hidden="true" />
            <span className="hidden items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground sm:inline-flex">
              <UserCog className="h-3.5 w-3.5" />
              Staff &amp; Admin Portal
            </span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeSwitcher />
            <Button asChild variant="outline" size="sm" className="hidden h-9 sm:inline-flex">
              <Link href="/builders">For Builders</Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="hidden h-9 sm:inline-flex">
              <Link href="/partners">For Partners</Link>
            </Button>
            <Button asChild variant="ghost" size="sm" className="h-9">
              <Link href="/">
                <ArrowLeft className="h-4 w-4" />
                Back to Home
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1160px] flex-1 items-center px-4 py-10 md:px-6 lg:px-8">
        <div className="grid w-full grid-cols-1 items-center gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-10">
          <section aria-label="Staff & Admin Portal overview" className="space-y-6">
            <div className="space-y-4">
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
                <UserCog className="h-3.5 w-3.5" />
                For Internal Teams &amp; Administrators
              </span>
              <h1 className="max-w-lg text-2xl font-bold leading-8 tracking-[-0.4px] text-foreground sm:text-3xl sm:leading-tight">
                Operate projects, approvals, CRM pipelines, and payouts from one console.
              </h1>
              <p className="max-w-lg text-sm leading-relaxed text-muted-foreground">
                Authorized personnel can sign in with email and password or a one-time verification
                code to access their assigned Edno Realty workspace.
              </p>
            </div>

            <div className="flex max-w-lg flex-col gap-3">
              {BENEFITS.map((item) => {
                const Icon = item.icon;
                return (
                  <article
                    key={item.title}
                    className="flex items-start gap-3 rounded-md border border-border bg-card p-4"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-border bg-surface-low text-indigo-badge-foreground">
                      <Icon className="h-[18px] w-[18px]" />
                    </span>
                    <div className="space-y-0.5">
                      <h2 className="text-sm font-semibold leading-5 tracking-[-0.1px] text-foreground">
                        {item.title}
                      </h2>
                      <p className="text-[13px] leading-[18px] text-muted-foreground">
                        {item.description}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <section aria-label="Staff & Admin Sign-In Form" className="w-full">
            <Card className="space-y-5 p-6 sm:p-8">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-badge-foreground">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Authorized Personnel Only
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums text-emerald-badge-foreground">
                  <Lock className="h-3.5 w-3.5" />
                  TLS 1.3
                </span>
              </div>

              <div className="space-y-1">
                <h2 className="text-2xl font-bold leading-8 tracking-[-0.4px] text-foreground">
                  Sign in to Staff &amp; Admin Portal
                </h2>
              </div>

              <PortalAuthCard
                role="staff"
                ctaLabel="Sign In to Workspace"
                helperText="Sign in as Super Admin, City Admin, Accountant, Sales, or Call Center to open your assigned workspace."
              />

              <div className="flex items-center justify-center gap-1.5 border-t border-border pt-4 text-[13px] text-muted-foreground">
                <span>Looking for buyer access?</span>
                <Link href="/login" className="text-xs font-medium text-brand hover:underline">
                  Customer Sign In
                </Link>
              </div>
            </Card>
          </section>
        </div>
      </main>
    </div>
  );
}
