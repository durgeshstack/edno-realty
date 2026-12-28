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
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-4 px-4 md:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <Link href="/" aria-label="EDNO Realty Home" className="flex items-center">
              <EdnoLogo variant="horizontal" className="h-7" />
            </Link>
            <span className="hidden h-5 w-px bg-border sm:block" aria-hidden="true" />
            <span className="hidden items-center gap-1.5 rounded-sm bg-slate-badge px-2.5 py-0.5 text-xs font-semibold text-slate-badge-foreground sm:inline-flex">
              <UserCog className="h-3.5 w-3.5" />
              Staff &amp; Admin Portal
            </span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeSwitcher />
            <Button asChild variant="outline" size="sm">
              <Link href="/builders">For Builders</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/partners">For Partners</Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link href="/">
                <ArrowLeft className="h-4 w-4" />
                Back to Home
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1360px] grid-cols-1 gap-8 px-4 py-10 md:px-6 md:py-16 lg:grid-cols-12 lg:items-start lg:gap-12 lg:px-8">
        <section className="space-y-6 lg:col-span-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-badge px-3 py-1 text-xs font-semibold text-slate-badge-foreground">
            <UserCog className="h-3.5 w-3.5" />
            For Internal Teams &amp; Administrators
          </span>
          <h1 className="text-3xl font-bold leading-tight tracking-tight text-foreground md:text-4xl">
            Operate projects, approvals, CRM pipelines, and payouts from one console.
          </h1>
          <p className="max-w-xl text-sm leading-relaxed text-muted-foreground md:text-base">
            Authorized personnel can sign in with email and password or a one-time verification
            code to access their assigned Edno Realty workspace.
          </p>

          <div className="grid grid-cols-1 gap-3 pt-2">
            {BENEFITS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3 rounded-md border border-border bg-card p-4"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-border bg-slate-badge text-slate-badge-foreground">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-foreground">{item.title}</p>
                    <p className="text-[13px] leading-[18px] text-muted-foreground">
                      {item.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-6 lg:pl-6">
          <Card className="mx-auto max-w-lg space-y-5 p-6">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <ShieldCheck className="h-3.5 w-3.5 text-brand" />
                  Authorized Personnel Only
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-emerald-badge-foreground">
                  <Lock className="h-3 w-3" />
                  TLS 1.3
                </span>
              </div>
              <h2 className="text-lg font-semibold tracking-tight text-foreground">
                Sign in to Staff &amp; Admin Portal
              </h2>
            </div>

            <PortalAuthCard
              role="staff"
              ctaLabel="Sign In to Workspace"
              helperText="Sign in as Super Admin, City Admin, Accountant, Sales, or Call Center to open your assigned workspace."
            />

            <p className="border-t border-border pt-4 text-center text-xs text-muted-foreground">
              Looking for buyer access?{' '}
              <Link href="/login" className="font-semibold text-brand hover:underline">
                Customer Sign In
              </Link>
            </p>
          </Card>
        </section>
      </main>
    </div>
  );
}
