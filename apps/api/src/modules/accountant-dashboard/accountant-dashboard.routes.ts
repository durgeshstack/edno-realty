import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { db } from '../../core/database/index.js';
import { ValidationError } from '../../core/errors/index.js';
import { cacheGet, cacheSet } from '../../core/redis/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { logAudit } from '../audit/audit.service.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import { buildSmXlsx } from '../sales-manager-dashboard/sales-manager-scope.js';

const dateStrSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');

const dashboardQuerySchema = z.object({
  from: dateStrSchema.optional(),
  to: dateStrSchema.optional(),
  bypass_cache: z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .optional()
    .transform((v) => v === true || v === 'true' || v === '1'),
});

const MAX_RANGE_DAYS = 730; // 2 years (BR-3)

function num(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function deltaPct(current: number, previous: number): number {
  if (previous === 0) return current === 0 ? 0 : 100;
  return round2(((current - previous) / Math.abs(previous)) * 100);
}

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function resolveDateRange(rawFrom?: string, rawTo?: string): {
  from: string;
  to: string;
  prevFrom: string;
  prevTo: string;
  fromTs: string;
  toTs: string;
  prevFromTs: string;
  prevToTs: string;
} {
  const now = new Date();
  const defaultFrom = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-01`;
  const defaultTo = toIsoDate(now);
  const from = rawFrom ?? defaultFrom;
  const to = rawTo ?? defaultTo;

  const fromMs = Date.parse(`${from}T00:00:00.000Z`);
  const toMs = Date.parse(`${to}T23:59:59.999Z`);
  if (Number.isNaN(fromMs) || Number.isNaN(toMs)) {
    throw new ValidationError('Invalid date range.');
  }
  if (fromMs > toMs) {
    throw new ValidationError('"from" date cannot be after "to" date.');
  }
  const dayCount = Math.ceil((toMs - fromMs) / (24 * 60 * 60 * 1000));
  if (dayCount > MAX_RANGE_DAYS) {
    throw new ValidationError('Date range cannot exceed 2 years (730 days).');
  }

  const prevToMs = fromMs - 1;
  const prevFromMs = prevToMs - (toMs - fromMs);
  const prevFrom = toIsoDate(new Date(prevFromMs));
  const prevTo = toIsoDate(new Date(prevToMs));

  return {
    from,
    to,
    prevFrom,
    prevTo,
    fromTs: `${from}T00:00:00.000Z`,
    toTs: `${to}T23:59:59.999Z`,
    prevFromTs: `${prevFrom}T00:00:00.000Z`,
    prevToTs: `${prevTo}T23:59:59.999Z`,
  };
}

async function withCache<T>(
  key: string,
  ttlSeconds: number,
  bypass: boolean,
  loader: () => Promise<T>,
): Promise<T> {
  if (!bypass) {
    const hit = await cacheGet<T>(key);
    if (hit) return hit;
  }
  const value = await loader();
  await cacheSet(key, value, ttlSeconds);
  return value;
}

async function getBankAccountsAndBalance() {
  const coaRows = await db('chart_of_accounts as c')
    .leftJoin('ledger_entries as le', 'le.account_id', 'c.id')
    .where('c.is_active', true)
    .where((qb) => {
      qb.where('c.account_code', 'like', '100%').orWhereRaw("LOWER(c.account_name) LIKE '%bank%'");
    })
    .groupBy('c.id', 'c.account_code', 'c.account_name', 'c.opening_balance')
    .orderBy('c.account_code', 'asc')
    .select(
      'c.account_code',
      'c.account_name',
      'c.opening_balance',
      db.raw('COALESCE(SUM(le.debit_amount - le.credit_amount), 0) as net_movement'),
    );

  const accounts = coaRows.map((r) => ({
    account_code: String(r.account_code),
    account_name: String(r.account_name),
    balance: round2(num(r.opening_balance) + num(r.net_movement)),
  }));

  if (accounts.length > 0) {
    const total = round2(accounts.reduce((acc, a) => acc + a.balance, 0));
    return { bank_balance: total, bank_accounts: accounts };
  }

  // Fallback to bank_transactions net sum if no COA bank accounts are seeded yet
  const bt = await db('bank_transactions')
    .select(
      db.raw(
        `COALESCE(SUM(CASE WHEN LOWER(txn_type) IN ('credit','deposit','in') THEN amount ELSE -amount END), 0) as net`,
      ),
    )
    .first();
  return {
    bank_balance: round2(num(bt?.net)),
    bank_accounts: [] as Array<{ account_code: string; account_name: string; balance: number }>,
  };
}

async function getLedgerIncomeExpense(fromTs: string, toTs: string) {
  const rows = await db('ledger_entries as le')
    .join('chart_of_accounts as c', 'c.id', 'le.account_id')
    .whereIn('c.account_type', ['income', 'expense'])
    .whereBetween('le.created_at', [fromTs, toTs])
    .select(
      db.raw(`COALESCE(SUM(CASE WHEN c.account_type = 'income' THEN le.credit_amount - le.debit_amount ELSE 0 END), 0) as income`),
      db.raw(`COALESCE(SUM(CASE WHEN c.account_type = 'expense' THEN le.debit_amount - le.credit_amount ELSE 0 END), 0) as expenses`),
    )
    .first();

  const income = round2(num(rows?.income));
  const expenses = round2(num(rows?.expenses));
  return { income, expenses, profit: round2(income - expenses) };
}

export async function buildSummaryData(rawFrom?: string, rawTo?: string, bypass = false) {
  const range = resolveDateRange(rawFrom, rawTo);
  const userPlaceholder = { id: 0, name: 'Accountant', employee_code: '', role: 'Accountant' };
  const payload = await withCache(
    `acc:dash:summary:${range.from}:${range.to}`,
    60,
    bypass,
    async () => {
      const [
        bcPendingRow,
        ppPendingRow,
        bankData,
        curIE,
        prevIE,
        bcPendingCount,
        ppPendingCount,
        expPendingCount,
        gstTdsDueCount,
        overdueInvCount,
        clawbackCount,
      ] = await Promise.all([
        db('builder_commissions')
          .whereIn('status', ['pending', 'partial'])
          .select(db.raw('COALESCE(SUM(expected_amount - received_amount), 0) as total'))
          .first(),
        db('partner_payouts')
          .where({ status: 'pending' })
          .select(db.raw('COALESCE(SUM(net_amount), 0) as total'))
          .first(),
        getBankAccountsAndBalance(),
        getLedgerIncomeExpense(range.fromTs, range.toTs),
        getLedgerIncomeExpense(range.prevFromTs, range.prevToTs),
        db('builder_commissions').whereIn('status', ['pending', 'partial']).count<{ count: string }[]>('id as count').first(),
        db('partner_payouts').where({ status: 'pending' }).count<{ count: string }[]>('id as count').first(),
        db('expenses').whereNull('approved_by').count<{ count: string }[]>('id as count').first(),
        db('invoices')
          .whereNotIn('status', ['paid', 'cancelled'])
          .where((qb) => qb.where('tds_amount', '>', 0).orWhere('gst_amount', '>', 0))
          .whereRaw("due_date IS NOT NULL AND due_date < NOW() + INTERVAL '7 days'")
          .count<{ count: string }[]>('id as count')
          .first(),
        db('invoices')
          .whereIn('status', ['sent', 'partially_paid'])
          .whereRaw('due_date IS NOT NULL AND due_date < NOW()')
          .count<{ count: string }[]>('id as count')
          .first(),
        db('commission_clawbacks').where({ status: 'pending' }).count<{ count: string }[]>('id as count').first(),
      ]);

      const bcTotal = round2(num(bcPendingRow?.total));
      const ppTotal = round2(num(ppPendingRow?.total));
      const cashTotal = bankData.bank_balance;

      return {
        user: userPlaceholder,
        company: { name: 'Edno Realty' },
        filters: {
          from: range.from,
          to: range.to,
          previous_period: { from: range.prevFrom, to: range.prevTo },
        },
        kpi: {
          builder_receivable: { total: bcTotal, previous_total: bcTotal, delta_percent: 0 },
          partner_payable: { total: ppTotal, previous_total: ppTotal, delta_percent: 0 },
          cash_balance: { total: cashTotal, previous_total: cashTotal, delta_percent: 0 },
          total_income: { total: curIE.income, previous_total: prevIE.income, delta_percent: deltaPct(curIE.income, prevIE.income) },
          total_expenses: { total: curIE.expenses, previous_total: prevIE.expenses, delta_percent: deltaPct(curIE.expenses, prevIE.expenses) },
          profit: { total: curIE.profit, previous_total: prevIE.profit, delta_percent: deltaPct(curIE.profit, prevIE.profit) },
        },
        pending_actions: {
          builder_commission_pending: num(bcPendingCount?.count),
          payouts_pending: num(ppPendingCount?.count),
          expenses_to_approve: num(expPendingCount?.count),
          gst_tds_due: num(gstTdsDueCount?.count),
          overdue_invoices: num(overdueInvCount?.count),
          clawbacks_pending: num(clawbackCount?.count),
        },
        generated_at: new Date().toISOString(),
        cache_ttl_seconds: 60,
        refreshed_manually: bypass,
      };
    },
  );
  return payload;
}

export async function accountantDashboardRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('accountant', 'super_admin')];

  app.get('/summary', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const q = parseOrThrow(dashboardQuerySchema, req.query ?? {});
    const data = await buildSummaryData(q.from, q.to, q.bypass_cache);
    const userRow = req.authUser?.sub
      ? await db('users').where({ id: Number(req.authUser.sub) }).select('id', 'first_name', 'last_name', 'employee_code', 'role_slug').first()
      : null;
    const response = {
      ...data,
      user: userRow
        ? {
            id: num(userRow.id),
            name: `${String(userRow.first_name ?? '')} ${String(userRow.last_name ?? '')}`.trim() || 'Accountant',
            employee_code: String(userRow.employee_code ?? ''),
            role: String(userRow.role_slug ?? 'accountant'),
          }
        : data.user,
    };
    return sendSuccess(reply, response, 'Accountant dashboard summary retrieved');
  });

  app.get('/cash-flow', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const q = parseOrThrow(dashboardQuerySchema, req.query ?? {});
    const data = await withCache('acc:dash:cash-flow', 60, q.bypass_cache, async () => {
      const [bank, bcRow, pcRow] = await Promise.all([
        getBankAccountsAndBalance(),
        db('builder_commissions')
          .whereIn('status', ['pending', 'partial'])
          .select(db.raw('COALESCE(SUM(expected_amount - received_amount), 0) as total'))
          .first(),
        db('partner_commissions')
          .where({ status: 'payable' })
          .select(db.raw('COALESCE(SUM(total_amount), 0) as total'))
          .first(),
      ]);
      const receivables = round2(num(bcRow?.total));
      const payables = round2(num(pcRow?.total));
      return {
        bank_balance: bank.bank_balance,
        receivables,
        payables,
        net_cash: round2(bank.bank_balance - payables + receivables),
        bank_accounts: bank.bank_accounts,
        generated_at: new Date().toISOString(),
      };
    });
    return sendSuccess(reply, data, 'Cash flow summary retrieved');
  });

  app.get('/revenue-expense', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const q = parseOrThrow(dashboardQuerySchema, req.query ?? {});
    const range = resolveDateRange(q.from, q.to);
    const data = await withCache(
      `acc:dash:rev-exp:${range.from}:${range.to}`,
      300,
      q.bypass_cache,
      async () => {
        const ie = await getLedgerIncomeExpense(range.fromTs, range.toTs);
        const expRows = await db('expenses')
          .whereBetween('expense_date', [range.from, range.to])
          .groupBy('category')
          .select('category', db.raw('COALESCE(SUM(amount), 0) as total'));
        const expenseBreakdown: Record<string, number> = {};
        for (const r of expRows) {
          expenseBreakdown[String(r.category ?? 'other').toLowerCase()] = round2(num(r.total));
        }
        return {
          period: { from: range.from, to: range.to },
          income: ie.income,
          expenses: ie.expenses,
          profit: ie.profit,
          profit_percent: ie.income > 0 ? round2((ie.profit / ie.income) * 100) : 0,
          income_breakdown: { commission_income_builder: ie.income, partner_commission_recovery: 0 },
          expense_breakdown: expenseBreakdown,
        };
      },
    );
    return sendSuccess(reply, data, 'Revenue & expense summary retrieved');
  });

  app.get('/top-pending', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const q = parseOrThrow(dashboardQuerySchema, req.query ?? {});
    const data = await withCache('acc:dash:top-pending', 60, q.bypass_cache, async () => {
      const [bcRows, ppRows] = await Promise.all([
        db('builder_commissions as bc')
          .join('builders as b', 'b.id', 'bc.builder_id')
          .join('bookings as bk', 'bk.id', 'bc.booking_id')
          .whereIn('bc.status', ['pending', 'partial'])
          .select(
            'bc.id',
            'bc.expected_amount',
            'bc.received_amount',
            db.raw('(bc.expected_amount - bc.received_amount) as pending_amount'),
            'bc.status',
            'bc.created_at',
            'b.name as builder_name',
            'bk.booking_code',
          )
          .orderByRaw('(bc.expected_amount - bc.received_amount) DESC')
          .limit(5),
        db('partner_payouts as pp')
          .join('partners as p', 'p.id', 'pp.partner_id')
          .where('pp.status', 'pending')
          .select('pp.id', 'pp.payout_code', 'pp.net_amount', 'pp.status', 'pp.requested_at', 'p.name as partner_name')
          .orderBy('pp.net_amount', 'desc')
          .limit(5),
      ]);
      return {
        builder_commission_pending: bcRows.map((r) => ({
          id: num(r.id),
          builder_name: String(r.builder_name ?? ''),
          booking_code: String(r.booking_code ?? ''),
          expected_amount: round2(num(r.expected_amount)),
          received_amount: round2(num(r.received_amount)),
          pending_amount: round2(num(r.pending_amount)),
          status: String(r.status),
          created_at: r.created_at ? new Date(String(r.created_at)).toISOString() : null,
        })),
        partner_payouts_pending: ppRows.map((r) => ({
          id: num(r.id),
          payout_code: String(r.payout_code ?? ''),
          partner_name: String(r.partner_name ?? ''),
          net_amount: round2(num(r.net_amount)),
          status: String(r.status),
          requested_at: r.requested_at ? new Date(String(r.requested_at)).toISOString() : null,
        })),
      };
    });
    return sendSuccess(reply, data, 'Top pending items retrieved');
  });

  app.get('/profit-trend', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const q = parseOrThrow(dashboardQuerySchema, req.query ?? {});
    const data = await withCache('acc:dash:profit-trend', 300, q.bypass_cache, async () => {
      const rows = await db('ledger_entries as le')
        .join('chart_of_accounts as c', 'c.id', 'le.account_id')
        .whereIn('c.account_type', ['income', 'expense'])
        .whereRaw("le.created_at >= DATE_TRUNC('month', NOW()) - INTERVAL '5 months'")
        .groupByRaw("DATE_TRUNC('month', le.created_at)")
        .orderByRaw("DATE_TRUNC('month', le.created_at) ASC")
        .select(
          db.raw("TO_CHAR(DATE_TRUNC('month', le.created_at), 'YYYY-MM') as month"),
          db.raw("COALESCE(SUM(CASE WHEN c.account_type = 'income' THEN le.credit_amount - le.debit_amount ELSE 0 END), 0) as income"),
          db.raw("COALESCE(SUM(CASE WHEN c.account_type = 'expense' THEN le.debit_amount - le.credit_amount ELSE 0 END), 0) as expense"),
        );

      const byMonth = new Map<string, { income: number; expense: number }>();
      for (const r of rows) {
        byMonth.set(String(r.month), { income: round2(num(r.income)), expense: round2(num(r.expense)) });
      }
      const trend = [];
      const now = new Date();
      for (let i = 5; i >= 0; i--) {
        const dt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
        const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
        const m = byMonth.get(key) ?? { income: 0, expense: 0 };
        trend.push({ month: key, income: m.income, expense: m.expense, profit: round2(m.income - m.expense) });
      }
      return { trend };
    });
    return sendSuccess(reply, data, 'Profit trend retrieved');
  });

  app.get('/recent-transactions', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const q = parseOrThrow(dashboardQuerySchema, req.query ?? {});
    const data = await withCache('acc:dash:recent-txns', 60, q.bypass_cache, async () => {
      const rows = await db('transactions as t')
        .leftJoin('ledger_entries as le', 'le.transaction_id', 't.id')
        .where('t.status', 'posted')
        .groupBy('t.id')
        .orderBy('t.created_at', 'desc')
        .limit(10)
        .select(
          't.id',
          't.transaction_code',
          't.transaction_date',
          't.description',
          't.reference_type',
          't.reference_id',
          db.raw('COALESCE(SUM(le.debit_amount), 0) as total_debit'),
          db.raw('COALESCE(SUM(le.credit_amount), 0) as total_credit'),
        );
      return {
        transactions: rows.map((r) => {
          const debit = round2(num(r.total_debit));
          const credit = round2(num(r.total_credit));
          return {
            id: num(r.id),
            transaction_code: String(r.transaction_code),
            transaction_date: r.transaction_date ? String(r.transaction_date).slice(0, 10) : '',
            description: String(r.description ?? ''),
            reference_type: String(r.reference_type ?? ''),
            reference_id: r.reference_id ? num(r.reference_id) : null,
            amount: Math.max(debit, credit),
            direction: credit >= debit ? 'credit' : 'debit',
          };
        }),
        total: rows.length,
      };
    });
    return sendSuccess(reply, data, 'Recent transactions retrieved');
  });

  app.get('/activity-feed', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const q = parseOrThrow(dashboardQuerySchema, req.query ?? {});
    const data = await withCache('acc:dash:activity-feed', 30, q.bypass_cache, async () => {
      const [bcRows, ppRows, expRows, invRows, txRows] = await Promise.all([
        db('builder_commissions as bc')
          .join('builders as b', 'b.id', 'bc.builder_id')
          .join('bookings as bk', 'bk.id', 'bc.booking_id')
          .where('bc.status', 'received')
          .select('bc.id', 'bc.received_amount', 'bc.updated_at', 'b.name as builder_name', 'bk.booking_code')
          .orderBy('bc.updated_at', 'desc')
          .limit(5),
        db('partner_payouts as pp')
          .join('partners as p', 'p.id', 'pp.partner_id')
          .whereIn('pp.status', ['approved', 'paid'])
          .select('pp.id', 'pp.payout_code', 'pp.net_amount', 'pp.status', 'pp.updated_at', 'p.name as partner_name')
          .orderBy('pp.updated_at', 'desc')
          .limit(5),
        db('expenses')
          .whereNotNull('approved_by')
          .select('id', 'expense_code', 'amount', 'category', 'updated_at')
          .orderBy('updated_at', 'desc')
          .limit(5),
        db('invoices')
          .whereIn('status', ['sent', 'paid'])
          .select('id', 'invoice_number', 'total_amount', 'status', 'updated_at')
          .orderBy('updated_at', 'desc')
          .limit(5),
        db('transactions')
          .where('status', 'posted')
          .select('id', 'transaction_code', 'description', 'created_at')
          .orderBy('created_at', 'desc')
          .limit(5),
      ]);

      const events: Array<{ type: string; title: string; description: string; timestamp: string; link: string; icon: string }> = [
        ...bcRows.map((r) => ({
          type: 'builder_commission_received',
          title: `Builder commission received: ₹${round2(num(r.received_amount)).toLocaleString('en-IN')}`,
          description: `${String(r.builder_name)} · ${String(r.booking_code)}`,
          timestamp: new Date(String(r.updated_at)).toISOString(),
          link: `/accountant/builder-commissions`,
          icon: 'dollar-sign',
        })),
        ...ppRows.map((r) => ({
          type: r.status === 'paid' ? 'payout_paid' : 'payout_approved',
          title: `Payout ${String(r.status)}: ₹${round2(num(r.net_amount)).toLocaleString('en-IN')}`,
          description: `${String(r.partner_name)} · ${String(r.payout_code)}`,
          timestamp: new Date(String(r.updated_at)).toISOString(),
          link: `/accountant/partner-payouts`,
          icon: 'check-circle',
        })),
        ...expRows.map((r) => ({
          type: 'expense_approved',
          title: `Expense approved: ₹${round2(num(r.amount)).toLocaleString('en-IN')}`,
          description: `${String(r.expense_code)} · ${String(r.category)}`,
          timestamp: new Date(String(r.updated_at)).toISOString(),
          link: `/accountant/expenses`,
          icon: 'credit-card',
        })),
        ...invRows.map((r) => ({
          type: r.status === 'paid' ? 'invoice_paid' : 'invoice_created',
          title: `Invoice ${String(r.status)}: ${String(r.invoice_number)}`,
          description: `₹${round2(num(r.total_amount)).toLocaleString('en-IN')}`,
          timestamp: new Date(String(r.updated_at)).toISOString(),
          link: `/accountant/invoices`,
          icon: 'file-text',
        })),
        ...txRows.map((r) => ({
          type: 'transaction_posted',
          title: `Transaction posted: ${String(r.transaction_code)}`,
          description: String(r.description ?? ''),
          timestamp: new Date(String(r.created_at)).toISOString(),
          link: `/accountant/journal-entries`,
          icon: 'book-open',
        })),
      ];

      events.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
      const top10 = events.slice(0, 10);
      return { events: top10, total: top10.length };
    });
    return sendSuccess(reply, data, 'Activity feed retrieved');
  });

  app.get('/export', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const q = parseOrThrow(dashboardQuerySchema, req.query ?? {});
    const summary = await buildSummaryData(q.from, q.to, true);
    const buffer = buildSmXlsx(
      'Accountant Summary',
      ['Metric', 'Current', 'Previous', 'Delta %'],
      [
        ['Builder Receivable', String(summary.kpi.builder_receivable.total), String(summary.kpi.builder_receivable.previous_total), String(summary.kpi.builder_receivable.delta_percent)],
        ['Partner Payable', String(summary.kpi.partner_payable.total), String(summary.kpi.partner_payable.previous_total), String(summary.kpi.partner_payable.delta_percent)],
        ['Cash Balance', String(summary.kpi.cash_balance.total), String(summary.kpi.cash_balance.previous_total), String(summary.kpi.cash_balance.delta_percent)],
        ['Total Income', String(summary.kpi.total_income.total), String(summary.kpi.total_income.previous_total), String(summary.kpi.total_income.delta_percent)],
        ['Total Expenses', String(summary.kpi.total_expenses.total), String(summary.kpi.total_expenses.previous_total), String(summary.kpi.total_expenses.delta_percent)],
        ['Profit', String(summary.kpi.profit.total), String(summary.kpi.profit.previous_total), String(summary.kpi.profit.delta_percent)],
      ],
    );

    const actorId = req.authUser?.sub ? Number(req.authUser.sub) : null;
    await logAudit({
      user_type: 'user',
      user_id: actorId,
      entity_type: 'report_export',
      entity_id: actorId ?? 0,
      action: 'export',
      old_value: null,
      new_value: { report: 'accountant_dashboard_summary', from: summary.filters.from, to: summary.filters.to },
      ip_address: req.ip ?? null,
      user_agent: req.headers['user-agent'] ?? null,
    });

    return reply
      .header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      .header('Content-Disposition', `attachment; filename="Accountant_Dashboard_${summary.filters.from}_${summary.filters.to}.xlsx"`)
      .send(buffer);
  });
}
