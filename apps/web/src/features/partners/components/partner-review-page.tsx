'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  FileText,
  Landmark,
  MailCheck,
  MapPin,
  XCircle,
} from 'lucide-react';
import { LoadingState } from '@/components/common/states';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { encodeRouteId } from '@/lib/url-id';
import { cn } from '@/lib/utils';
import { useCitiesStore } from '@/features/cities/stores/cities-store';
import { formatISTDateTime } from '../data/mock-partners-data';
import { usePartnersStore } from '../stores/partners-store';
import { mergePartnerCities, RejectPartnerModal } from './partner-modals';
import { PartnerCategoryBadge } from './partners-list-page';

interface PartnerReviewPageProps {
  requestId: number | null;
}

export function PartnerReviewPage({ requestId }: PartnerReviewPageProps): React.JSX.Element {
  const router = useRouter();
  const pendingRequests = usePartnersStore((s) => s.pendingRequests);
  const isLoading = usePartnersStore((s) => s.isLoading);
  const loadPartners = usePartnersStore((s) => s.loadPartners);
  const approvePendingRequestAsync = usePartnersStore((s) => s.approvePendingRequestAsync);
  const rejectPendingRequestAsync = usePartnersStore((s) => s.rejectPendingRequestAsync);
  const storeCities = useCitiesStore((s) => s.cities);
  const loadCities = useCitiesStore((s) => s.loadCities);

  React.useEffect(() => {
    void loadCities(true);
    void loadPartners(true);
  }, [loadCities, loadPartners]);

  const availableCities = React.useMemo(() => mergePartnerCities(storeCities), [storeCities]);

  const req = React.useMemo(
    () => (requestId !== null ? pendingRequests.find((r) => r.id === requestId) ?? null : null),
    [pendingRequests, requestId],
  );

  const [selectedCityIds, setSelectedCityIds] = React.useState<number[]>([]);
  const [notes, setNotes] = React.useState('');
  const [rejectOpen, setRejectOpen] = React.useState(false);
  const [docPreview, setDocPreview] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (req) {
      setSelectedCityIds(req.city_preferences);
      setNotes(req.internal_notes);
    }
  }, [req]);

  if (!req && isLoading) {
    return (
      <PageContainer>
        <LoadingState label="Loading registration request..." />
      </PageContainer>
    );
  }

  if (!req) {
    return (
      <PageContainer className="space-y-4">
        <Card className="p-8 text-center">
          <h2 className="text-lg font-semibold text-foreground">Registration Request Not Found</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            This pending partner link may be invalid or already processed.
          </p>
          <Button className="mt-4" variant="outline" asChild>
            <Link href="/super-admin/partners/pending">Back to Pending Queue</Link>
          </Button>
        </Card>
      </PageContainer>
    );
  }

  function toggleCity(cityId: number): void {
    setSelectedCityIds((prev) =>
      prev.includes(cityId) ? prev.filter((id) => id !== cityId) : [...prev, cityId],
    );
  }

  function handleApprove(): void {
    if (!req) return;
    if (selectedCityIds.length === 0) {
      setFeedback('Select at least 1 city before approving.');
      return;
    }
    void approvePendingRequestAsync(req.id, selectedCityIds, notes).then((res) => {
      if (res.ok && res.createdId) {
        router.push(`/super-admin/partners/${encodeRouteId(res.createdId)}`);
      } else {
        setFeedback(res.error ?? 'Approval failed.');
      }
    });
  }

  function handleReject(reason: string): void {
    if (!req) return;
    void rejectPendingRequestAsync(req.id, reason).then((res) => {
      if (res.ok) router.push('/super-admin/partners/pending');
      else setFeedback(res.error ?? 'Rejection failed.');
    });
  }

  return (
    <PageContainer className="space-y-6">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/super-admin/partners/pending">
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back to Pending Queue
          </Link>
        </Button>
        <span className="font-mono text-xs text-muted-foreground">{req.reference_code}</span>
      </div>

      <PageHeader
        title={`Review: ${req.business_name || req.name}`}
        description={`Submitted on ${formatISTDateTime(req.submitted_at)}. Verify documents and finalize city mapping before approval.`}
        actions={
          req.status === 'pending' ? (
            <div className="flex items-center gap-2">
              <Button variant="destructive" size="sm" onClick={() => setRejectOpen(true)}>
                <XCircle className="mr-1.5 h-4 w-4" />
                Reject
              </Button>
              <Button size="sm" onClick={handleApprove}>
                <CheckCircle2 className="mr-1.5 h-4 w-4" />
                Approve & Send Setup Link
              </Button>
            </div>
          ) : (
            <span className="rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium capitalize text-foreground">
              Status: {req.status}
            </span>
          )
        }
      />

      {feedback ? (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
          {feedback}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Building2 className="h-4 w-4 text-muted-foreground" />
                Basic & Business Information
              </h3>
              <div className="flex items-center gap-2">
                <PartnerCategoryBadge category={req.category} />
                {req.email_verified ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                    <MailCheck className="h-3 w-3" /> Email Verified
                  </span>
                ) : null}
              </div>
            </div>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">Full Name</dt>
                <dd className="font-medium text-foreground">{req.name}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Email</dt>
                <dd className="font-medium text-foreground">{req.email}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Mobile</dt>
                <dd className="font-medium text-foreground">{req.mobile}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">PAN</dt>
                <dd className="font-mono font-medium text-foreground">{req.pan}</dd>
              </div>
              {req.category === 'professional' ? (
                <>
                  <div>
                    <dt className="text-xs text-muted-foreground">Business Name</dt>
                    <dd className="font-medium text-foreground">{req.business_name || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">GSTIN</dt>
                    <dd className="font-mono font-medium text-foreground">{req.gstin || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">RERA Agent Number</dt>
                    <dd className="font-mono font-medium text-foreground">
                      {req.rera_agent_number || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Business Address</dt>
                    <dd className="font-medium text-foreground">{req.business_address || '—'}</dd>
                  </div>
                </>
              ) : null}
            </dl>
          </Card>

          <Card className="p-5">
            <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground">
              <FileText className="h-4 w-4 text-muted-foreground" />
              KYC Documents
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {req.kyc_docs.map((doc) => (
                <div
                  key={doc.key}
                  className="flex items-center justify-between rounded-lg border border-border bg-muted/20 p-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-foreground">{doc.label}</p>
                    <p className="truncate text-[11px] text-muted-foreground">{doc.file_name}</p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setDocPreview(doc.file_name)}
                  >
                    Preview
                  </Button>
                </div>
              ))}
            </div>
            {docPreview ? (
              <div className="mt-3 flex items-center justify-between rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-foreground">
                <span>Previewing uploaded document: <strong>{docPreview}</strong> (demo viewer)</span>
                <button
                  type="button"
                  onClick={() => setDocPreview(null)}
                  className="font-medium text-primary hover:underline"
                >
                  Close
                </button>
              </div>
            ) : null}
          </Card>

          <Card className="p-5">
            <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground">
              <Landmark className="h-4 w-4 text-muted-foreground" />
              Bank Details (For Payouts)
            </h3>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">Account Holder</dt>
                <dd className="font-medium text-foreground">{req.bank.account_name}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Account Number</dt>
                <dd className="font-mono font-medium text-foreground">{req.bank.account_number}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">IFSC Code</dt>
                <dd className="font-mono font-medium text-foreground">{req.bank.ifsc}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Bank Name</dt>
                <dd className="font-medium text-foreground">{req.bank.bank_name}</dd>
              </div>
            </dl>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="p-5">
            <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold text-foreground">
              <MapPin className="h-4 w-4 text-muted-foreground" />
              City Mapping (Editable)
            </h3>
            <p className="mb-3 text-xs text-muted-foreground">
              Adjust the cities this partner is authorized to operate in before approval.
            </p>
            <div className="space-y-2">
              {availableCities.map((city) => {
                const checked = selectedCityIds.includes(city.id);
                const requested = req.city_preferences.includes(city.id);
                return (
                  <label
                    key={city.id}
                    className={cn(
                      'flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-xs transition-colors',
                      checked
                        ? 'border-primary/40 bg-primary/5 text-foreground'
                        : 'border-border bg-background text-muted-foreground hover:bg-muted',
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={req.status !== 'pending'}
                        onChange={() => toggleCity(city.id)}
                        className="h-3.5 w-3.5 accent-primary"
                      />
                      <span className="font-medium">{city.name}</span>
                      <span className="text-[11px] text-muted-foreground">({city.state_code})</span>
                    </span>
                    {requested ? (
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                        Requested
                      </span>
                    ) : null}
                  </label>
                );
              })}
            </div>
          </Card>

          <Card className="p-5">
            <Label htmlFor="review-internal-notes" className="text-sm font-semibold">
              Internal Notes
            </Label>
            <p className="mb-2 text-xs text-muted-foreground">
              Visible only to Super Admins (not shared with the partner).
            </p>
            <textarea
              id="review-internal-notes"
              rows={4}
              disabled={req.status !== 'pending'}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., KYC verified via RERA portal. Approved for Jaipur & Delhi."
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </Card>
        </div>
      </div>

      <RejectPartnerModal
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        partnerName={req.name}
        onConfirm={handleReject}
      />
    </PageContainer>
  );
}
