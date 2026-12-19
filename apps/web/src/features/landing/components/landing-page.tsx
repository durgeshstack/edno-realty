import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  Check,
  Handshake,
  Home,
  Layers,
  MapPin,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  MetricItem,
  MetricStrip,
} from '@/components/ui/card';
import { LandingHeader } from './landing-header';
import { EarlyAccessCard } from './early-access-card';
import { EdnoLogo } from '@/components/common/edno-logo';

const ECOSYSTEM_ROLES = [
  {
    icon: Home,
    title: 'For Customers',
    subtitle: 'Discover verified residential and commercial properties.',
    points: [
      'Early access to curated Jaipur launches',
      'Clear project details without clutter',
      'Direct inquiry routing and status visibility',
    ],
    cta: 'Explore as Customer',
  },
  {
    icon: Building2,
    title: 'For Builders',
    subtitle: 'Showcase projects to a qualified, wider audience.',
    points: [
      'Structured project & inventory presentation',
      'Centralized channel partner distribution',
      'Real-time visibility across inquiries & visits',
    ],
    cta: 'Partner as Builder',
  },
  {
    icon: Handshake,
    title: 'For Brokers & Partners',
    subtitle: 'Join a growing, transparent channel partner network.',
    points: [
      'Verified builder inventory at your fingertips',
      'Clean referral registration and tracking',
      'Built for speed, trust, and clear commissions',
    ],
    cta: 'Join as Partner',
  },
];

const HIGHLIGHTS = [
  {
    icon: ShieldCheck,
    title: 'Verified Ecosystem',
    description:
      'Every project, partner, and listing is structured with clean metadata and role-based access.',
  },
  {
    icon: Layers,
    title: 'Unified Platform',
    description:
      'Customers, builders, and brokers collaborate inside one consistent workflow from discovery to closing.',
  },
  {
    icon: TrendingUp,
    title: 'Built for Growth',
    description:
      'Enterprise-ready foundation designed to scale from Jaipur across major Indian real estate markets.',
  },
  {
    icon: MapPin,
    title: 'Launching in Jaipur',
    description:
      'Focused first rollout in Vaishali Nagar and prime Jaipur corridors with early partner onboarding.',
  },
];

const PROCESS_STEPS = [
  {
    step: '01',
    title: 'Discover & Verify',
    description: 'Browse curated residential and commercial projects with structured details.',
  },
  {
    step: '02',
    title: 'Connect Directly',
    description: 'Bridge customers, builders, and channel partners without fragmented follow-ups.',
  },
  {
    step: '03',
    title: 'Close Transparently',
    description: 'Track site visits, inquiries, and milestones clearly from start to finish.',
  },
];

