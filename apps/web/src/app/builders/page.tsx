'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  FileCheck2,
  Layers3,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EdnoLogo } from '@/components/common/edno-logo';
import { ThemeSwitcher } from '@/components/common/theme-switcher';
import { PortalAuthCard } from '@/features/auth/components/portal-auth-card';
import { BuilderOnboardingDrawer } from '@/features/discovery/components/builder-onboarding-drawer';

const BENEFITS = [
  {
    icon: ShieldCheck,
    title: 'Dual-Verified Listings',
    description: 'Publish RERA-verified residential, commercial, and industrial projects to qualified buyers.',
  },
  {
    icon: Layers3,
    title: 'Live Variant Inventory',
    description: 'Manage configurations, pricing bands, floor plans, and unit availability from one console.',
  },
  {
    icon: FileCheck2,
    title: 'Offline Office Finalization',
    description: 'Track site visits, confirm allotments at your office, and reconcile commissions cleanly.',
  },
];

export default function BuildersPortalPage() {
  const [activeTab, setActiveTab] = React.useState<'login' | 'onboard'>('login');
  const [drawerOpen, setDrawerOpen] = React.useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-4 px-4 md:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <Link href="/" aria-label="EDNO Realty Home" className="flex items-center">
              <EdnoLogo variant="horizontal" className="h-7" />
            </Link>
            <span className="hidden h-5 w-px bg-border sm:block" aria-hidden="true" />
            <span className="hidden items-center gap-1.5 rounded-sm bg-indigo-badge px-2.5 py-0.5 text-xs font-semibold text-indigo-badge-foreground sm:inline-flex">
              <Building2 className="h-3.5 w-3.5" />
              Builder Portal
            </span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeSwitcher />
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
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-badge px-3 py-1 text-xs font-semibold text-indigo-badge-foreground">
            <Building2 className="h-3.5 w-3.5" />
            For RERA-Registered Builders
          </span>
          <h1 className="text-3xl font-bold leading-tight tracking-tight text-foreground md:text-4xl">
            Manage projects, live inventory, and verified bookings in one workspace.
          </h1>
          <p className="max-w-xl text-sm leading-relaxed text-muted-foreground md:text-base">
            Onboard your development company with GSTIN, PAN, and RERA verification, or sign in to
            manage variants, site visits, and commission settlements.
          </p>

          <div className="grid grid-cols-1 gap-3 pt-2">
            {BENEFITS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3 rounded-md border border-border bg-card p-4"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-border bg-active-tint text-brand">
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
                Builder Login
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
                Onboard Company
              </button>
            </div>

            {activeTab === 'login' ? (
              <div className="space-y-4">
                <div>
                  <h2 className="text-lg font-semibold tracking-tight text-foreground">
                    Sign in to Builder Portal
                  </h2>
                </div>
                <PortalAuthCard
                  role="builder"
                  ctaLabel="Sign In to Builder Portal"
                  helperText="Access your projects, variant inventory, site visit confirmations, and commission statements."
                />
                <p className="border-t border-border pt-4 text-center text-xs text-muted-foreground">
                  New developer on Edno Realty?{' '}
                  <button
                    type="button"
                    onClick={() => setActiveTab('onboard')}
                    className="font-semibold text-brand hover:underline"
                  >
                    Start Builder Onboarding
                  </button>
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <h2 className="text-lg font-semibold tracking-tight text-foreground">
                    Builder Onboarding Application
                  </h2>
                  <p className="text-[13px] leading-[18px] text-muted-foreground">
                    Submit your company details and compliance documents. Our team verifies RERA,
                    GSTIN, and PAN before activating your Builder Portal account.
                  </p>
                </div>

                <ul className="space-y-2 rounded-md border border-border bg-surface-low p-4 text-xs text-foreground">
                  {[
                    'Company legal name & authorized director contact',
                    'Valid GSTIN & company PAN details',
                    'RERA registration number (optional during draft)',
                    'Agreement / authorization document',
                  ].map((req) => (
                    <li key={req} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-badge-foreground" />
                      <span>{req}</span>
                    </li>
                  ))}
                </ul>

                <Button
                  type="button"
                  size="lg"
                  className="h-10 w-full"
                  onClick={() => setDrawerOpen(true)}
                >
                  <span>Start Onboarding Application</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>

                <p className="border-t border-border pt-4 text-center text-xs text-muted-foreground">
                  Already onboarded and approved?{' '}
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

      <BuilderOnboardingDrawer open={drawerOpen} onOpenChange={setDrawerOpen} />
    </div>
  );
}
