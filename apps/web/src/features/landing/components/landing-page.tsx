'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  Building2,
  CheckCircle2,
  Handshake,
  Home,
  Mail,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import type { ApiSuccessResponse } from '@real-estate/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiClient, ApiClientError } from '@/lib/api-client';
import { LandingHeader } from './landing-header';
import { EarlyAccessCard } from './early-access-card';
import { EdnoLogo } from '@/components/common/edno-logo';

const STAKEHOLDER_CARDS: Array<{
  role: 'partner' | 'customer' | 'builder';
  icon: typeof Handshake;
  title: string;
  description: string;
  cta: string;
  href?: string;
}> = [
  {
    role: 'partner',
    icon: Handshake,
    title: 'For Partners',
    description: 'Brokers & Individual Referral Partners can join our growing network.',
    cta: 'Register Your Interest',
    href: '/partner-register',
  },
  {
    role: 'customer',
    icon: Home,
    title: 'For Customers',
    description: 'Discover the best Residential & Commercial Properties.',
    cta: 'Get Early Access',
  },
  {
    role: 'builder',
    icon: Building2,
    title: 'For Builders',
    description: 'Showcase your projects to a wider audience.',
    cta: 'Partner With Us',
  },
];

// Target launch countdown (~27 days ahead on initial render, ticking live every second)
const LAUNCH_OFFSET_MS = ((27 * 24 + 2) * 60 + 23) * 60 * 1000 + 9 * 1000;

function formatTwoDigits(value: number): string {
  return String(Math.max(0, value)).padStart(2, '0');
}