export function LandingPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <LandingHeader />

      <main>
        {/* Hero Section */}
        <section className="mx-auto max-w-7xl px-4 pb-16 pt-12 md:px-6 md:pb-24 md:pt-20">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-xs font-medium text-muted-foreground shadow-card-inner">
              <Sparkles className="h-3.5 w-3.5 text-foreground" />
              Launching Soon in Jaipur, Rajasthan
            </span>

            <h1 className="mt-6 text-4xl font-bold tracking-tight sm:text-5xl md:text-6xl">
              Next-Generation Real Estate Ecosystem
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground md:text-lg">
              EDNO Realty connects property customers, builders, brokers, and referral partners in
              one modern, transparent platform built for speed and trust.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Button asChild size="pill" className="px-6">
                <a href="#early-access">
                  Get Early Access
                  <ArrowRight className="h-4 w-4" />
                </a>
              </Button>
              <Button asChild variant="glass" size="pill" className="px-6">
                <Link href="/dashboard">Open Platform Preview</Link>
              </Button>
            </div>
          </div>

          {/* Architectural Overview Card */}
          <Card className="mx-auto mt-14 max-w-5xl rounded-3xl p-2 md:p-3">
            <div className="flex flex-col gap-4 rounded-2xl border border-border bg-background p-5 md:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-card shadow-card-inner">
                    <EdnoLogo variant="symbol" className="h-7 w-7" />
                  </span>
                  <div>
                    <h2 className="text-base font-semibold tracking-tight">
                      EDNO Realty Platform Snapshot
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      Pre-launch ecosystem readiness across Jaipur
                    </p>
                  </div>
                </div>
                <span className="rounded-full border border-border bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
                  UI Preview
                </span>
              </div>

              <MetricStrip>
                <MetricItem label="Launch City" value="Jaipur" meta="Phase 1 rollout" />
                <MetricItem label="Stakeholders" value="3+" meta="Customers, Builders, Partners" />
                <MetricItem label="Categories" value="2" meta="Residential & Commercial" />
                <MetricItem label="Status" value="Pre-Launch" meta="Early access open" />
              </MetricStrip>

              <div className="flex flex-wrap gap-2 pt-1">
                {['Residential', 'Commercial', 'Builders', 'Channel Partners', 'Vaishali Nagar'].map(
                  (tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-border bg-muted/60 px-3.5 py-1 text-xs font-medium text-muted-foreground"
                    >
                      {tag}
                    </span>
                  ),
                )}
              </div>
            </div>
          </Card>
        </section>

        {/* Ecosystem Roles */}
        <section id="ecosystem" className="border-t border-border/70 bg-muted/20 py-16 md:py-24">
          <div className="mx-auto max-w-7xl px-4 md:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
                Built for Every Stakeholder
              </h2>
              <p className="mt-3 text-sm text-muted-foreground md:text-base">
                One connected experience tailored for buyers, developers, and channel partners.
              </p>
            </div>

            <div className="mt-12 grid gap-5 md:grid-cols-3">
              {ECOSYSTEM_ROLES.map((role) => {
                const Icon = role.icon;
                return (
                  <Card key={role.title} className="flex flex-col justify-between">
                    <CardHeader>
                      <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-muted shadow-card-inner">
                        <Icon className="h-5 w-5 text-foreground" />
                      </span>
                      <CardTitle className="text-lg">{role.title}</CardTitle>
                      <CardDescription>{role.subtitle}</CardDescription>
                    </CardHeader>
                    <CardContent className="flex flex-1 flex-col justify-between gap-6">
                      <ul className="space-y-2.5 text-sm text-muted-foreground">
                        {role.points.map((point) => (
                          <li key={point} className="flex items-start gap-2.5">
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-foreground" />
                            <span>{point}</span>
                          </li>
                        ))}
                      </ul>
                      <Button asChild variant="glass" size="pill" className="w-full">
                        <a href="#early-access">{role.cta}</a>
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>

        {/* Platform Highlights */}
        <section id="highlights" className="mx-auto max-w-7xl px-4 py-16 md:px-6 md:py-24">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
              Designed for Clarity & Scale
            </h2>
            <p className="mt-3 text-sm text-muted-foreground md:text-base">
              Enterprise architecture underneath a clean, minimal experience.
            </p>
          </div>

          <div className="mt-12 grid gap-5 sm:grid-cols-2">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <Card key={item.title} className="p-6">
                  <div className="flex items-start gap-4">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-muted shadow-card-inner">
                      <Icon className="h-5 w-5 text-foreground" />
                    </span>
                    <div className="space-y-1.5">
                      <h3 className="text-base font-semibold tracking-tight">{item.title}</h3>
                      <p className="text-sm leading-relaxed text-muted-foreground">
                        {item.description}
                      </p>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        </section>

        {/* Process */}
        <section id="process" className="border-t border-border/70 bg-muted/20 py-16 md:py-24">
          <div className="mx-auto max-w-7xl px-4 md:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-3xl font-bold tracking-tight md:text-4xl">How It Works</h2>
              <p className="mt-3 text-sm text-muted-foreground md:text-base">
                A straightforward three-step journey from property discovery to closing.
              </p>
            </div>

            <div className="mt-12 grid divide-y divide-border overflow-hidden rounded-3xl border border-border bg-card shadow-card md:grid-cols-3 md:divide-x md:divide-y-0">
              {PROCESS_STEPS.map((item) => (
                <div key={item.step} className="p-7">
                  <span className="inline-flex rounded-full border border-border bg-muted px-3 py-1 text-xs font-semibold tabular-nums text-foreground">
                    Step {item.step}
                  </span>
                  <h3 className="mt-4 text-lg font-semibold tracking-tight">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Early Access Form (UI Only) */}
        <section id="early-access" className="mx-auto max-w-4xl px-4 py-16 md:px-6 md:py-24">
          <EarlyAccessCard />
        </section>
      </main>

      <footer className="border-t border-border bg-card">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row md:px-6">
          <div className="flex items-center gap-3 text-foreground">
            <EdnoLogo variant="horizontal" />
            <span className="text-xs font-normal text-muted-foreground">• Jaipur, Rajasthan</span>
          </div>
          <div className="flex items-center gap-5 text-xs">
            <Link href="/login" className="hover:text-foreground">
              Sign in
            </Link>
            <Link href="/dashboard" className="hover:text-foreground">
              Dashboard
            </Link>
            <span>© {new Date().getFullYear()} EDNO Realty</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
