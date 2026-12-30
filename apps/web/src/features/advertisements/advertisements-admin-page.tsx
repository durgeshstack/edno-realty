'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Film,
  Images,
  Megaphone,
  Pencil,
  Plus,
  Trash2,
  XCircle,
} from 'lucide-react';
import { feedbackModal } from '@/components/common/feedback-modal';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { fetchDiscoveryCities } from '@/features/discovery/api/discovery.api';
import { apiClient, resolveMediaUrl } from '@/lib/api-client';
import { cn, formatProjectName } from '@/lib/utils';
import type { ApiSuccessResponse } from '@real-estate/shared';
import { AdvertisementFormModal } from './advertisement-form-modal';
import {
  approveAdminAdvertisement,
  createAdminAdvertisement,
  deleteAdminAdvertisement,
  fetchAdminAdvertisements,
  rejectAdminAdvertisement,
  toggleAdminAdvertisementActive,
  updateAdminAdvertisement,
  type AdvertisementItem,
  type AdvertisementPayload,
  type AdvertisementStatus,
} from './advertisements.api';

function StatusBadge({ status, isLiveNow }: { status: AdvertisementStatus; isLiveNow: boolean }) {
  if (isLiveNow) {
    return (
      <span className="inline-flex items-center rounded-full bg-emerald-badge px-2.5 py-0.5 text-[11px] font-semibold text-emerald-badge-foreground">
        Live Now
      </span>
    );
  }
  const map: Record<AdvertisementStatus, { cls: string; label: string }> = {
    approved: { cls: 'bg-indigo-badge text-indigo-badge-foreground', label: 'Approved (Paused/Scheduled)' },
    pending_approval: { cls: 'bg-amber-badge text-amber-badge-foreground', label: 'Pending Approval' },
    rejected: { cls: 'bg-destructive/15 text-destructive', label: 'Rejected' },
    draft: { cls: 'bg-slate-badge text-slate-badge-foreground', label: 'Draft' },
  };
  return (
    <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold', map[status].cls)}>
      {map[status].label}
    </span>
  );
}

