'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Film, Images, Megaphone, Pencil, Plus, Send, Trash2 } from 'lucide-react';
import { feedbackModal } from '@/components/common/feedback-modal';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { fetchDiscoveryCities } from '@/features/discovery/api/discovery.api';
import { resolveMediaUrl } from '@/lib/api-client';
import { cn, formatProjectName } from '@/lib/utils';
import { AdvertisementFormModal } from './advertisement-form-modal';
import {
  createBuilderAdvertisement,
  deleteBuilderAdvertisement,
  fetchBuilderAdvertisements,
  submitBuilderAdvertisement,
  toggleBuilderAdvertisementActive,
  updateBuilderAdvertisement,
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
    approved: { cls: 'bg-indigo-badge text-indigo-badge-foreground', label: 'Approved' },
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

export function AdvertisementsBuilderPage() {
  const qc = useQueryClient();
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<AdvertisementItem | null>(null);
  const [busyId, setBusyId] = React.useState<number | null>(null);

  const adsQuery = useQuery({
    queryKey: ['builder', 'advertisements'],
    queryFn: fetchBuilderAdvertisements,
  });

  const citiesQuery = useQuery({
    queryKey: ['public', 'discovery-cities'],
    queryFn: fetchDiscoveryCities,
    staleTime: 5 * 60 * 1000,
  });

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['builder', 'advertisements'] });
    void qc.invalidateQueries({ queryKey: ['public', 'advertisements-active'] });
  };

  const handleSave = async (payload: AdvertisementPayload) => {
    if (editing) {
      await updateBuilderAdvertisement(editing.id, payload);
      feedbackModal.success({
        title: payload.submit_now ? 'Submitted for approval' : 'Advertisement updated',
        description: payload.submit_now
          ? 'Your ad has been sent to Super Admin for review.'
          : 'Your changes are saved.',
      });
    } else {
      await createBuilderAdvertisement(payload);
      feedbackModal.success({
        title: payload.submit_now ? 'Submitted for approval' : 'Draft saved',
        description: payload.submit_now
          ? 'Your ad will go live on the hero once Super Admin approves it.'
          : 'You can submit it for approval anytime.',
      });
    }
    invalidate();
  };

  const handleSubmit = async (ad: AdvertisementItem) => {
    setBusyId(ad.id);
    try {
      await submitBuilderAdvertisement(ad.id);
      invalidate();
      feedbackModal.success({
        title: 'Submitted for approval',
        description: `"${ad.title}" has been sent to Super Admin.`,
      });
    } catch (err) {
      feedbackModal.error({
        title: 'Submit failed',
        description: err instanceof Error ? err.message : 'Unable to submit ad.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleActive = async (ad: AdvertisementItem, next: boolean) => {
    setBusyId(ad.id);
    try {
      await toggleBuilderAdvertisementActive(ad.id, next);
      invalidate();
    } catch (err) {
      feedbackModal.error({
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Unable to update status.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (ad: AdvertisementItem) => {
    setBusyId(ad.id);
    try {
      await deleteBuilderAdvertisement(ad.id);
      invalidate();
      feedbackModal.success({ title: 'Deleted', description: `"${ad.title}" was deleted.` });
    } catch (err) {
      feedbackModal.error({
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Unable to delete ad.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const ads = adsQuery.data ?? [];

  return (
    <PageContainer>
      <PageHeader
        title="Advertisement Management"
        description="Submit Carousel or Video hero ads for your projects. Once approved by Super Admin, they rotate on the landing page hero."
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

      {adsQuery.isLoading ? (
        <LoadingState label="Loading your advertisements..." />
      ) : adsQuery.isError ? (
        <ErrorState
          title="Unable to load advertisements"
          description="Please check your connection and try again."
          onRetry={() => void adsQuery.refetch()}
        />
      ) : ads.length === 0 ? (
        <EmptyState
          icon={<Megaphone className="h-6 w-6 text-muted-foreground" />}
          title="No advertisements yet"
          description="Create your first Carousel or Video hero banner to promote your flagship projects."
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
          {ads.map((ad) => {
            const thumb =
              ad.ad_type === 'video' ? ad.video_poster_url : ad.slides[0]?.image_url;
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
                      <StatusBadge status={ad.status} isLiveNow={ad.is_live_now} />
                      <h3 className="truncate text-base font-bold text-foreground">
                        {formatProjectName(ad.title)}
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        Target: {ad.city_name || 'Pan-India'}
                      </p>
                      {ad.rejection_reason ? (
                        <p className="rounded bg-destructive/10 px-2 py-1 text-[11px] text-destructive">
                          Reason: {ad.rejection_reason}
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
                        {ad.status === 'draft' || ad.status === 'rejected' ? (
                          <Button
                            type="button"
                            size="sm"
                            disabled={busyId === ad.id}
                            onClick={() => void handleSubmit(ad)}
                          >
                            <Send className="h-3.5 w-3.5" />
                            Submit
                          </Button>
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
        role="builder"
        editing={editing}
        cities={citiesQuery.data ?? []}
        onSave={handleSave}
      />
    </PageContainer>
  );
}
