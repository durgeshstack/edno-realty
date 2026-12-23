'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, Eye, History, ShieldCheck } from 'lucide-react';
import { computeAuditDiff, maskSensitiveData } from '@real-estate/shared';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { encodeRouteId } from '@/lib/url-id';
import { useAuthStore } from '@/stores/auth-store';
import { formatAuditIST } from '../lib/audit-export';
import type { AuditLogItem } from '../types';

function resolveEntityHref(item: AuditLogItem, isCityAdmin: boolean): string | null {
  const encoded = encodeRouteId(item.entity_id);
  if (isCityAdmin) {
    switch (item.entity_type) {
      case 'lead':
        return `/city-admin/leads/${encoded}`;
      case 'customer':
        return `/city-admin/customers/${encoded}`;
      case 'booking':
        return `/city-admin/bookings/${encoded}`;
      case 'partner':
        return `/city-admin/partners/${encoded}`;
      case 'builder':
        return `/city-admin/builders/${encoded}`;
      case 'project':
        return `/city-admin/projects/${encoded}`;
      case 'user':
        return `/city-admin/employees/${encoded}`;
      default:
        return null;
    }
  }
  switch (item.entity_type) {
    case 'booking':
      return `/super-admin/bookings`;
    case 'partner':
      return `/super-admin/partners/${encoded}`;
    case 'builder':
      return `/super-admin/builders/${encoded}`;
    case 'project':
      return `/super-admin/projects/${encoded}`;
    case 'role':
      return `/super-admin/roles/${encoded}`;
    case 'partner_payout':
      return `/super-admin/finance/payouts`;
    case 'builder_commission':
      return `/super-admin/finance/builder-commissions`;
    case 'commission_clawback':
      return `/super-admin/finance/clawbacks`;
    case 'transaction':
      return `/super-admin/finance/transactions`;
    default:
      return null;
  }
}

function renderValue(v: unknown): string {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'string') return v;
  return JSON.stringify(v);
}

export function AuditDetailModal({
  item,
  onClose,
}: {
  item: AuditLogItem | null;
  onClose: () => void;
}): React.JSX.Element {
  const isCityAdmin = useAuthStore((s) => s.user?.role === 'city_admin');
  const maskedOld = item?.old_value
    ? (maskSensitiveData(item.old_value) as Record<string, unknown>)
    : null;
  const maskedNew = item?.new_value
    ? (maskSensitiveData(item.new_value) as Record<string, unknown>)
    : null;
  const diffRows = item ? computeAuditDiff(maskedOld, maskedNew) : [];
  const entityHref = item ? resolveEntityHref(item, isCityAdmin) : null;

  return (
    <Dialog open={Boolean(item)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            Audit Log #{item?.id}
          </DialogTitle>
          <DialogDescription>
            Immutable event snapshot with sensitive fields masked.
          </DialogDescription>
        </DialogHeader>

        {item ? (
          <div className="space-y-4 text-xs">
            <div className="grid gap-2 rounded-lg border border-border bg-muted/30 p-3 sm:grid-cols-2">
              <p>
                <span className="text-muted-foreground">Date/Time:</span>{' '}
                <span className="font-medium text-foreground">{formatAuditIST(item.created_at)}</span>
              </p>
              <p>
                <span className="text-muted-foreground">Actor:</span>{' '}
                <span className="font-medium text-foreground">
                  {item.user_name} ({item.user_role})
                </span>
              </p>
              <p>
                <span className="text-muted-foreground">Entity:</span>{' '}
                <span className="font-medium capitalize text-foreground">
                  {item.entity_type.replace(/_/g, ' ')} · {item.entity_label}
                </span>
              </p>
              <p>
                <span className="text-muted-foreground">Action:</span>{' '}
                <span className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[11px]">
                  {item.action}
                </span>
              </p>
              <p>
                <span className="text-muted-foreground">IP Address:</span>{' '}
                <span className="font-mono text-foreground">{item.ip_address}</span>
              </p>
              <p>
                <span className="text-muted-foreground">User Agent:</span>{' '}
                <span className="text-foreground">{item.user_agent}</span>
              </p>
              {item.impersonator_name ? (
                <p className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400 sm:col-span-2">
                  <Eye className="h-3.5 w-3.5" />
                  Impersonated by <span className="font-semibold">{item.impersonator_name}</span>
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <p className="font-semibold text-foreground">Changes (Old vs New)</p>
              {diffRows.length === 0 ? (
                <p className="rounded-lg border border-border p-3 text-muted-foreground">
                  No field-level changes recorded for this event.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-border">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border bg-muted/40 text-left text-muted-foreground">
                        <th className="px-3 py-2">Field</th>
                        <th className="px-3 py-2">Old Value</th>
                        <th className="px-3 py-2">New Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {diffRows.map((d) => (
                        <tr key={d.field}>
                          <td className="px-3 py-2 font-mono font-medium text-foreground">
                            {d.field}
                          </td>
                          <td className="px-3 py-2 font-mono text-muted-foreground">
                            {renderValue(d.old)}
                          </td>
                          <td className="px-3 py-2 font-mono text-foreground">
                            {renderValue(d.new)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {entityHref ? (
                <Button size="sm" variant="outline" asChild>
                  <Link href={entityHref}>
                    View Entity <ArrowRight className="ml-1 h-3.5 w-3.5" />
                  </Link>
                </Button>
              ) : null}
              {item.user_id ? (
                <Button size="sm" variant="outline" asChild>
                  <Link href={`/admin/audit-logs/user/${item.user_type}/${encodeRouteId(item.user_id)}`}>
                    User Trail
                  </Link>
                </Button>
              ) : null}
              <Button size="sm" variant="outline" asChild>
                <Link
                  href={`/admin/audit-logs/entity/${item.entity_type}/${encodeRouteId(item.entity_id)}`}
                >
                  <History className="mr-1 h-3.5 w-3.5" /> Entity Trail
                </Link>
              </Button>
            </div>
          </div>
        ) : null}

        <DialogFooter>
          <Button onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