export function LandingPage() {
  const [cities, setCities] = React.useState<Array<{ id: number; name: string; state_code: string }>>([]);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [selectedRole, setSelectedRole] = React.useState<'customer' | 'builder' | 'partner'>('customer');

  // Countdown timer
  const [remainingMs, setRemainingMs] = React.useState(LAUNCH_OFFSET_MS);
  React.useEffect(() => {
    const targetTime = Date.now() + LAUNCH_OFFSET_MS;
    const timer = setInterval(() => {
      setRemainingMs(Math.max(0, targetTime - Date.now()));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Footer subscribe state (persisted to PostgreSQL via /public/early-access)
  const [subEmail, setSubEmail] = React.useState('');
  const [subConsent, setSubConsent] = React.useState(false);
  const [subLoading, setSubLoading] = React.useState(false);
  const [subSuccess, setSubSuccess] = React.useState<string | null>(null);
  const [subError, setSubError] = React.useState<string | null>(null);

  React.useEffect(() => {
    apiClient
      .get<
        ApiSuccessResponse<{
          cities: Array<{ id: number; name: string; state_code: string }>;
        }>
      >('/public/cities')
      .then((res) => setCities(res.data.cities))
      .catch(() => {
        // Keep graceful defaults if offline.
      });
  }, []);

  const primaryCity = cities[0]?.name ?? 'Jaipur';
  const totalSeconds = Math.floor(remainingMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  async function handleSubscribe(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setSubError(null);
    setSubSuccess(null);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(subEmail.trim())) {
      setSubError('Please enter a valid email address.');
      return;
    }
    if (!subConsent) {
      setSubError('Please check the consent box to subscribe.');
      return;
    }

    setSubLoading(true);
    try {
      const namePrefix = subEmail.trim().split('@')[0] || 'Subscriber';
      await apiClient.post('/public/early-access', {
        role: 'customer',
        full_name: namePrefix,
        email: subEmail.trim(),
        city_id: cities[0]?.id,
        notes: 'Launch updates subscription from landing footer',
      });
      setSubSuccess('Subscribed! You will receive launch updates.');
      setSubEmail('');
    } catch (err) {
      setSubError(
        err instanceof ApiClientError ? err.message : 'Subscription failed. Please try again.',
      );
    } finally {
      setSubLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <LandingHeader
        onOpenRegister={() => {
          setSelectedRole('customer');
          setModalOpen(true);
        }}
      />

      <main className="mx-auto max-w-6xl px-4 pb-20 pt-10 md:px-6 md:pt-14">
        {/* Hero Split Section */}
        <section id="about" className="grid items-center gap-10 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="space-y-5">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              COMING SOON
            </p>

            <h1 className="text-4xl font-bold leading-[1.12] tracking-tight sm:text-5xl">
              <span className="block text-foreground">Redefining Real Estate.</span>
              <span className="block text-primary">Connecting Opportunities.</span>
            </h1>

            <p className="max-w-lg text-base leading-relaxed text-muted-foreground">
              A real estate platform for property seekers, builders, brokers, and referral partners.
            </p>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2.5 pt-1 text-xs font-medium text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-primary" />
                Launching in {primaryCity}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <BarChart3 className="h-3.5 w-3.5 text-primary" />
                Plans to expand across India
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                Built for real estate partnerships
              </span>
            </div>
          </div>

          <Card className="overflow-hidden rounded-2xl p-0 shadow-card">
            <div className="relative aspect-[16/10] w-full overflow-hidden bg-muted">
              <img
                src="/images/hero-building.jpg"
                alt="Modern residential apartment building"
                className="h-full w-full object-cover"
              />
            </div>
          </Card>
        </section>

        {/* Countdown Banner */}
        <section className="mt-10">
          <div className="flex flex-col justify-between gap-6 rounded-2xl bg-primary px-6 py-6 text-primary-foreground shadow-card md:flex-row md:items-center md:px-8">
            <div className="space-y-1">
              <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
                Something Big Is Coming!
              </h2>
              <p className="inline-flex items-center gap-1.5 text-xs text-primary-foreground/80">
                <MapPin className="h-3.5 w-3.5" />
                Launching soon in {primaryCity}, India
              </p>
            </div>

            <div className="grid grid-cols-4 gap-2.5 sm:gap-3">
              {[
                { label: 'Days', value: formatTwoDigits(days) },
                { label: 'Hours', value: formatTwoDigits(hours) },
                { label: 'Minutes', value: formatTwoDigits(minutes) },
                { label: 'Seconds', value: formatTwoDigits(seconds) },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex min-w-[68px] flex-col items-center justify-center rounded-xl border border-primary-foreground/15 bg-primary-foreground/10 px-3 py-2.5 sm:min-w-[80px]"
                >
                  <span className="text-xl font-bold tabular-nums sm:text-2xl">
                    {item.value}
                  </span>
                  <span className="text-[11px] text-primary-foreground/75">{item.label}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 3 Stakeholder Cards */}
        <section id="stakeholders" className="mt-8">
          <div className="grid gap-5 md:grid-cols-3">
            {STAKEHOLDER_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <Card key={card.title} className="flex flex-col justify-between">
                  <CardHeader>
                    <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-muted shadow-card-inner">
                      <Icon className="h-5 w-5 text-foreground" />
                    </span>
                    <CardTitle className="text-lg">{card.title}</CardTitle>
                    <CardDescription>{card.description}</CardDescription>
                  </CardHeader>
                  <CardContent className="pt-2">
                    {card.href ? (
                      <Button asChild variant="outline" size="pill">
                        <Link href={card.href}>
                          {card.cta}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="pill"
                        onClick={() => {
                          setSelectedRole(card.role);
                          setModalOpen(true);
                        }}
                      >
                        {card.cta}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      </main>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto p-0">
          <DialogTitle className="sr-only">Connect With EDNO Realty</DialogTitle>
          <EarlyAccessCard cities={cities} defaultRole={selectedRole} />
        </DialogContent>
      </Dialog>

      {/* Footer matching reference layout using current theme */}
      <footer id="contact" className="border-t border-border bg-card">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-8 px-4 py-10 md:flex-row md:items-center md:px-6">
          <div className="space-y-2">
            <EdnoLogo variant="horizontal" />
            <p className="text-xs text-muted-foreground">
              © {new Date().getFullYear()} EDNO Realty • {primaryCity}, India
            </p>
          </div>

          <form onSubmit={handleSubscribe} className="w-full max-w-md space-y-2.5">
            <Label htmlFor="footer-subscribe-email" className="text-sm font-medium text-foreground">
              Get launch updates
            </Label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="footer-subscribe-email"
                  type="email"
                  value={subEmail}
                  onChange={(e) => setSubEmail(e.target.value)}
                  placeholder="Email address"
                  className="pl-9"
                />
              </div>
              <Button type="submit" disabled={subLoading}>
                {subLoading ? 'Saving...' : 'Subscribe'}
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="footer-consent"
                checked={subConsent}
                onCheckedChange={(checked) => setSubConsent(Boolean(checked))}
              />
              <Label htmlFor="footer-consent" className="text-xs font-normal text-muted-foreground">
                I consent to launch updates and can unsubscribe at any time.
              </Label>
            </div>
            {subError ? <p className="text-xs text-destructive">{subError}</p> : null}
            {subSuccess ? (
              <p className="inline-flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {subSuccess}
              </p>
            ) : null}
          </form>
        </div>
      </footer>
    </div>
  );
}
