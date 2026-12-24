'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Image as ImageIcon,
} from 'lucide-react';
import { DataTable, type DataTableColumn } from '@/components/data-table/data-table';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { decodeRouteId } from '@/lib/url-id';
import {
  partnerProjectsApi,
  type PartnerProjectDetailResponse,
  type PartnerProjectMediaItem,
  type PartnerProjectUnitItem,
} from '../api/partner-projects-api';

function formatInr(amount: number): string {
  if (!amount) return '—';
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function PartnerProjectDetailPage({
  encodedId,
}: {
  encodedId: string;
}): React.JSX.Element {
  const projectId = decodeRouteId(encodedId);
  const [detail, setDetail] = React.useState<PartnerProjectDetailResponse | null>(null);
  const [media, setMedia] = React.useState<PartnerProjectMediaItem[]>([]);
  const [units, setUnits] = React.useState<PartnerProjectUnitItem[]>([]);
  const [unitPage, setUnitPage] = React.useState(1);
  const [unitTotal, setUnitTotal] = React.useState(0);
  const [unitTotalPages, setUnitTotalPages] = React.useState(1);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [galleryOpen, setGalleryOpen] = React.useState(false);
  const [activeIdx, setActiveIdx] = React.useState(0);

  React.useEffect(() => {
    if (!projectId) {
      setError('Invalid project ID.');
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    void Promise.all([
      partnerProjectsApi.getDetail(projectId),
      partnerProjectsApi.getMedia(projectId),
    ])
      .then(([d, m]) => {
        if (!active) return;
        setDetail(d);
        setMedia(m.media);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Project not available.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [projectId]);

  React.useEffect(() => {
    if (!projectId) return;
    let active = true;
    void partnerProjectsApi
      .listUnits(projectId, { page: unitPage, limit: 20 })
      .then((res) => {
        if (!active) return;
        setUnits(res.data);
        setUnitTotal(res.pagination.total);
        setUnitTotalPages(res.pagination.total_pages);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [projectId, unitPage]);

  React.useEffect(() => {
    if (!galleryOpen || media.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setActiveIdx((i) => (i + 1) % media.length);
      if (e.key === 'ArrowLeft') setActiveIdx((i) => (i - 1 + media.length) % media.length);
      if (e.key === 'Escape') setGalleryOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [galleryOpen, media.length]);

  const unitColumns: DataTableColumn<PartnerProjectUnitItem>[] = [
    {
      key: 'unit_number',
      header: 'Unit',
      cell: (row) => <span className="font-mono font-semibold text-foreground">{row.unit_number}</span>,
    },
    {
      key: 'unit_type',
      header: 'Type',
      cell: (row) => <span className="text-xs text-foreground">{row.unit_type ?? '—'}</span>,
    },
    {
      key: 'area_sqft',
      header: 'Area (sqft)',
      className: 'text-right tabular-nums',
      cell: (row) => `${row.area_sqft.toLocaleString('en-IN')} sqft`,
    },
    {
      key: 'price',
      header: 'Price',
      className: 'text-right tabular-nums font-medium',
      cell: (row) => formatInr(row.price),
    },
    {
      key: 'verified',
      header: 'Last Verified',
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {row.last_verified_at ? new Date(row.last_verified_at).toLocaleDateString('en-IN') : '—'}
        </span>
      ),
    },
  ];

  if (loading) {
    return (
      <PageContainer className="space-y-4">
        <div className="h-8 w-40 animate-pulse rounded bg-muted/60" />
        <Card className="h-64 animate-pulse bg-muted/40" />
      </PageContainer>
    );
  }

  if (error || !detail) {
    return (
      <PageContainer className="space-y-4">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/partner/projects">
            <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Projects
          </Link>
        </Button>
        <Card className="p-8 text-center text-sm text-destructive">
          {error ?? 'Project not found.'}
        </Card>
      </PageContainer>
    );
  }

  const docs = media.filter((m) => ['floor_plan', 'brochure', 'price_list'].includes(m.media_type));
  const currentMedia = media[activeIdx];

  return (
    <PageContainer className="space-y-6">
      <Button variant="ghost" size="sm" asChild>
        <Link href="/partner/projects">
          <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Projects
        </Link>
      </Button>

      <PageHeader
        title={detail.name}
        description={`${detail.builder.name} · ${detail.city.name} (${detail.city.state_code}) · ${detail.project_code}`}
        actions={
          <Button size="sm" asChild>
            <Link href={`/partner/leads?project_id=${detail.id}&openSubmitModal=true`}>
              Submit Lead for this Project <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
            </Link>
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-3 p-5 text-sm">
          <h2 className="font-semibold text-foreground">Basic Info</h2>
          <div className="space-y-1.5 text-xs">
            <p><span className="text-muted-foreground">Builder:</span> <span className="font-medium text-foreground">{detail.builder.name} ({detail.builder.type})</span></p>
            <p><span className="text-muted-foreground">Type:</span> <span className="font-medium capitalize text-foreground">{detail.project_type}</span></p>
            <p><span className="text-muted-foreground">Location:</span> <span className="font-medium text-foreground">{detail.location ?? '—'}</span></p>
            <p><span className="text-muted-foreground">RERA:</span> <span className="font-mono font-medium text-foreground">{detail.rera_number ?? '—'}</span></p>
            {detail.description ? (
              <p className="pt-1 text-muted-foreground">{detail.description}</p>
            ) : null}
          </div>
        </Card>

        <Card className="space-y-3 p-5 text-sm">
          <h2 className="font-semibold text-foreground">Price &amp; Availability</h2>
          <div className="space-y-1.5 text-xs">
            <p><span className="text-muted-foreground">Price Range:</span> <span className="font-semibold text-foreground tabular-nums">{formatInr(detail.price_range.min)} – {formatInr(detail.price_range.max)}</span></p>
            <p><span className="text-muted-foreground">Average Price:</span> <span className="font-medium text-foreground tabular-nums">{formatInr(detail.price_range.avg)}</span></p>
            <p><span className="text-muted-foreground">Available Units:</span> <span className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">{detail.units_summary.available}</span> / {detail.units_summary.total}</p>
            <p><span className="text-muted-foreground">Last Verified:</span> <span className="font-medium text-foreground">{detail.last_verified_at ? new Date(detail.last_verified_at).toLocaleString('en-IN') : '—'}</span></p>
          </div>
        </Card>
      </div>

      {/* Media Gallery & Documents */}
      <Card className="space-y-4 p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-foreground">
            Media &amp; Documents ({media.length})
          </h2>
          {media.length > 0 ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setActiveIdx(0);
                setGalleryOpen(true);
              }}
            >
              <ImageIcon className="mr-1.5 h-3.5 w-3.5" /> View All Media ({media.length})
            </Button>
          ) : null}
        </div>

        {media.length === 0 ? (
          <p className="text-xs text-muted-foreground">No media uploaded yet.</p>
        ) : (
          <div className="space-y-3">
            {docs.length > 0 ? (
              <div className="divide-y divide-border rounded-lg border border-border">
                {docs.map((doc) => (
                  <div key={doc.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                    <span className="inline-flex items-center gap-2 font-medium text-foreground">
                      <FileText className="h-3.5 w-3.5 text-primary" />
                      {doc.file_name} ({doc.media_type.replace(/_/g, ' ')})
                    </span>
                    <Button size="sm" variant="ghost" asChild>
                      <a href={doc.signed_url} target="_blank" rel="noreferrer">
                        <Download className="mr-1 h-3.5 w-3.5" /> Download
                      </a>
                    </Button>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        )}
      </Card>

      {/* Available Units Table */}
      <Card className="space-y-4 p-5">
        <h2 className="text-base font-semibold text-foreground">
          Available Units ({unitTotal})
        </h2>
        <DataTable
          columns={unitColumns}
          data={units}
          rowKey={(r) => String(r.id)}
          pagination={{ page: unitPage, totalPages: unitTotalPages, total: unitTotal, onPageChange: setUnitPage }}
          emptyTitle="No available units at this time"
        />
      </Card>

      {/* Full-Screen Media Gallery Modal */}
      <Dialog open={galleryOpen} onOpenChange={setGalleryOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {detail.name} · Media ({activeIdx + 1} / {media.length})
            </DialogTitle>
          </DialogHeader>
          {currentMedia ? (
            <div className="space-y-4">
              <div className="relative flex min-h-[320px] items-center justify-center rounded-lg border border-border bg-muted/30 p-4">
                {currentMedia.media_type === 'image' ? (
                  <img
                    src={currentMedia.signed_url}
                    alt={currentMedia.file_name}
                    className="max-h-[420px] rounded object-contain"
                  />
                ) : currentMedia.media_type === 'video' ? (
                  <video src={currentMedia.signed_url} controls className="max-h-[420px] w-full rounded" />
                ) : (
                  <div className="text-center text-xs text-muted-foreground space-y-2">
                    <FileText className="mx-auto h-10 w-10 text-primary" />
                    <p>{currentMedia.file_name}</p>
                    <Button size="sm" variant="outline" asChild>
                      <a href={currentMedia.signed_url} target="_blank" rel="noreferrer">
                        Open Document
                      </a>
                    </Button>
                  </div>
                )}

                {media.length > 1 ? (
                  <>
                    <Button
                      size="icon"
                      variant="outline"
                      aria-label="Previous media"
                      className="absolute left-2 top-1/2 -translate-y-1/2"
                      onClick={() => setActiveIdx((i) => (i - 1 + media.length) % media.length)}
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="outline"
                      aria-label="Next media"
                      className="absolute right-2 top-1/2 -translate-y-1/2"
                      onClick={() => setActiveIdx((i) => (i + 1) % media.length)}
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </>
                ) : null}
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">{currentMedia.file_name}</span>
                <Button size="sm" variant="outline" asChild>
                  <a href={currentMedia.signed_url} target="_blank" rel="noreferrer">
                    <Download className="mr-1.5 h-3.5 w-3.5" /> Download
                  </a>
                </Button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
