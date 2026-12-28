'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Handshake,
  Lock,
  TrendingUp,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EdnoLogo } from '@/components/common/edno-logo';
import { ThemeSwitcher } from '@/components/common/theme-switcher';
import { PortalAuthCard } from '@/features/auth/components/portal-auth-card';
import { RedirectIfAuthenticated } from '@/features/auth/components/redirect-if-authenticated';

const BENEFITS = [
  {
    icon: Lock,
    title: '90-Day Attribution Lock',
    description: 'Every referred buyer is locked to your partner code with clear attribution priority.',
  },
  {
    icon: TrendingUp,
    title: 'Transparent Commission Slabs',
    description: 'Track project-level commission rules, earned commissions, and scheduled payouts live.',
  },
  {
    icon: BadgeCheck,
    title: 'Verified Inventory Access',
    description: 'Share RERA-verified listings, brochures, and price bands directly with your clients.',
  },
];

export default function PartnersPortalPage() {
  const [activeTab, setActiveTab] = React.useState<'login' | 'onboard'>('login');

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
            <span className="hidden items-center gap-1.5 rounded-full border border-border bg-emerald-badge px-3 py-1 text-xs font-medium text-emerald-badge-foreground sm:inline-flex">
              <Handshake className="h-3.5 w-3.5" />
              Partner Portal
            </span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeSwitcher />
            <Button asChild variant="outline" size="sm" className="hidden h-9 sm:inline-flex">
              <Link href="/builders">For Builders</Link>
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
          <section aria-label="Partner Portal overview" className="space-y-6">
            <div className="space-y-4">
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-border bg-emerald-badge px-3 py-1 text-xs font-medium text-emerald-badge-foreground">
                <Handshake className="h-3.5 w-3.5" />
                For Channel Partners &amp; Brokers
              </span>
              <h1 className="max-w-lg text-2xl font-bold leading-8 tracking-[-0.4px] text-foreground sm:text-3xl sm:leading-tight">
                Register leads with protected attribution and track every payout.
              </h1>
              <p className="max-w-lg text-sm leading-relaxed text-muted-foreground">
                Complete self-registration with KYC to become an approved Edno Realty Channel
                Partner, or sign in to manage leads, bookings, and commissions.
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
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-border bg-emerald-badge text-emerald-badge-foreground">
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

          <section aria-label="Partner Portal Sign-In Form" className="w-full">
            <Card className="space-y-5 p-6 sm:p-8">
              <div
                role="tablist"
                aria-label="Partner portal mode"
                className="grid grid-cols-2 gap-1 rounded border border-border bg-surface-low p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'login'}
                  onClick={() => setActiveTab('login')}
                  className={`h-9 rounded-sm px-3 text-xs font-medium transition-colors duration-150 ease-out ${
                    activeTab === 'login'
                      ? 'border border-border bg-card text-foreground'
                      : 'border border-transparent text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Partner Login
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'onboard'}
                  onClick={() => setActiveTab('onboard')}
                  className={`h-9 rounded-sm px-3 text-xs font-medium transition-colors duration-150 ease-out ${
                    activeTab === 'onboard'
                      ? 'border border-border bg-card text-foreground'
                      : 'border border-transparent text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Register (KYC)
                </button>
              </div>

              {activeTab === 'login' ? (
                <div className="space-y-4">
                  <div className="space-y-1">
                    <h2 className="text-2xl font-bold leading-8 tracking-[-0.4px] text-foreground">
                      Sign in to Partner Portal
                    </h2>
                  </div>
                  <PortalAuthCard
                    role="partner"
                    ctaLabel="Sign In as Partner"
                    helperText="Manage registered buyer leads, referral links, verified projects, and payout ledger."
                  />
                  <div className="flex flex-wrap items-center justify-center gap-1.5 border-t border-border pt-4 text-[13px] text-muted-foreground">
                    <span>New channel partner?</span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('onboard')}
                      className="text-xs font-medium text-brand hover:underline"
                    >
                      Register with KYC
                    </button>
                    <span aria-hidden="true">·</span>
                    <Link
                      href="/partner-status"
                      className="text-xs font-medium text-brand hover:underline"
                    >
                      Check Status
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="space-y-1">
                    <h2 className="text-2xl font-bold leading-8 tracking-[-0.4px] text-foreground">
                      Channel Partner KYC Registration
                    </h2>
                    <p className="text-[13px] leading-[18px] text-muted-foreground">
                      Register as an individual broker or agency to receive your unique referral
                      code and commission dashboard access.
                    </p>
                  </div>

                  <ul className="space-y-2 rounded-md border border-border bg-surface-low p-4 text-xs text-foreground">
                    {[
                      'Full name / agency name & verified email/mobile',
                      'Operating city selection & RERA ID (if applicable)',
                      'PAN & bank details for commission payouts',
                      'Track approval progress anytime via Partner Status',
                    ].map((req) => (
                      <li key={req} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-badge-foreground" />
                        <span>{req}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="space-y-2">
                    <Button asChild size="lg" className="h-11 w-full">
                      <Link href="/partner-register">
                        <span>Proceed to Partner Registration</span>
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </Button>
                    <Button asChild variant="outline" size="lg" className="h-11 w-full">
                      <Link href="/partner-status">Check Existing Application Status</Link>
                    </Button>
                  </div>

                  <div className="flex items-center justify-center gap-1.5 border-t border-border pt-4 text-[13px] text-muted-foreground">
                    <span>Already approved?</span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('login')}
                      className="text-xs font-medium text-brand hover:underline"
                    >
                      Sign in here
                    </button>
                  </div>
                </div>
              )}
            </Card>
          </section>
        </div>
      </main>
    </div>
  );
}
