'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Plus, Send, XCircle } from 'lucide-react';
import type { ApiSuccessResponse } from '@real-estate/shared';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { feedbackModal } from '@/components/common/feedback-modal';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiClient, ApiClientError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { formatINR } from '../data/mock-finance-data';

interface InvoiceRow {
  id: number;
  invoice_number: string;
  type: string;
  party_type: string;
  amount: number;
  gst_amount: number;
  tds_amount: number;
  total_amount: number;
  status: string;
  due_date: string | null;
}

interface ExpenseRow {
  id: number;
  expense_code: string;
  expense_date: string;
  category: string;
  vendor: string;
  amount: number;
  gst_amount: number;
  status: string;
}

interface BankTxnRow {
  id: number;
  bank_account: string;
  txn_date: string;
  txn_type: string;
  amount: number;
  reference: string;
  reconciled: boolean;
}

function errToast(err: unknown, fallback: string) {
  feedbackModal.error({
    title: 'Action Failed',
    description: err instanceof ApiClientError ? err.message : fallback,
  });
}

export function InvoicesErpPage() {
  const qc = useQueryClient();
  const [open, setOpen] = React.useState(false);
  const [amount, setAmount] = React.useState('');
  const [gstAmount, setGstAmount] = React.useState('');
  const [tdsAmount, setTdsAmount] = React.useState('0');
  const [dueDate, setDueDate] = React.useState('');

  const q = useQuery({
    queryKey: ['erp', 'invoices'],
    queryFn: async () =>
      (await apiClient.get<ApiSuccessResponse<{ data: InvoiceRow[]; kpis: Record<string, number> }>>('/finance/erp/invoices')).data,
  });

  const rows = q.data?.data ?? [];
  const kpis = q.data?.kpis;

  async function action(id: number, act: string, msg: string) {
    try {
      await apiClient.post(`/finance/erp/invoices/${id}/${act}`);
      await qc.invalidateQueries({ queryKey: ['erp', 'invoices'] });
      feedbackModal.success({ title: msg, description: 'Invoice updated.' });
    } catch (e) {
      errToast(e, 'Unable to update invoice.');
    }
  }

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Invoices"
        description="Create, send, settle, and track company-wide invoices with GST and TDS."
        actions={<Button size="sm" onClick={() => setOpen(true)}><Plus className="mr-1.5 h-4 w-4" /> New Invoice</Button>}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { l: 'Total Invoices', v: String(kpis?.total ?? 0) },
          { l: 'Draft', v: String(kpis?.draft ?? 0) },
          { l: 'Paid Amount', v: formatINR(kpis?.paid_amount ?? 0) },
          { l: 'Outstanding', v: formatINR(kpis?.outstanding_amount ?? 0) },
        ].map((k) => (
          <Card key={k.l}><CardContent className="p-4"><p className="text-[11px] font-bold uppercase text-muted-foreground">{k.l}</p><p className="mt-1 text-xl font-bold tabular-nums">{k.v}</p></CardContent></Card>
        ))}
      </div>
      <Card>
        <CardContent className="p-0">
          {q.isLoading ? <div className="p-6"><LoadingState label="Loading invoices..." /></div> : q.isError ? <div className="p-6"><ErrorState onRetry={() => void q.refetch()} /></div> : rows.length === 0 ? <div className="p-8"><EmptyState title="No invoices yet" /></div> : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-muted/40 text-[11px] font-bold uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Invoice #</th>
                    <th className="px-4 py-3">Type / Party</th>
                    <th className="px-4 py-3">Amount / GST / TDS</th>
                    <th className="px-4 py-3">Total</th>
                    <th className="px-4 py-3">Due</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3 font-mono font-semibold text-primary">{r.invoice_number}</td>
                      <td className="px-4 py-3 capitalize">{r.type.replace(/_/g, ' ')} · {r.party_type}</td>
                      <td className="px-4 py-3 tabular-nums">{formatINR(r.amount)} / +{formatINR(r.gst_amount)} / -{formatINR(r.tds_amount)}</td>
                      <td className="px-4 py-3 font-semibold tabular-nums">{formatINR(r.total_amount)}</td>
                      <td className="px-4 py-3">{r.due_date ?? '—'}</td>
                      <td className="px-4 py-3 capitalize">{r.status}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          {r.status === 'draft' ? <Button size="sm" variant="outline" className="h-7 px-2 text-[11px]" onClick={() => void action(r.id, 'mark-sent', 'Invoice Sent')}><Send className="mr-1 h-3 w-3" /> Send</Button> : null}
                          {r.status === 'sent' || r.status === 'draft' ? <Button size="sm" className="h-7 px-2 text-[11px]" onClick={() => void action(r.id, 'mark-paid', 'Invoice Paid')}><CheckCircle2 className="mr-1 h-3 w-3" /> Paid</Button> : null}
                          {r.status === 'draft' || r.status === 'sent' ? <Button size="sm" variant="ghost" className="h-7 px-2 text-[11px] text-destructive" onClick={() => void action(r.id, 'cancel', 'Invoice Cancelled')}><XCircle className="mr-1 h-3 w-3" /> Cancel</Button> : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Create Invoice</DialogTitle></DialogHeader>
          <form onSubmit={(e) => {
            e.preventDefault();
            void apiClient.post('/finance/erp/invoices', {
              amount: Number(amount),
              gst_amount: Number(gstAmount) || 0,
              tds_amount: Number(tdsAmount) || 0,
              due_date: dueDate || undefined,
            }).then(async () => {
              setOpen(false);
              setAmount('');
              setGstAmount('');
              setTdsAmount('0');
              setDueDate('');
              await qc.invalidateQueries({ queryKey: ['erp', 'invoices'] });
              feedbackModal.success({ title: 'Invoice Created', description: 'Draft invoice added.' });
            }).catch((err) => errToast(err, 'Unable to create invoice.'));
          }} className="space-y-3">
            <div><Label>Base Amount (₹) *</Label><Input type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} required /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>GST Amount (₹)</Label><Input type="number" min={0} value={gstAmount} onChange={(e) => setGstAmount(e.target.value)} /></div>
              <div><Label>TDS Amount (₹)</Label><Input type="number" min={0} value={tdsAmount} onChange={(e) => setTdsAmount(e.target.value)} /></div>
            </div>
            <div><Label>Due Date</Label><Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">Create</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}

export function ExpensesErpPage() {
  const qc = useQueryClient();
  const [open, setOpen] = React.useState(false);
  const [category, setCategory] = React.useState('');
  const [vendor, setVendor] = React.useState('');
  const [amount, setAmount] = React.useState('');
  const [gstAmount, setGstAmount] = React.useState('0');

  const q = useQuery({
    queryKey: ['erp', 'expenses'],
    queryFn: async () =>
      (await apiClient.get<ApiSuccessResponse<{ data: ExpenseRow[]; kpis: Record<string, number> }>>('/finance/erp/expenses')).data,
  });

  const rows = q.data?.data ?? [];
  const kpis = q.data?.kpis;

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Expenses"
        description="Log, approve, and track company operating expenses."
        actions={<Button size="sm" onClick={() => setOpen(true)}><Plus className="mr-1.5 h-4 w-4" /> New Expense</Button>}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { l: 'Total Entries', v: String(kpis?.total ?? 0) },
          { l: 'Pending Approval', v: String(kpis?.pending ?? 0) },
          { l: 'Approved Amount', v: formatINR(kpis?.approved_amount ?? 0) },
          { l: 'Pending Amount', v: formatINR(kpis?.pending_amount ?? 0) },
        ].map((k) => (
          <Card key={k.l}><CardContent className="p-4"><p className="text-[11px] font-bold uppercase text-muted-foreground">{k.l}</p><p className="mt-1 text-xl font-bold tabular-nums">{k.v}</p></CardContent></Card>
        ))}
      </div>
      <Card>
        <CardContent className="p-0">
          {q.isLoading ? <div className="p-6"><LoadingState label="Loading expenses..." /></div> : q.isError ? <div className="p-6"><ErrorState onRetry={() => void q.refetch()} /></div> : rows.length === 0 ? <div className="p-8"><EmptyState title="No expenses recorded" /></div> : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-muted/40 text-[11px] font-bold uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Vendor</th>
                    <th className="px-4 py-3">Amount / GST</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3 font-mono font-semibold text-primary">{r.expense_code}</td>
                      <td className="px-4 py-3">{r.expense_date}</td>
                      <td className="px-4 py-3">{r.category}</td>
                      <td className="px-4 py-3">{r.vendor}</td>
                      <td className="px-4 py-3 tabular-nums">{formatINR(r.amount)} / +{formatINR(r.gst_amount)}</td>
                      <td className="px-4 py-3 capitalize">{r.status}</td>
                      <td className="px-4 py-3 text-right">
                        {r.status === 'pending' ? (
                          <Button size="sm" className="h-7 px-2.5 text-[11px]" onClick={() => {
                            void apiClient.post(`/finance/erp/expenses/${r.id}/approve`).then(async () => {
                              await qc.invalidateQueries({ queryKey: ['erp', 'expenses'] });
                              feedbackModal.success({ title: 'Expense Approved', description: `${r.expense_code} approved.` });
                            }).catch((e) => errToast(e, 'Unable to approve expense.'));
                          }}>Approve</Button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Add Expense</DialogTitle></DialogHeader>
          <form onSubmit={(e) => {
            e.preventDefault();
            void apiClient.post('/finance/erp/expenses', {
              category,
              vendor,
              amount: Number(amount),
              gst_amount: Number(gstAmount) || 0,
            }).then(async () => {
              setOpen(false);
              setCategory('');
              setVendor('');
              setAmount('');
              setGstAmount('0');
              await qc.invalidateQueries({ queryKey: ['erp', 'expenses'] });
              feedbackModal.success({ title: 'Expense Added', description: 'Saved for approval.' });
            }).catch((err) => errToast(err, 'Unable to create expense.'));
          }} className="space-y-3">
            <div><Label>Category *</Label><Input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Salary, Rent, Marketing..." required /></div>
            <div><Label>Vendor *</Label><Input value={vendor} onChange={(e) => setVendor(e.target.value)} required /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Amount (₹) *</Label><Input type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} required /></div>
              <div><Label>GST (₹)</Label><Input type="number" min={0} value={gstAmount} onChange={(e) => setGstAmount(e.target.value)} /></div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}

export function GstTdsPage() {
  const q = useQuery({
    queryKey: ['erp', 'gst-tds'],
    queryFn: async () => (await apiClient.get<ApiSuccessResponse<Record<string, number>>>('/finance/erp/gst-tds')).data,
  });
  const d = q.data;
  return (
    <PageContainer className="space-y-6">
      <PageHeader title="GST / TDS Summary" description="Company-wide GST output/input and TDS receivable/payable snapshot." />
      {q.isLoading ? <LoadingState label="Loading GST / TDS summary..." /> : q.isError ? <ErrorState onRetry={() => void q.refetch()} /> : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { l: 'GST Output (Invoices)', v: d?.gst_output ?? 0 },
            { l: 'GST Input (Expenses)', v: d?.gst_input ?? 0 },
            { l: 'Net GST Payable', v: d?.net_gst_payable ?? 0 },
            { l: 'TDS Receivable (Builder)', v: d?.tds_receivable_builder ?? 0 },
            { l: 'TDS Payable (Partner)', v: d?.tds_payable_partner ?? 0 },
            { l: 'TDS on Invoices', v: d?.tds_on_invoices ?? 0 },
          ].map((k) => (
            <Card key={k.l}><CardContent className="p-5"><p className="text-xs font-bold uppercase text-muted-foreground">{k.l}</p><p className="mt-2 text-2xl font-bold tabular-nums">{formatINR(k.v)}</p></CardContent></Card>
          ))}
        </div>
      )}
    </PageContainer>
  );
}

