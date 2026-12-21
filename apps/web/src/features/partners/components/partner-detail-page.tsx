'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Edit,
  Landmark,
  LogOut,
  Mail,
  MapPin,
  Plus,
  Power,
  RotateCcw,
  ScrollText,
  Shield,
  Trash2,
} from 'lucide-react';
import { LoadingState } from '@/components/common/states';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatINR, formatISTDateTime, formatRelativeTime } from '../data/mock-partners-data';
import { useCitiesStore } from '@/features/cities/stores/cities-store';
import { usePartnersStore } from '../stores/partners-store';
import type { PartnerDeleteBlockDetails } from '../types';
import {
  AddPartnerCitiesModal,
  DeletePartnerBlockedModal,
  EditPartnerModal,
} from './partner-modals';
import { PartnerCategoryBadge, PartnerStatusBadge } from './partners-list-page';

interface PartnerDetailPageProps {
  partnerId: number | null;
}

export function PartnerDetailPage({ partnerId }: PartnerDetailPageProps): React.JSX.Element {
  const partners = usePartnersStore((s) => s.partners);
  const auditLogs = usePartnersStore((s) => s.auditLogs);
  const isLoading = usePartnersStore((s) => s.isLoading);
  const loadPartners = usePartnersStore((s) => s.loadPartners);
  const updatePartnerAsync = usePartnersStore((s) => s.updatePartnerAsync);
  const changeStatusAsync = usePartnersStore((s) => s.changeStatusAsync);
  const softDeleteAsync = usePartnersStore((s) => s.softDeleteAsync);
  const restoreAsync = usePartnersStore((s) => s.restoreAsync);
  const addCitiesAsync = usePartnersStore((s) => s.addCitiesAsync);
  const removeCityAsync = usePartnersStore((s) => s.removeCityAsync);
  const resendInviteAsync = usePartnersStore((s) => s.resendInviteAsync);
  const forceLogoutAsync = usePartnersStore((s) => s.forceLogoutAsync);
  const loadCities = useCitiesStore((s) => s.loadCities);

  React.useEffect(() => {
    void loadCities(true);
    void loadPartners(true);
  }, [loadCities, loadPartners]);

  const partner = React.useMemo(
    () => (partnerId !== null ? partners.find((p) => p.id === partnerId) ?? null : null),
    [partners, partnerId],
  );

  const logs = React.useMemo(
    () => (partnerId !== null ? auditLogs.filter((l) => l.partner_id === partnerId) : []),
    [auditLogs, partnerId],
  );

  const [editOpen, setEditOpen] = React.useState(false);
  const [addCitiesOpen, setAddCitiesOpen] = React.useState(false);
  const [deleteBlocked, setDeleteBlocked] = React.useState<PartnerDeleteBlockDetails | null>(null);
  const [feedback, setFeedback] = React.useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const showFeedback = (type: 'ok' | 'error', text: string): void => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4000);
  };

  if (!partner && isLoading) {
    return (
      <PageContainer>
        <LoadingState label="Loading partner profile..." />
      </PageContainer>
    );
  }

  if (!partner) {
    return (
      <PageContainer>
        <Card className="p-8 text-center">
          <h2 className="text-lg font-semibold text-foreground">Partner Not Found</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            The partner profile you requested does not exist.
          </p>
          <Button className="mt-4" variant="outline" asChild>
            <Link href="/super-admin/partners">Back to Partners</Link>
          </Button>
        </Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer className="space-y-6">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/super-admin/partners">
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back to Partners
          </Link>
        </Button>
        <div className="flex items-center gap-2">
          <PartnerCategoryBadge category={partner.category} />
          <PartnerStatusBadge status={partner.status} />
        </div>
      </div>

      <PageHeader
        title={partner.business_name || partner.name}
        description={`${partner.partner_code} · Referral Code: ${partner.referral_code} · Approved by ${partner.approved_by}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {partner.status !== 'deleted' ? (
              <>
                <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
                  <Edit className="mr-1.5 h-4 w-4" /> Edit
                </Button>
                {partner.status === 'pending_password_setup' ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      void resendInviteAsync(partner.id).then((res) => {
                        if (res.ok) showFeedback('ok', `Password setup email resent to ${partner.email}.`);
                        else showFeedback('error', res.error ?? 'Failed to resend invite.');
                      });
                    }}
                  >
                    <Mail className="mr-1.5 h-4 w-4" /> Resend Setup Link
                  </Button>
                ) : null}
                {partner.status === 'active' ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      void changeStatusAsync(partner.id, 'suspended').then((res) => {
                        if (res.ok) showFeedback('ok', 'Partner suspended and active sessions revoked.');
                        else showFeedback('error', res.error ?? 'Failed to suspend partner.');
                      });
                    }}
                  >
                    <Power className="mr-1.5 h-4 w-4" /> Suspend
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      void changeStatusAsync(partner.id, 'active').then((res) => {
                        if (res.ok) showFeedback('ok', 'Partner activated.');
                        else showFeedback('error', res.error ?? 'Failed to activate partner.');
                      });
                    }}
                  >
                    <CheckCircle2 className="mr-1.5 h-4 w-4" /> Activate
                  </Button>
                )}
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    void softDeleteAsync(partner.id).then((res) => {
                      if (!res.ok && res.deleteBlocked) {
                        setDeleteBlocked(res.deleteBlocked);
                      } else if (res.ok) {
                        showFeedback('ok', 'Partner moved to deleted.');
                      } else {
                        showFeedback('error', res.error ?? 'Cannot delete partner.');
                      }
                    });
                  }}
                >
                  <Trash2 className="mr-1.5 h-4 w-4" /> Delete
                </Button>
              </>
            ) : (
              <Button
                size="sm"
                onClick={() => {
                  void restoreAsync(partner.id).then((res) => {
                    if (res.ok) showFeedback('ok', 'Partner restored.');
                    else showFeedback('error', res.error ?? 'Failed to restore partner.');
                  });
                }}
              >
                <RotateCcw className="mr-1.5 h-4 w-4" /> Restore
              </Button>
            )}
          </div>
        }
      />

      {feedback ? (
        <div
          className={
            feedback.type === 'ok'
              ? 'rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-400'
              : 'rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive'
          }
        >
          {feedback.text}
        </div>
      ) : null}

      {/* 4-card performance strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Total Leads</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">{partner.total_leads}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Bookings</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">{partner.bookings_count}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Commission Earned</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
            {formatINR(partner.commission_total)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Commission Paid</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatINR(partner.commission_paid)}
          </p>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="p-5">
            <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground">
              <Building2 className="h-4 w-4 text-muted-foreground" />
              Basic Information & Security
            </h3>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">Primary Contact</dt>
                <dd className="font-medium text-foreground">{partner.name}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Email</dt>
                <dd className="font-medium text-foreground">{partner.email}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Mobile</dt>
                <dd className="font-medium text-foreground">{partner.mobile}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">PAN</dt>
                <dd className="font-mono font-medium text-foreground">{partner.pan}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Partner Code</dt>
                <dd className="font-mono font-medium text-foreground">{partner.partner_code}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Referral Code</dt>
                <dd className="font-mono font-medium text-foreground">{partner.referral_code}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">2FA Status (Optional)</dt>
                <dd className="font-medium text-foreground">
                  {partner.twofa_enabled ? 'Enabled' : 'Not Enabled'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Last Login</dt>
                <dd className="font-medium text-foreground">
                  {partner.last_login_at
                    ? `${formatRelativeTime(partner.last_login_at)} (${partner.last_login_ip ?? '—'})`
                    : 'Never'}
                </dd>
              </div>
            </dl>
          </Card>

          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <MapPin className="h-4 w-4 text-muted-foreground" />
                Mapped Cities ({partner.cities.length})
              </h3>
              {partner.status !== 'deleted' ? (
                <Button variant="outline" size="sm" onClick={() => setAddCitiesOpen(true)}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" /> Add Cities
                </Button>
              ) : null}
            </div>
            {partner.cities.length === 0 ? (
              <p className="text-sm text-muted-foreground">No cities mapped yet.</p>
            ) : (
              <div className="divide-y divide-border">
                {partner.cities.map((c) => (
                  <div key={c.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div>
                      <span className="font-medium text-foreground">{c.name}</span>
                      <span className="ml-1.5 text-xs text-muted-foreground">({c.state_code})</span>
                      <p className="text-[11px] text-muted-foreground">
                        {c.active_leads} active lead(s)
                      </p>
                    </div>
                    {partner.status !== 'deleted' ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => {
                          void removeCityAsync(partner.id, c.id).then((res) => {
                            if (!res.ok) {
                              showFeedback('error', res.error ?? 'Could not remove city.');
                            } else {
                              showFeedback('ok', `${c.name} removed from partner.`);
                            }
                          });
                        }}
                      >
                        Remove
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-5">
            <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground">
              <Landmark className="h-4 w-4 text-muted-foreground" />
              Bank Details
            </h3>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">Account Holder</dt>
                <dd className="font-medium text-foreground">{partner.bank.account_name || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Bank Name</dt>
                <dd className="font-medium text-foreground">{partner.bank.bank_name || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Account Number</dt>
                <dd className="font-mono font-medium text-foreground">
                  {partner.bank.account_number || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">IFSC Code</dt>
                <dd className="font-mono font-medium text-foreground">{partner.bank.ifsc || '—'}</dd>
              </div>
            </dl>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Shield className="h-4 w-4 text-muted-foreground" />
                Active Sessions ({partner.active_sessions.length})
              </h3>
              {partner.active_sessions.length > 0 ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    void forceLogoutAsync(partner.id).then((res) => {
                      if (res.ok) showFeedback('ok', `Revoked ${res.sessionsRevoked ?? 0} active session(s).`);
                      else showFeedback('error', res.error ?? 'Failed to revoke sessions.');
                    });
                  }}
                >
                  <LogOut className="mr-1 h-3.5 w-3.5" /> Force Logout All
                </Button>
              ) : null}
            </div>
            {partner.active_sessions.length === 0 ? (
              <p className="text-xs text-muted-foreground">No active sessions.</p>
            ) : (
              <div className="space-y-2">
                {partner.active_sessions.map((s) => (
                  <div key={s.id} className="rounded-lg border border-border bg-muted/20 p-2.5 text-xs">
                    <p className="font-medium text-foreground">{s.device}</p>
                    <p className="text-muted-foreground">
                      IP: {s.ip_address} · {formatRelativeTime(s.last_active_at)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-5">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
              <ScrollText className="h-4 w-4 text-muted-foreground" />
              Audit Log
            </h3>
            {logs.length === 0 ? (
              <p className="text-xs text-muted-foreground">No audit entries yet.</p>
            ) : (
              <div className="space-y-3">
                {logs.map((log) => (
                  <div key={log.id} className="border-l-2 border-border pl-3 text-xs">
                    <p className="font-medium text-foreground">{log.summary}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {log.actor} · {formatISTDateTime(log.timestamp)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      <EditPartnerModal
        partner={partner}
        open={editOpen}
        onOpenChange={setEditOpen}
        onSubmit={async (id, input) => {
          const res = await updatePartnerAsync(id, input);
          if (res.ok) showFeedback('ok', 'Partner details updated.');
          return res;
        }}
      />

      <AddPartnerCitiesModal
        partner={partner}
        open={addCitiesOpen}
        onOpenChange={setAddCitiesOpen}
        onSubmit={async (id, cityIds) => {
          const res = await addCitiesAsync(id, cityIds);
          if (res.ok) showFeedback('ok', 'Cities mapped to partner.');
          return res;
        }}
      />

      <DeletePartnerBlockedModal
        open={Boolean(deleteBlocked)}
        onOpenChange={(open) => {
          if (!open) setDeleteBlocked(null);
        }}
        partnerName={partner.name}
        details={deleteBlocked}
      />
    </PageContainer>
  );
}
