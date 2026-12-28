'use client';

import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flag,
  IndianRupee,
  Loader2,
  RefreshCw,
  Search,
  Undo2,
} from 'lucide-react';
import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { feedbackModal } from '@/components/common/feedback-modal';
import { cn } from '@/lib/utils';

type LeadSaleStatus = 'pending' | 'partial' | 'received' | 'credited' | 'disputed';

interface BuilderLeadSaleItem {
  id: number;
  builder_id: number;
  builder_name: string;
  builder_code: string;
  project_id: number;
  project_name: string;
  project_code: string;
  lead_id: number;
  lead_code: string;
  lead_status: string;
  lead_notes: string | null;
  customer_name: string;
  customer_mobile: string;
  unit_price_snapshot: number;
  status: LeadSaleStatus;
  received_amount: number;
  tds_deducted: number;
  balance_amount: number;
  received_date: string | null;
  payment_mode: string | null;
  payment_reference: string | null;
  delivered_by_name: string | null;
  delivered_at: string | null;
  notes: string | null;
}

interface BuilderLeadSalesResponse {
  items: BuilderLeadSaleItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
  summary: {
    total_delivered: number;
    total_billed: number;
    total_received: number;
    outstanding: number;
    disputed_count: number;
  };
}

const STATUS_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'partial', label: 'Partial' },
  { value: 'received', label: 'Received' },
  { value: 'disputed', label: 'Disputed' },
  { value: 'credited', label: 'Credited' },
];

const PAYMENT_MODE_OPTIONS = [
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'neft', label: 'NEFT' },
  { value: 'rtgs', label: 'RTGS' },
  { value: 'imps', label: 'IMPS' },
  { value: 'upi', label: 'UPI' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'cash', label: 'Cash' },
];

const STATUS_BADGE: Record<LeadSaleStatus, string> = {
  pending: 'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400',
  partial: 'border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-400',
  received: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  disputed: 'border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-400',
  credited: 'border-slate-500/20 bg-slate-500/10 text-slate-600 dark:text-slate-400',
};

function formatCurrency(value: number): string {
  return `₹${Math.round(Number.isFinite(value) ? value : 0).toLocaleString('en-IN')}`;
}