export function AdvertisementsAdminPage() {
  const qc = useQueryClient();
  const [tab, setTab] = React.useState<'all' | 'pending_approval'>('all');
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<AdvertisementItem | null>(null);
  const [rejectTarget, setRejectTarget] = React.useState<AdvertisementItem | null>(null);
  const [rejectReason, setRejectReason] = React.useState('');
  const [busyId, setBusyId] = React.useState<number | null>(null);

  const adsQuery = useQuery({
    queryKey: ['super-admin', 'advertisements'],
    queryFn: () => fetchAdminAdvertisements(),
  });

  const citiesQuery = useQuery({
    queryKey: ['public', 'discovery-cities'],
    queryFn: fetchDiscoveryCities,
    staleTime: 5 * 60 * 1000,
  });

  const buildersQuery = useQuery({
    queryKey: ['super-admin', 'builders-dropdown'],
    queryFn: async () => {
      const res = await apiClient.get<ApiSuccessResponse<{ items?: Array<{ id: number; name: string }> } | Array<{ id: number; name: string }>>>(
        '/builders?limit=200',
      );
      if (Array.isArray(res.data)) return res.data;
      return Array.isArray(res.data?.items) ? res.data.items : [];
    },
    staleTime: 5 * 60 * 1000,
  });

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['super-admin', 'advertisements'] });
    void qc.invalidateQueries({ queryKey: ['public', 'advertisements-active'] });
  };

  const allAds = adsQuery.data ?? [];
  const pendingCount = allAds.filter((a) => a.status === 'pending_approval').length;
  const visibleAds =
    tab === 'pending_approval'
      ? allAds.filter((a) => a.status === 'pending_approval')
      : allAds;

  const handleSave = async (payload: AdvertisementPayload) => {
    if (editing) {
      await updateAdminAdvertisement(editing.id, payload);
      feedbackModal.success({ title: 'Advertisement updated', description: `"${payload.title}" has been saved.` });
    } else {
      await createAdminAdvertisement(payload);
      feedbackModal.success({ title: 'Advertisement published', description: `"${payload.title}" is approved and ready to rotate in the hero.` });
    }
    invalidate();
  };

  const handleApprove = async (ad: AdvertisementItem) => {
    setBusyId(ad.id);
    try {
      await approveAdminAdvertisement(ad.id);
      invalidate();
      feedbackModal.success({ title: 'Approved', description: `"${ad.title}" is now approved.` });
    } catch (err) {
      feedbackModal.error({ title: 'Approval failed', description: err instanceof Error ? err.message : 'Unable to approve.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectTarget || rejectReason.trim().length < 5) {
      feedbackModal.error({ title: 'Reason required', description: 'Please enter at least 5 characters.' });
      return;
    }
    setBusyId(rejectTarget.id);
    try {
      await rejectAdminAdvertisement(rejectTarget.id, rejectReason.trim());
      setRejectTarget(null);
      setRejectReason('');
      invalidate();
      feedbackModal.success({ title: 'Rejected', description: 'Builder has been shown your rejection reason.' });
    } catch (err) {
      feedbackModal.error({ title: 'Rejection failed', description: err instanceof Error ? err.message : 'Unable to reject.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleActive = async (ad: AdvertisementItem, next: boolean) => {
    setBusyId(ad.id);
    try {
      await toggleAdminAdvertisementActive(ad.id, next);
      invalidate();
    } catch (err) {
      feedbackModal.error({ title: 'Update failed', description: err instanceof Error ? err.message : 'Unable to update.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (ad: AdvertisementItem) => {
    setBusyId(ad.id);
    try {
      await deleteAdminAdvertisement(ad.id);
      invalidate();
      feedbackModal.success({ title: 'Deleted', description: `"${ad.title}" was deleted.` });
    } catch (err) {
      feedbackModal.error({ title: 'Delete failed', description: err instanceof Error ? err.message : 'Unable to delete.' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <PageContainer>
      <PageHeader
        title="Advertisement Management"
        description="Manage hero Carousel & Video ads. Approve builder submissions or publish ads directly on behalf of any builder."
        actions={
          <Button
            type="button"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            New Advertisement
          </Button>
        }
      />

      {/* Tabs */}
      <div className="mb-5 flex items-center gap-2 border-b border-border pb-3">
        <button
          type="button"
          onClick={() => setTab('all')}
          className={cn(
            'rounded-full px-4 py-1.5 text-xs font-semibold transition-colors',
            tab === 'all'
              ? 'bg-primary text-primary-foreground'
              : 'bg-muted text-muted-foreground hover:text-foreground',
          )}
        >
          All Ads ({allAds.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('pending_approval')}
          className={cn(
            'rounded-full px-4 py-1.5 text-xs font-semibold transition-colors',
            tab === 'pending_approval'
              ? 'bg-primary text-primary-foreground'
              : 'bg-muted text-muted-foreground hover:text-foreground',
          )}
        >
          Approval Queue ({pendingCount})
        </button>
      </div>

      {adsQuery.isLoading ? (
        <LoadingState label="Loading advertisements..." />
      ) : adsQuery.isError ? (
        <ErrorState
          title="Unable to load advertisements"
          description="Please check your connection and try again."
          onRetry={() => void adsQuery.refetch()}
        />
      ) : visibleAds.length === 0 ? (
        <EmptyState
          icon={<Megaphone className="h-6 w-6 text-muted-foreground" />}
          title={tab === 'pending_approval' ? 'No ads awaiting approval' : 'No advertisements yet'}
          description="Create a Carousel or Video hero advertisement to showcase featured projects on the landing page."
          action={
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setEditing(null);
                setModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Create Advertisement
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {visibleAds.map((ad) => {
            const thumb =
              ad.ad_type === 'video'
                ? ad.video_poster_url
                : ad.slides[0]?.image_url;
            return (
              <Card key={ad.id} className="overflow-hidden border border-border">
                <div className="flex flex-col sm:flex-row">
                  <div className="relative h-40 w-full shrink-0 bg-muted sm:h-auto sm:w-44">
                    {thumb ? (
                      <img
                        src={resolveMediaUrl(thumb)}
                        alt={ad.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                        {ad.ad_type === 'video' ? (
                          <Film className="h-8 w-8" />
                        ) : (
                          <Images className="h-8 w-8" />
                        )}
                      </div>
                    )}
                    <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded bg-slate-950/75 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                      {ad.ad_type === 'video' ? <Film className="h-3 w-3" /> : <Images className="h-3 w-3" />}
                      {ad.ad_type === 'video' ? 'Video' : `${ad.slides.length} Slides`}
                    </span>
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col justify-between gap-3 p-4">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <StatusBadge status={ad.status} isLiveNow={ad.is_live_now} />
                        <span className="text-[11px] font-medium text-muted-foreground">
                          Priority: {ad.priority}
                        </span>
                      </div>
                      <h3 className="truncate text-base font-bold text-foreground">
                        {formatProjectName(ad.title)}
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        {ad.builder_name ? ad.builder_name.toUpperCase() : 'EDNO PLATFORM AD'}
                        {' · '}
                        {ad.city_name || 'Pan-India'}
                      </p>
                      {ad.rejection_reason ? (
                        <p className="rounded bg-destructive/10 px-2 py-1 text-[11px] text-destructive">
                          Rejected: {ad.rejection_reason}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={ad.is_active}
                          disabled={busyId === ad.id}
                          onCheckedChange={(next) => void handleToggleActive(ad, next)}
                        />
                        <span className="text-xs font-medium text-muted-foreground">
                          {ad.is_active ? 'Active' : 'Paused'}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {ad.status === 'pending_approval' ? (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              disabled={busyId === ad.id}
                              onClick={() => void handleApprove(ad)}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Approve
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busyId === ad.id}
                              onClick={() => {
                                setRejectTarget(ad);
                                setRejectReason('');
                              }}
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Reject
                            </Button>
                          </>
                        ) : null}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => {
                            setEditing(ad);
                            setModalOpen(true);
                          }}
                          aria-label={`Edit ${ad.title}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          disabled={busyId === ad.id}
                          onClick={() => void handleDelete(ad)}
                          aria-label={`Delete ${ad.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <AdvertisementFormModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        role="super_admin"
        editing={editing}
        cities={citiesQuery.data ?? []}
        builders={buildersQuery.data ?? []}
        onSave={handleSave}
      />

      <Dialog open={Boolean(rejectTarget)} onOpenChange={(o) => !o && setRejectTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reject Advertisement</DialogTitle>
            <DialogDescription>
              Tell the builder why &ldquo;{rejectTarget?.title}&rdquo; was rejected so they can fix
              and resubmit it.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="e.g. Please upload higher-resolution 1920×900 banner images."
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={busyId !== null}
              onClick={() => void handleConfirmReject()}
            >
              Confirm Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
