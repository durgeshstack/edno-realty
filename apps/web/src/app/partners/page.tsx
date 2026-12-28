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
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-4 px-4 md:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <Link href="/" aria-label="EDNO Realty Home" className="flex items-center">
              <EdnoLogo variant="horizontal" className="h-7" />
            </Link>
            <span className="hidden h-5 w-px bg-border sm:block" aria-hidden="true" />
            <span className="hidden items-center gap-1.5 rounded-sm bg-emerald-badge px-2.5 py-0.5 text-xs font-semibold text-emerald-badge-foreground sm:inline-flex">
              <Handshake className="h-3.5 w-3.5" />
              Partner Portal
            </span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeSwitcher />
            <Button asChild variant="outline" size="sm">
              <Link href="/builders">For Builders</Link>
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
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-badge px-3 py-1 text-xs font-semibold text-emerald-badge-foreground">
            <Handshake className="h-3.5 w-3.5" />
            For Channel Partners &amp; Brokers
          </span>
          <h1 className="text-3xl font-bold leading-tight tracking-tight text-foreground md:text-4xl">
            Register leads with protected attribution and track every payout.
          </h1>
          <p className="max-w-xl text-sm leading-relaxed text-muted-foreground md:text-base">
            Complete self-registration with KYC to become an approved Edno Realty Channel Partner,
            or sign in to manage leads, bookings, and commissions.
          </p>

          <div className="grid grid-cols-1 gap-3 pt-2">
            {BENEFITS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3 rounded-md border border-border bg-card p-4"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-border bg-emerald-badge text-emerald-badge-foreground">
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
          <Card className="mx-auto max-w-lg p-6">
            <div className="mb-5 grid grid-cols-2 gap-1 rounded border border-border bg-surface-low p-1">
              <button
                type="button"
                onClick={() => setActiveTab('login')}
                className={`rounded-sm px-3 py-2 text-xs font-semibold transition-colors duration-150 ease-out ${
                  activeTab === 'login'
                    ? 'border border-border bg-card text-foreground'
                    : 'border border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                Partner Login
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('onboard')}
                className={`rounded-sm px-3 py-2 text-xs font-semibold transition-colors duration-150 ease-out ${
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
                <div>
                  <h2 className="text-lg font-semibold tracking-tight text-foreground">
                    Sign in to Partner Portal
                  </h2>
                </div>
                <PortalAuthCard
                  role="partner"
                  ctaLabel="Sign In as Partner"
                  helperText="Manage registered buyer leads, referral links, verified projects, and payout ledger."
                />
                <p className="border-t border-border pt-4 text-center text-xs text-muted-foreground">
                  New channel partner?{' '}
                  <button
                    type="button"
                    onClick={() => setActiveTab('onboard')}
                    className="font-semibold text-brand hover:underline"
                  >
                    Register with KYC
                  </button>
                  {' · '}
                  <Link href="/partner-status" className="font-semibold text-brand hover:underline">
                    Check Status
                  </Link>
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <h2 className="text-lg font-semibold tracking-tight text-foreground">
                    Partner Self-Registration (KYC)
                  </h2>
                  <p className="text-[13px] leading-[18px] text-muted-foreground">
                    Register as an individual broker or agency to receive your unique referral code
                    and commission dashboard access.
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
                  <Button asChild size="lg" className="h-10 w-full">
                    <Link href="/partner-register">
                      <span>Proceed to Partner Registration</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="lg" className="h-10 w-full">
                    <Link href="/partner-status">Check Existing Application Status</Link>
                  </Button>
                </div>

                <p className="border-t border-border pt-4 text-center text-xs text-muted-foreground">
                  Already approved?{' '}
                  <button
                    type="button"
                    onClick={() => setActiveTab('login')}
                    className="font-semibold text-brand hover:underline"
                  >
                    Sign in here
                  </button>
                </p>
              </div>
            )}
          </Card>
        </section>
      </main>
    </div>
  );
}
