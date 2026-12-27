import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { db, withTransaction } from '../../core/database/index.js';
import { ConflictError, NotFoundError } from '../../core/errors/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { logAudit } from '../audit/audit.service.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';

const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

const createInvoiceSchema = z.object({
  type: z.enum(['sales', 'builder_commission', 'partner_payout', 'other']).default('builder_commission'),
  party_type: z.enum(['builder', 'partner', 'customer', 'other']).default('builder'),
  party_id: z.coerce.number().int().positive().nullable().optional(),
  amount: z.coerce.number().positive(),
  gst_amount: z.coerce.number().min(0).default(0),
  tds_amount: z.coerce.number().min(0).default(0),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const createExpenseSchema = z.object({
  expense_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  category: z.string().trim().min(2).max(80),
  amount: z.coerce.number().positive(),
  gst_amount: z.coerce.number().min(0).default(0),
  vendor: z.string().trim().min(2).max(160),
  description: z.string().trim().max(500).optional(),
});

const createBankTxnSchema = z.object({
  bank_account: z.string().trim().min(2).max(80).default('HDFC Bank - 1001'),
  txn_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  txn_type: z.enum(['credit', 'debit']),
  amount: z.coerce.number().positive(),
  reference: z.string().trim().max(120).optional(),
  statement_ref: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(500).optional(),
});

function num(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function getActorId(req: FastifyRequest): number | null {
  return req.authUser?.sub ? Number(req.authUser.sub) : null;
}

export async function financeErpRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('super_admin', 'accountant')];

  // ── Invoices ──
  app.get('/invoices', { preHandler }, async (_req: FastifyRequest, reply: FastifyReply) => {
    const rows = await db('invoices').orderBy('id', 'desc').limit(200);
    const data = rows.map((r) => ({
      id: num(r.id),
      invoice_number: String(r.invoice_number),
      type: String(r.type ?? 'other'),
      party_type: String(r.party_type ?? 'other'),
      party_id: r.party_id ? num(r.party_id) : null,
      amount: round2(num(r.amount)),
      gst_amount: round2(num(r.gst_amount)),
      tds_amount: round2(num(r.tds_amount)),
      total_amount: round2(num(r.total_amount)),
      status: String(r.status),
      due_date: r.due_date ? String(r.due_date).slice(0, 10) : null,
      paid_at: r.paid_at ? String(r.paid_at) : null,
      created_at: r.created_at ? String(r.created_at) : null,
    }));
    const kpis = {
      total: data.length,
      draft: data.filter((i) => i.status === 'draft').length,
      sent: data.filter((i) => i.status === 'sent').length,
      paid_amount: round2(data.filter((i) => i.status === 'paid').reduce((s, i) => s + i.total_amount, 0)),
      outstanding_amount: round2(data.filter((i) => ['draft', 'sent', 'partially_paid', 'overdue'].includes(i.status)).reduce((s, i) => s + i.total_amount, 0)),
    };
    return sendSuccess(reply, { data, kpis }, 'Invoices retrieved');
  });

  app.post('/invoices', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(createInvoiceSchema, req.body ?? {});
    const actorId = getActorId(req);
    const year = new Date().getUTCFullYear();
    const totalAmount = round2(input.amount + input.gst_amount - input.tds_amount);

    const created = await withTransaction(async (trx) => {
      const cntRow = await trx('invoices').count<{ count: string }[]>('id as count').first();
      const seq = num(cntRow?.count) + 1;
      const invoiceNumber = `INV-${year}-${String(seq).padStart(4, '0')}`;
      const [row] = await trx('invoices')
        .insert({
          invoice_number: invoiceNumber,
          type: input.type,
          party_type: input.party_type,
          party_id: input.party_id ?? 0,
          amount: round2(input.amount),
          gst_amount: round2(input.gst_amount),
          tds_amount: round2(input.tds_amount),
          total_amount: totalAmount,
          status: 'draft',
          due_date: input.due_date ?? null,
          created_by: actorId,
        })
        .returning('*');
      await logAudit({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'invoice',
        entity_id: num(row?.id),
        entity_label: invoiceNumber,
        action: 'create',
        old_value: null,
        new_value: { invoice_number: invoiceNumber, total_amount: totalAmount },
        ip_address: req.ip ?? null,
        user_agent: req.headers['user-agent'] ?? null,
      }, trx);
      return row;
    });
    return sendSuccess(reply, created, 'Invoice created', 201);
  });

  app.post('/invoices/:id/mark-sent', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, req.params);
    const inv = await db('invoices').where({ id }).first();
    if (!inv) throw new NotFoundError('Invoice not found');
    if (String(inv.status) !== 'draft') throw new ConflictError('Only draft invoices can be marked sent.');
    await db('invoices').where({ id }).update({ status: 'sent', updated_at: db.fn.now() });
    return sendSuccess(reply, { id, status: 'sent' }, 'Invoice marked as sent');
  });

  app.post('/invoices/:id/mark-paid', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, req.params);
    const inv = await db('invoices').where({ id }).first();
    if (!inv) throw new NotFoundError('Invoice not found');
    if (String(inv.status) === 'cancelled' || String(inv.status) === 'paid') {
      throw new ConflictError(`Cannot mark ${String(inv.status)} invoice as paid.`);
    }
    await db('invoices').where({ id }).update({ status: 'paid', paid_at: db.fn.now(), updated_at: db.fn.now() });
    return sendSuccess(reply, { id, status: 'paid' }, 'Invoice marked as paid');
  });

  app.post('/invoices/:id/cancel', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, req.params);
    const inv = await db('invoices').where({ id }).first();
    if (!inv) throw new NotFoundError('Invoice not found');
    if (!['draft', 'sent'].includes(String(inv.status))) {
      throw new ConflictError('Only draft or sent invoices can be cancelled.');
    }
    await db('invoices').where({ id }).update({ status: 'cancelled', updated_at: db.fn.now() });
    return sendSuccess(reply, { id, status: 'cancelled' }, 'Invoice cancelled');
  });

  // ── Expenses ──
  app.get('/expenses', { preHandler }, async (_req: FastifyRequest, reply: FastifyReply) => {
    const rows = await db('expenses').orderBy('id', 'desc').limit(200);
    const data = rows.map((r) => ({
      id: num(r.id),
      expense_code: String(r.expense_code),
      expense_date: r.expense_date ? String(r.expense_date).slice(0, 10) : '',
      category: String(r.category ?? ''),
      vendor: String(r.vendor ?? ''),
      amount: round2(num(r.amount)),
      gst_amount: round2(num(r.gst_amount)),
      description: String(r.description ?? ''),
      approved_by: r.approved_by ? num(r.approved_by) : null,
      status: r.approved_by ? 'approved' : 'pending',
    }));
    const kpis = {
      total: data.length,
      pending: data.filter((e) => e.status === 'pending').length,
      approved_amount: round2(data.filter((e) => e.status === 'approved').reduce((s, e) => s + e.amount + e.gst_amount, 0)),
      pending_amount: round2(data.filter((e) => e.status === 'pending').reduce((s, e) => s + e.amount + e.gst_amount, 0)),
    };
    return sendSuccess(reply, { data, kpis }, 'Expenses retrieved');
  });

  app.post('/expenses', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(createExpenseSchema, req.body ?? {});
    const actorId = getActorId(req);
    const year = new Date().getUTCFullYear();
    const created = await withTransaction(async (trx) => {
      const cntRow = await trx('expenses').count<{ count: string }[]>('id as count').first();
      const expenseCode = `EXP-${year}-${String(num(cntRow?.count) + 1).padStart(4, '0')}`;
      const [row] = await trx('expenses')
        .insert({
          expense_code: expenseCode,
          expense_date: input.expense_date ?? new Date().toISOString().slice(0, 10),
          category: input.category,
          amount: round2(input.amount),
          gst_amount: round2(input.gst_amount),
          vendor: input.vendor,
          description: input.description ?? null,
          created_by: actorId,
        })
        .returning('*');
      await logAudit({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'expense',
        entity_id: num(row?.id),
        entity_label: expenseCode,
        action: 'create',
        old_value: null,
        new_value: { expense_code: expenseCode, amount: input.amount, category: input.category },
        ip_address: req.ip ?? null,
        user_agent: req.headers['user-agent'] ?? null,
      }, trx);
      return row;
    });
    return sendSuccess(reply, created, 'Expense created', 201);
  });

  app.post('/expenses/:id/approve', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, req.params);
    const actorId = getActorId(req);
    const exp = await db('expenses').where({ id }).first();
    if (!exp) throw new NotFoundError('Expense not found');
    if (exp.approved_by) throw new ConflictError('Expense is already approved.');
    await db('expenses').where({ id }).update({ approved_by: actorId, updated_at: db.fn.now() });
    return sendSuccess(reply, { id, status: 'approved' }, 'Expense approved');
  });

  // ── GST / TDS Summary ──
  app.get('/gst-tds', { preHandler }, async (_req: FastifyRequest, reply: FastifyReply) => {
    const [invAgg, expAgg, bcAgg, ppAgg] = await Promise.all([
      db('invoices').whereNot('status', 'cancelled').select(
        db.raw('COALESCE(SUM(gst_amount), 0) as gst_output'),
        db.raw('COALESCE(SUM(tds_amount), 0) as tds_invoice'),
      ).first(),
      db('expenses').select(db.raw('COALESCE(SUM(gst_amount), 0) as gst_input')).first(),
      db('builder_commissions').select(db.raw('COALESCE(SUM(tds_deducted), 0) as tds_receivable')).first(),
      db('partner_payouts').whereIn('status', ['approved', 'paid']).select(db.raw('COALESCE(SUM(tds_deduction), 0) as tds_payable')).first(),
    ]);
    const gstOutput = round2(num(invAgg?.gst_output));
    const gstInput = round2(num(expAgg?.gst_input));
    return sendSuccess(reply, {
      gst_output: gstOutput,
      gst_input: gstInput,
      net_gst_payable: round2(gstOutput - gstInput),
      tds_receivable_builder: round2(num(bcAgg?.tds_receivable)),
      tds_payable_partner: round2(num(ppAgg?.tds_payable)),
      tds_on_invoices: round2(num(invAgg?.tds_invoice)),
    }, 'GST / TDS summary retrieved');
  });

  // ── Bank Transactions ──
  app.get('/bank-transactions', { preHandler }, async (_req: FastifyRequest, reply: FastifyReply) => {
    const rows = await db('bank_transactions').orderBy('id', 'desc').limit(200);
    const data = rows.map((r) => ({
      id: num(r.id),
      bank_account: String(r.bank_account ?? ''),
      txn_date: r.txn_date ? String(r.txn_date).slice(0, 10) : '',
      txn_type: String(r.txn_type ?? 'credit'),
      amount: round2(num(r.amount)),
      reference: String(r.reference ?? ''),
      statement_ref: String(r.statement_ref ?? ''),
      reconciled: Boolean(r.reconciled),
      notes: String(r.notes ?? ''),
    }));
    const kpis = {
      total: data.length,
      reconciled: data.filter((b) => b.reconciled).length,
      unreconciled: data.filter((b) => !b.reconciled).length,
      net_balance: round2(data.reduce((s, b) => s + (b.txn_type === 'credit' ? b.amount : -b.amount), 0)),
    };
    return sendSuccess(reply, { data, kpis }, 'Bank transactions retrieved');
  });

  app.post('/bank-transactions', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(createBankTxnSchema, req.body ?? {});
    const [row] = await db('bank_transactions')
      .insert({
        bank_account: input.bank_account,
        txn_date: input.txn_date ?? new Date().toISOString().slice(0, 10),
        txn_type: input.txn_type,
        amount: round2(input.amount),
        reference: input.reference ?? null,
        statement_ref: input.statement_ref ?? null,
        notes: input.notes ?? null,
        reconciled: false,
      })
      .returning('*');
    return sendSuccess(reply, row, 'Bank transaction added', 201);
  });

  app.post('/bank-transactions/:id/reconcile', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, req.params);
    const actorId = getActorId(req);
    const row = await db('bank_transactions').where({ id }).first();
    if (!row) throw new NotFoundError('Bank transaction not found');
    await db('bank_transactions').where({ id }).update({
      reconciled: true,
      reconciled_by: actorId,
      reconciled_at: db.fn.now(),
      updated_at: db.fn.now(),
    });
    return sendSuccess(reply, { id, reconciled: true }, 'Transaction reconciled');
  });
}