export function BankTransactionsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = React.useState(false);
  const [txnType, setTxnType] = React.useState<'credit' | 'debit'>('credit');
  const [amount, setAmount] = React.useState('');
  const [reference, setReference] = React.useState('');

  const q = useQuery({
    queryKey: ['erp', 'bank-txns'],
    queryFn: async () =>
      (await apiClient.get<ApiSuccessResponse<{ data: BankTxnRow[]; kpis: Record<string, number> }>>('/finance/erp/bank-transactions')).data,
  });

  const rows = q.data?.data ?? [];
  const kpis = q.data?.kpis;

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Bank Transactions"
        description="Record and reconcile company bank statement transactions."
        actions={<Button size="sm" onClick={() => setOpen(true)}><Plus className="mr-1.5 h-4 w-4" /> Add Transaction</Button>}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { l: 'Total Entries', v: String(kpis?.total ?? 0) },
          { l: 'Reconciled', v: String(kpis?.reconciled ?? 0) },
          { l: 'Unreconciled', v: String(kpis?.unreconciled ?? 0) },
          { l: 'Net Balance', v: formatINR(kpis?.net_balance ?? 0) },
        ].map((k) => (
          <Card key={k.l}><CardContent className="p-4"><p className="text-[11px] font-bold uppercase text-muted-foreground">{k.l}</p><p className="mt-1 text-xl font-bold tabular-nums">{k.v}</p></CardContent></Card>
        ))}
      </div>
      <Card>
        <CardContent className="p-0">
          {q.isLoading ? <div className="p-6"><LoadingState label="Loading bank transactions..." /></div> : q.isError ? <div className="p-6"><ErrorState onRetry={() => void q.refetch()} /></div> : rows.length === 0 ? <div className="p-8"><EmptyState title="No bank transactions yet" /></div> : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-muted/40 text-[11px] font-bold uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Account</th>
                    <th className="px-4 py-3">Reference</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3">{r.txn_date}</td>
                      <td className="px-4 py-3">{r.bank_account}</td>
                      <td className="px-4 py-3 font-mono">{r.reference || '—'}</td>
                      <td className="px-4 py-3 capitalize">{r.txn_type}</td>
                      <td className={cn('px-4 py-3 font-semibold tabular-nums', r.txn_type === 'credit' ? 'text-emerald-600 dark:text-emerald-400' : 'text-destructive')}>
                        {r.txn_type === 'credit' ? '+' : '-'}{formatINR(r.amount)}
                      </td>
                      <td className="px-4 py-3">{r.reconciled ? 'Reconciled' : 'Pending'}</td>
                      <td className="px-4 py-3 text-right">
                        {!r.reconciled ? (
                          <Button size="sm" variant="outline" className="h-7 px-2.5 text-[11px]" onClick={() => {
                            void apiClient.post(`/finance/erp/bank-transactions/${r.id}/reconcile`).then(async () => {
                              await qc.invalidateQueries({ queryKey: ['erp', 'bank-txns'] });
                              feedbackModal.success({ title: 'Reconciled', description: 'Transaction marked reconciled.' });
                            }).catch((e) => errToast(e, 'Unable to reconcile.'));
                          }}>Reconcile</Button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Add Bank Transaction</DialogTitle></DialogHeader>
          <form onSubmit={(e) => {
            e.preventDefault();
            void apiClient.post('/finance/erp/bank-transactions', {
              txn_type: txnType,
              amount: Number(amount),
              reference: reference || undefined,
            }).then(async () => {
              setOpen(false);
              setAmount('');
              setReference('');
              await qc.invalidateQueries({ queryKey: ['erp', 'bank-txns'] });
              feedbackModal.success({ title: 'Transaction Added', description: 'Bank entry saved.' });
            }).catch((err) => errToast(err, 'Unable to add transaction.'));
          }} className="space-y-3">
            <div className="flex gap-2">
              <Button type="button" size="sm" variant={txnType === 'credit' ? 'default' : 'outline'} onClick={() => setTxnType('credit')}>Credit (+)</Button>
              <Button type="button" size="sm" variant={txnType === 'debit' ? 'default' : 'outline'} onClick={() => setTxnType('debit')}>Debit (-)</Button>
            </div>
            <div><Label>Amount (₹) *</Label><Input type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} required /></div>
            <div><Label>Reference</Label><Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="NEFT / UTR / Cheque #" /></div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
