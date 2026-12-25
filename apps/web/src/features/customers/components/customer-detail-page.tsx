'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Edit3,
  History,
  Lock,
  Phone,
  Target,
} from 'lucide-react';
import type {
  CustomerCommunicationItem,
  CustomerDetailRecord,
  CustomerEditHistoryItem,
  CustomerTimelineEvent,
} from '@real-estate/shared';
import { showFeedbackFromNotice } from '@/components/common/feedback-modal';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  formatCurrencyInr,
  formatDateOnly,
  formatDateTime,
  LeadSourceBadge,
  LeadStatusBadge,
} from '@/features/leads/components/lead-badges';
import { encodeRouteId } from '@/lib/url-id';
import { customersApi } from '../api/customers-api';
import { EditCustomerModal } from './customer-modals';

type CustomerTab = 'timeline' | 'leads' | 'bookings' | 'communications' | 'edit_history';

export function CustomerDetailPage({ customerId }: { customerId: number }) {
  const [customer, setCustomer] = React.useState<CustomerDetailRecord | null>(null);
  const [timeline, setTimeline] = React.useState<CustomerTimelineEvent[]>([]);
  const [communications, setCommunications] = React.useState<CustomerCommunicationItem[]>([]);
  const [editHistory, setEditHistory] = React.useState<CustomerEditHistoryItem[]>([]);
  const [activeTab, setActiveTab] = React.useState<CustomerTab>('timeline');

  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [toast, setToast] = React.useState<string | null>(null);
  const [editOpen, setEditOpen] = React.useState(false);

  const showToast = React.useCallback((message: string) => {
    setToast(message);
    showFeedbackFromNotice(message);
    setTimeout(() => setToast(null), 4000);
  }, []);

  const loadAll = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [detailRes, timelineRes, commsRes, historyRes] = await Promise.all([
        customersApi.getById(customerId),
        customersApi.timeline(customerId),
        customersApi.communications(customerId),
        customersApi.editHistory(customerId),
      ]);
      setCustomer(detailRes);
      setTimeline(timelineRes.events);
      setCommunications(commsRes.communications);
      setEditHistory(historyRes.edit_history);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load customer details');
    } finally {
      setIsLoading(false);
    }
  }, [customerId]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  if (isLoading) {
    return (
      <PageContainer>
        <div className="space-y-4">
          <div className="h-10 w-48 animate-pulse rounded-xl bg-muted/60" />
          <div className="h-44 animate-pulse rounded-2xl bg-muted/60" />
          <div className="h-64 animate-pulse rounded-2xl bg-muted/60" />
        </div>
      </PageContainer>
    );
  }

  if (error || !customer) {
    return (
      <PageContainer>
        <Card className="rounded-2xl border-destructive/30">
          <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
            <AlertTriangle className="h-8 w-8 text-destructive" />
            <div className="text-sm font-medium text-foreground">
              {error ?? 'Customer not found'}
            </div>
            <div className="flex gap-2">
              <Button variant="outline" asChild>
                <Link href="/city-admin/customers">Back to Customers</Link>
              </Button>
              <Button onClick={() => void loadAll()}>Retry</Button>
            </div>
          </CardContent>
        </Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <div className="mb-3">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/city-admin/customers">
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back to Customers
          </Link>
        </Button>
      </div>

      <PageHeader
        title={`${customer.full_name} · ${customer.customer_code}`}
        description={`Created ${formatDateOnly(customer.created_at)} · Last login ${customer.last_login_at ? formatDateTime(customer.last_login_at) : 'Never'}`}
        actions={
          <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
            <Edit3 className="mr-1.5 h-4 w-4" />
            Edit Contact Info
          </Button>
        }
      />

      {toast && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <div className="mb-5 grid gap-4 lg:grid-cols-2">
        <Card className="rounded-2xl border-border shadow-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Basic Info</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Mobile</span>
              <span className="font-medium text-foreground">{customer.mobile}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Email</span>
              <span className="text-foreground">{customer.email ?? '—'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">City</span>
              <span className="text-foreground">
                {customer.city.name} {customer.city.state_code ? `(${customer.city.state_code})` : ''}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Address</span>
              <span className="text-right text-foreground">{customer.address ?? '—'}</span>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border shadow-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Attribution & Consent</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Source</span>
              <LeadSourceBadge source={customer.source} />
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Partner</span>
              <span className="font-medium text-foreground">
                {customer.source_partner?.name ?? '—'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Attribution Type</span>
              <span className="capitalize text-foreground">{customer.attribution_type}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Locked Until</span>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-foreground">
                <Lock className="h-3.5 w-3.5 text-amber-500" />
                {customer.attribution_locked_until
                  ? formatDateOnly(customer.attribution_locked_until)
                  : 'Not locked'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Consent</span>
              <span className="text-foreground">
                {customer.consent_given
                  ? `Given (${formatDateOnly(customer.consent_at)})`
                  : 'Pending'}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="rounded-2xl border-border shadow-card">
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Leads</div>
            <div className="mt-1 text-xl font-semibold text-foreground">
              {customer.summary.total_leads}
            </div>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-border shadow-card">
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Bookings</div>
            <div className="mt-1 text-xl font-semibold text-foreground">
              {customer.summary.total_bookings}
            </div>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-border shadow-card">
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Business Value</div>
            <div className="mt-1 text-xl font-semibold text-emerald-600 dark:text-emerald-400">
              {formatCurrencyInr(customer.summary.total_business_value)}
            </div>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-border shadow-card">
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">Communications</div>
            <div className="mt-1 text-xl font-semibold text-foreground">
              {customer.summary.total_communications}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="rounded-2xl border-border shadow-card">
        <div className="flex flex-wrap gap-1 border-b border-border px-4 pt-3">
          {(
            [
              { id: 'timeline', label: 'Timeline', icon: Clock, count: timeline.length },
              { id: 'leads', label: 'Leads', icon: Target, count: customer.leads.length },
              {
                id: 'bookings',
                label: 'Bookings',
                icon: CheckCircle2,
                count: customer.bookings.length,
              },
              {
                id: 'communications',
                label: 'Communications',
                icon: Phone,
                count: communications.length,
              },
              {
                id: 'edit_history',
                label: 'Edit History',
                icon: History,
                count: editHistory.length,
              },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 pb-2.5 text-sm font-medium transition ${
                  active
                    ? 'border-primary text-primary'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{t.label}</span>
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{t.count}</span>
              </button>
            );
          })}
        </div>

        <CardContent className="p-5">
          {activeTab === 'timeline' && (
            <div className="space-y-3">
              {timeline.length === 0 ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  No timeline events yet
                </div>
              ) : (
                timeline.map((ev, i) => (
                  <div
                    key={`${ev.type}-${ev.timestamp}-${i}`}
                    className="flex items-start justify-between gap-4 rounded-xl border border-border bg-muted/20 px-4 py-3 text-sm"
                  >
                    <div>
                      <div className="font-medium text-foreground">{ev.description}</div>
                      <div className="text-xs text-muted-foreground">By {ev.actor.name}</div>
                    </div>
                    <div className="shrink-0 text-xs text-muted-foreground">
                      {formatDateTime(ev.timestamp)}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'leads' && (
            <div className="space-y-3">
              {customer.leads.length === 0 ? (
                <div className="py-8 text-center text-sm text-muted-foreground">No leads yet</div>
              ) : (
                customer.leads.map((l) => (
                  <div
                    key={l.id}
                    className="flex items-center justify-between gap-4 rounded-xl border border-border bg-muted/20 px-4 py-3 text-sm"
                  >
                    <div>
                      <Link
                        href={`/city-admin/leads/${encodeRouteId(l.id)}`}
                        className="font-medium text-primary hover:underline"
                      >
                        {l.lead_code}
                      </Link>
                      <div className="text-xs text-muted-foreground">
                        {l.project?.name ?? '—'} · Assigned: {l.assigned_to?.name ?? 'Unassigned'}
                      </div>
                    </div>
                    <LeadStatusBadge status={l.status} />
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'bookings' && (
            <div className="space-y-3">
              {customer.bookings.length === 0 ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  No bookings yet
                </div>
              ) : (
                customer.bookings.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between gap-4 rounded-xl border border-border bg-muted/20 px-4 py-3 text-sm"
                  >
                    <div>
                      <Link
                        href={`/city-admin/bookings/${encodeRouteId(b.id)}`}
                        className="font-medium text-primary hover:underline"
                      >
                        {b.booking_code}
                      </Link>
                      <div className="text-xs text-muted-foreground">
                        {b.project?.name ?? '—'} · Unit {b.unit?.unit_number ?? '—'} ·{' '}
                        {formatCurrencyInr(b.total_value)}
                      </div>
                    </div>
                    <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium capitalize">
                      {b.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'communications' && (
            <div className="space-y-3">
              {communications.length === 0 ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  No communications yet
                </div>
              ) : (
                communications.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-start justify-between gap-4 rounded-xl border border-border bg-muted/20 px-4 py-3 text-sm"
                  >
                    <div>
                      <div className="font-medium capitalize text-foreground">
                        {c.channel} ({c.direction})
                      </div>
                      {c.content && <div className="mt-1 text-xs text-foreground">{c.content}</div>}
                    </div>
                    <div className="shrink-0 text-xs text-muted-foreground">
                      {formatDateTime(c.created_at)}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'edit_history' && (
            <div className="space-y-3">
              {editHistory.length === 0 ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  No edits recorded
                </div>
              ) : (
                editHistory.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-start justify-between gap-4 rounded-xl border border-border bg-muted/20 px-4 py-3 text-sm"
                  >
                    <div>
                      <div className="font-medium text-foreground">
                        {h.field_name}: {h.old_value ?? '—'} → {h.new_value ?? '—'}
                      </div>
                      <div className="mt-0.5 text-xs text-foreground">Reason: {h.edit_reason}</div>
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        By {h.edited_by?.name ?? 'City Admin'}
                      </div>
                    </div>
                    <div className="shrink-0 text-xs text-muted-foreground">
                      {formatDateTime(h.created_at)}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <EditCustomerModal
        open={editOpen}
        onOpenChange={setEditOpen}
        customer={{
          id: customer.id,
          customer_code: customer.customer_code,
          first_name: customer.first_name,
          last_name: customer.last_name,
          email: customer.email,
          mobile: customer.mobile,
          address: customer.address,
          source: customer.source,
          attribution_type: customer.attribution_type,
        }}
        onSuccess={(msg) => {
          showToast(msg);
          void loadAll();
        }}
      />
    </PageContainer>
  );
}
