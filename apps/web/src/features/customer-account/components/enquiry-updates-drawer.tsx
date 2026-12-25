'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Calendar, CheckCircle2, ExternalLink, FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { ErrorState, LoadingState } from '@/components/common/states';
import { fetchCustomerEnquiryDetail } from '../api/customer-account.api';
import { formatPortalDate, formatPortalDateTime, formatPortalTime } from '../utils/portal-helpers';
import { CustomerStatusBadge } from './status-badge';

interface EnquiryUpdatesDrawerProps {
  enquiryId: number | null;
  onClose: () => void;
}

export function EnquiryUpdatesDrawer({ enquiryId, onClose }: EnquiryUpdatesDrawerProps) {
  const open = enquiryId !== null;

  const detailQuery = useQuery({
    queryKey: ['customer-account', 'enquiries', enquiryId],
    queryFn: () => fetchCustomerEnquiryDetail(enquiryId!),
    enabled: open,
  });

  const detail = detailQuery.data;

  return (
    <Drawer
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DrawerContent
        side="right"
        className="flex h-full w-full max-w-md flex-col overflow-hidden border-l border-border bg-card p-0"
      >
        <div className="border-b border-border px-6 py-5 pr-12">
          <DrawerHeader>
            <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
              Follow-Up Timeline
            </p>
            <DrawerTitle className="truncate text-xl font-bold text-foreground">
              {detail ? detail.project.name : 'Enquiry Updates'}
            </DrawerTitle>
          </DrawerHeader>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {detailQuery.isLoading ? (
            <LoadingState label="Loading updates..." />
          ) : detailQuery.isError || !detail ? (
            <ErrorState onRetry={() => void detailQuery.refetch()} />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-portal-surface-low p-3.5">
                <div>
                  <p className="font-mono text-xs font-bold text-foreground">{detail.lead_code}</p>
                  <p className="text-xs text-muted-foreground">
                    {detail.project.location ? `${detail.project.location} · ` : ''}
                    {detail.project.city.name}
                  </p>
                </div>
                <CustomerStatusBadge label={detail.status_display} tone={detail.status_tone} />
              </div>

              {detail.booking ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-emerald-verified/30 bg-emerald-tint px-4 py-3 text-xs text-emerald-tint-foreground">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-verified" />
                  <div>
                    <p className="font-bold">Booking {detail.booking.status_display}</p>
                    <p className="mt-0.5 font-mono tabular-nums">
                      {detail.booking.booking_code} · {formatPortalDate(detail.booking.booking_date)}
                    </p>
                  </div>
                </div>
              ) : null}

              {detail.notes ? (
                <div className="space-y-1.5 rounded-xl border border-border bg-portal-surface-low p-3.5">
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    <FileText className="h-3.5 w-3.5" />
                    Your Notes
                  </p>
                  <p className="text-sm text-foreground">{detail.notes}</p>
                </div>
              ) : null}

              <div className="space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Activity History
                </p>
                {detail.timeline.length === 0 ? (
                  <p className="rounded-xl border border-border bg-portal-surface-low p-4 text-xs text-muted-foreground">
                    No status updates recorded yet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {detail.timeline.map((entry, idx) => (
                      <div
                        key={`${entry.date}-${idx}`}
                        className="rounded-xl border border-border bg-portal-surface-low p-3.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-bold text-foreground">{entry.status}</span>
                          <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
                            {formatPortalDateTime(entry.date)}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">Updated by {entry.actor}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {detail.site_visits.length > 0 ? (
                <div className="space-y-2.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Linked Site Visits ({detail.site_visits.length})
                  </p>
                  <div className="space-y-2">
                    {detail.site_visits.map((sv) => (
                      <Link
                        key={sv.id}
                        href={`/account/site-visits/${sv.id}`}
                        onClick={onClose}
                        className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background p-3 text-xs transition-colors hover:border-gold"
                      >
                        <div className="space-y-0.5">
                          <p className="inline-flex items-center gap-1.5 font-mono font-bold text-foreground">
                            <Calendar className="h-3.5 w-3.5 text-gold-bronze" />
                            {sv.site_visit_code}
                          </p>
                          <p className="tabular-nums text-muted-foreground">
                            {formatPortalDate(sv.scheduled_date)}
                            {sv.scheduled_time ? ` · ${formatPortalTime(sv.scheduled_time)}` : ''}
                          </p>
                        </div>
                        <CustomerStatusBadge label={sv.status_display} tone={sv.status_tone} />
                      </Link>
                    ))}
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>

        {detail ? (
          <div className="flex flex-col gap-2 border-t border-border bg-card px-6 py-4">
            <Button asChild className="w-full">
              <Link href={`/account/enquiries/${detail.id}`} onClick={onClose}>
                Open Full Enquiry Details
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full">
              <Link href={detail.project.view_link} onClick={onClose}>
                <ExternalLink className="h-4 w-4" />
                View Project Page
              </Link>
            </Button>
          </div>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}