function formatDate(value: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export interface BuilderLeadSalesPageProps {
  readOnly?: boolean;
  title?: string;
  description?: string;
}

export function BuilderLeadSalesPage({
  readOnly = false,
  title = readOnly ? 'My Lead Charges' : 'Builder Lead Sales',
  description = readOnly
    ? 'Qualified leads delivered directly to your projects on Lead Sale billing.'
    : 'Postpaid charges for qualified leads delivered directly to builders on Lead Sale projects.',
}: BuilderLeadSalesPageProps): React.JSX.Element {
  const queryClient = useQueryClient();
  const [searchInput, setSearchInput] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [status, setStatus] = React.useState('all');
  const [page, setPage] = React.useState(1);
  const limit = 20;

  // Modals
  const [receiveTarget, setReceiveTarget] = React.useState<BuilderLeadSaleItem | null>(null);
  const [receiveAmount, setReceiveAmount] = React.useState('');
  const [tdsDeducted, setTdsDeducted] = React.useState('0');
  const [receivedDate, setReceivedDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [paymentMode, setPaymentMode] = React.useState('bank_transfer');
  const [paymentReference, setPaymentReference] = React.useState('');
  const [paymentNotes, setPaymentNotes] = React.useState('');

  const [creditTarget, setCreditTarget] = React.useState<BuilderLeadSaleItem | null>(null);
  const [creditReason, setCreditReason] = React.useState('');

  const [disputeTarget, setDisputeTarget] = React.useState<BuilderLeadSaleItem | null>(null);
  const [disputeReason, setDisputeReason] = React.useState('');

  React.useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const queryKey = ['builder-lead-sales', { page, limit, search, status }] as const;
  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey,
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
      });
      if (search) params.set('search', search);
      if (status !== 'all') params.set('status', status);
      const res = await apiClient.get<ApiSuccessResponse<BuilderLeadSalesResponse>>(
        `/builder-lead-sales?${params.toString()}`,
      );
      return res.data;
    },
  });

  const receiveMutation = useMutation({
    mutationFn: async () => {
      if (!receiveTarget) throw new Error('No charge selected');
      return apiClient.post(`/builder-lead-sales/${receiveTarget.id}/receive`, {
        received_amount: Number(receiveAmount),
        tds_deducted: Number(tdsDeducted || 0),
        received_date: receivedDate,
        payment_mode: paymentMode,
        payment_reference: paymentReference.trim(),
        notes: paymentNotes.trim() || undefined,
      });
    },
    onSuccess: () => {
      setReceiveTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['builder-lead-sales'] });
      void feedbackModal.success({
        title: 'Payment Recorded',
        description: 'The lead sale payment receipt has been saved.',
      });
    },
    onError: (err) => {
      void feedbackModal.error({
        title: 'Failed to record payment',
        description: err instanceof Error ? err.message : 'Please verify the entered details.',
      });
    },
  });

  const creditMutation = useMutation({
    mutationFn: async () => {
      if (!creditTarget) throw new Error('No charge selected');
      return apiClient.post(`/builder-lead-sales/${creditTarget.id}/credit`, {
        reason: creditReason.trim(),
      });
    },
    onSuccess: () => {
      setCreditTarget(null);
      setCreditReason('');
      void queryClient.invalidateQueries({ queryKey: ['builder-lead-sales'] });
      void feedbackModal.success({
        title: 'Charge Credited',
        description: 'The lead charge has been credited and removed from outstanding balance.',
      });
    },
    onError: (err) => {
      void feedbackModal.error({
        title: 'Failed to credit charge',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    },
  });

  const disputeMutation = useMutation({
    mutationFn: async () => {
      if (!disputeTarget) throw new Error('No charge selected');
      return apiClient.post(`/builder-lead-sales/${disputeTarget.id}/dispute`, {
        reason: disputeReason.trim(),
      });
    },
    onSuccess: () => {
      setDisputeTarget(null);
      setDisputeReason('');
      void queryClient.invalidateQueries({ queryKey: ['builder-lead-sales'] });
      void feedbackModal.success({
        title: 'Lead Flagged for Review',
        description: 'Our Finance team has been notified to review and credit this lead if invalid.',
      });
    },
    onError: (err) => {
      void feedbackModal.error({
        title: 'Failed to flag lead',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    },
  });

  const summary = data?.summary ?? {
    total_delivered: 0,
    total_billed: 0,
    total_received: 0,
    outstanding: 0,
    disputed_count: 0,
  };
  const items = data?.items ?? [];
  const pagination = data?.pagination ?? { page: 1, limit, total: 0, total_pages: 1 };

  const openReceiveModal = (item: BuilderLeadSaleItem) => {
    setReceiveTarget(item);
    setReceiveAmount(String(item.balance_amount));
    setTdsDeducted('0');
    setReceivedDate(new Date().toISOString().slice(0, 10));
    setPaymentMode('bank_transfer');
    setPaymentReference('');
    setPaymentNotes('');
  };

  return (
    <PageContainer>
      <PageHeader
        title={title}
        description={description}
        actions={
          <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
            <RefreshCw className={cn('mr-1.5 h-3.5 w-3.5', isFetching && 'animate-spin')} />
            Refresh
          </Button>
        }
      />

      {/* KPI Strip */}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Leads Delivered</span>
              <CheckCircle2 className="h-4 w-4 text-primary" />
            </div>
            <div className="mt-1 text-2xl font-bold">{summary.total_delivered}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Total Billed</span>
              <IndianRupee className="h-4 w-4 text-blue-500" />
            </div>
            <div className="mt-1 text-2xl font-bold">{formatCurrency(summary.total_billed)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Total Received</span>
              <Banknote className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {formatCurrency(summary.total_received)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Outstanding</span>
              <AlertTriangle className="h-4 w-4 text-amber-500" />
            </div>
            <div className="mt-1 text-2xl font-bold text-amber-600 dark:text-amber-400">
              {formatCurrency(summary.outstanding)}
            </div>
            {summary.disputed_count > 0 ? (
              <p className="mt-0.5 text-[11px] text-rose-600 dark:text-rose-400">
                {summary.disputed_count} disputed
              </p>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card className="mb-4">
        <CardContent className="flex flex-wrap items-center gap-3 p-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search lead code, customer, project..."
              className="h-9 pl-8 text-xs"
            />
          </div>
          <div className="w-[180px]">
            <StaticDropdown
              value={status}
              onChange={(val) => {
                const next = typeof val === 'string' ? val : val?.[0];
                setStatus(next || 'all');
                setPage(1);
              }}
              options={STATUS_OPTIONS}
              placeholder="All Statuses"
            />
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-muted/40 text-[11px] uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Lead</th>
                  <th className="px-4 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 font-medium">Project</th>
                  {!readOnly ? <th className="px-4 py-3 font-medium">Builder</th> : null}
                  <th className="px-4 py-3 font-medium">Delivered</th>
                  <th className="px-4 py-3 text-right font-medium">Charge</th>
                  <th className="px-4 py-3 text-right font-medium">Received</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {isLoading ? (
                  <tr>
                    <td colSpan={readOnly ? 8 : 9} className="px-4 py-10 text-center text-muted-foreground">
                      <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={readOnly ? 8 : 9} className="px-4 py-10 text-center text-muted-foreground">
                      No lead sale charges found.
                    </td>
                  </tr>
                ) : (
                  items.map((item) => (
                    <tr key={item.id} className="hover:bg-muted/30">
                      <td className="px-4 py-3 font-medium">{item.lead_code}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground">{item.customer_name}</div>
                        <div className="text-[11px] text-muted-foreground">{item.customer_mobile}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground">{item.project_name}</div>
                        <div className="text-[11px] text-muted-foreground">{item.project_code}</div>
                      </td>
                      {!readOnly ? (
                        <td className="px-4 py-3">
                          <div className="font-medium text-foreground">{item.builder_name}</div>
                          <div className="text-[11px] text-muted-foreground">{item.builder_code}</div>
                        </td>
                      ) : null}
                      <td className="px-4 py-3 text-muted-foreground">
                        <div>{formatDate(item.delivered_at)}</div>
                        {item.delivered_by_name ? (
                          <div className="text-[11px]">by {item.delivered_by_name}</div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold">
                        {formatCurrency(item.unit_price_snapshot)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="font-medium text-emerald-600 dark:text-emerald-400">
                          {formatCurrency(item.received_amount + item.tds_deducted)}
                        </div>
                        {item.payment_reference ? (
                          <div className="text-[10px] text-muted-foreground">{item.payment_reference}</div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            'inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize',
                            STATUS_BADGE[item.status] ?? STATUS_BADGE.pending,
                          )}
                        >
                          {item.status}
                        </span>
                        {item.notes ? (
                          <div className="mt-1 max-w-[200px] truncate text-[10px] text-muted-foreground" title={item.notes}>
                            {item.notes}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {readOnly ? (
                            item.status === 'pending' ? (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 gap-1 px-2 text-[11px] text-rose-600 hover:text-rose-700"
                                onClick={() => {
                                  setDisputeTarget(item);
                                  setDisputeReason('');
                                }}
                              >
                                <Flag className="h-3 w-3" />
                                Flag Invalid Lead
                              </Button>
                            ) : (
                              <span className="text-[11px] text-muted-foreground">—</span>
                            )
                          ) : (
                            <>
                              {item.status === 'pending' || item.status === 'partial' || item.status === 'disputed' ? (
                                <Button
                                  size="sm"
                                  className="h-7 px-2 text-[11px]"
                                  onClick={() => openReceiveModal(item)}
                                >
                                  Record Payment
                                </Button>
                              ) : null}
                              {item.status !== 'credited' && item.status !== 'received' ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 gap-1 px-2 text-[11px]"
                                  onClick={() => {
                                    setCreditTarget(item);
                                    setCreditReason('');
                                  }}
                                >
                                  <Undo2 className="h-3 w-3" />
                                  Credit
                                </Button>
                              ) : null}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {pagination.total_pages > 1 ? (
            <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
              <span>
                Page {pagination.page} of {pagination.total_pages} ({pagination.total} records)
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 px-2"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 px-2"
                  disabled={page >= pagination.total_pages}
                  onClick={() => setPage((p) => Math.min(pagination.total_pages, p + 1))}
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Record Payment Modal */}
      <Dialog open={Boolean(receiveTarget)} onOpenChange={(o) => !o && setReceiveTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Record Lead Sale Payment</DialogTitle>
            <DialogDescription>
              {receiveTarget
                ? `${receiveTarget.lead_code} · ${receiveTarget.project_name} · Balance ${formatCurrency(receiveTarget.balance_amount)}`
                : ''}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Received Amount (₹)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={receiveAmount}
                  onChange={(e) => setReceiveAmount(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">TDS Deducted (₹)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={tdsDeducted}
                  onChange={(e) => setTdsDeducted(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Payment Date</Label>
                <Input
                  type="date"
                  value={receivedDate}
                  onChange={(e) => setReceivedDate(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Mode</Label>
                <StaticDropdown
                  value={paymentMode}
                  onChange={(val) => {
                    const next = typeof val === 'string' ? val : val?.[0];
                    setPaymentMode(next || 'bank_transfer');
                  }}
                  options={PAYMENT_MODE_OPTIONS}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">UTR / Reference Number *</Label>
              <Input
                value={paymentReference}
                onChange={(e) => setPaymentReference(e.target.value)}
                placeholder="e.g. UTR1234567890"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Notes (optional)</Label>
              <Input
                value={paymentNotes}
                onChange={(e) => setPaymentNotes(e.target.value)}
                placeholder="Optional note"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReceiveTarget(null)}>
              Cancel
            </Button>
            <Button
              disabled={
                receiveMutation.isPending ||
                !paymentReference.trim() ||
                !(Number(receiveAmount) > 0)
              }
              onClick={() => receiveMutation.mutate()}
            >
              {receiveMutation.isPending ? 'Saving...' : 'Save Receipt'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Credit Modal */}
      <Dialog open={Boolean(creditTarget)} onOpenChange={(o) => !o && setCreditTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Credit Lead Charge</DialogTitle>
            <DialogDescription>
              {creditTarget
                ? `Waive ${formatCurrency(creditTarget.unit_price_snapshot)} charge for lead ${creditTarget.lead_code}.`
                : ''}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label className="text-xs">Reason *</Label>
            <textarea
              rows={3}
              value={creditReason}
              onChange={(e) => setCreditReason(e.target.value)}
              placeholder="e.g. Verified invalid/unreachable number"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreditTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={creditMutation.isPending || creditReason.trim().length < 5}
              onClick={() => creditMutation.mutate()}
            >
              {creditMutation.isPending ? 'Crediting...' : 'Confirm Credit'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Builder Dispute Modal */}
      <Dialog open={Boolean(disputeTarget)} onOpenChange={(o) => !o && setDisputeTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Flag Invalid Lead</DialogTitle>
            <DialogDescription>
              {disputeTarget
                ? `Report an issue with lead ${disputeTarget.lead_code} (${formatCurrency(disputeTarget.unit_price_snapshot)}). Finance will review and credit if valid.`
                : ''}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label className="text-xs">Reason *</Label>
            <textarea
              rows={3}
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value)}
              placeholder="e.g. Phone number switched off / customer says wrong enquiry / duplicate lead"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDisputeTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={disputeMutation.isPending || disputeReason.trim().length < 5}
              onClick={() => disputeMutation.mutate()}
            >
              {disputeMutation.isPending ? 'Submitting...' : 'Submit Dispute'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
