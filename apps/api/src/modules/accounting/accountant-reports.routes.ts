import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { db } from '../../core/database/index.js';
import { NotFoundError } from '../../core/errors/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { logAudit } from '../audit/audit.service.js';
import { buildSmXlsx } from '../sales-manager-dashboard/sales-manager-scope.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';

const slugParamSchema = z.object({ slug: z.string().trim().min(2).max(60) });
const querySchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const ACCOUNTANT_REPORTS_CATALOG = [
  { slug: 'trial-balance', name: 'Trial Balance', category: 'Financial Statements', description: 'Debit and credit balances across all active accounts.' },
  { slug: 'balance-sheet', name: 'Balance Sheet', category: 'Financial Statements', description: 'Assets, liabilities, and equity position.' },
  { slug: 'profit-loss', name: 'Profit & Loss', category: 'Financial Statements', description: 'Income vs. expenses summary for the selected period.' },
  { slug: 'party-ledger', name: 'Party Ledger', category: 'Ledgers', description: 'Ledger movement grouped by party type and ID.' },
  { slug: 'receivable-aging', name: 'Receivable Aging', category: 'Aging', description: 'Pending builder commission aging across 0–30, 31–60, 61–90, 90+ days.' },
  { slug: 'payable-aging', name: 'Payable Aging', category: 'Aging', description: 'Pending partner payout obligations by age bucket.' },
  { slug: 'gst-reports', name: 'GST Reports', category: 'Compliance', description: 'GST output on invoices vs. GST input on expenses.' },
  { slug: 'tds-reports', name: 'TDS Reports', category: 'Compliance', description: 'TDS receivable from builders and TDS payable on partner payouts.' },
  { slug: 'builder-commission', name: 'Builder Commission Report', category: 'Commissions', description: 'Booking-wise expected, received, pending, and TDS amounts.' },
  { slug: 'partner-payout', name: 'Partner Payout Report', category: 'Commissions', description: 'Partner payouts with clawback, TDS deductions, and net paid.' },
] as const;

function num(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

async function generateReport(slug: string, from?: string, to?: string): Promise<{
  title: string;
  headers: string[];
  rows: string[][];
}> {
  if (slug === 'trial-balance') {
    const rows = await db('chart_of_accounts as c')
      .leftJoin('ledger_entries as le', 'le.account_id', 'c.id')
      .where('c.is_active', true)
      .groupBy('c.id', 'c.account_code', 'c.account_name', 'c.account_type')
      .orderBy('c.account_code', 'asc')
      .select(
        'c.account_code',
        'c.account_name',
        'c.account_type',
        db.raw('COALESCE(SUM(le.debit_amount), 0) as debit'),
        db.raw('COALESCE(SUM(le.credit_amount), 0) as credit'),
      );
    return {
      title: 'Trial Balance',
      headers: ['Code', 'Account Name', 'Type', 'Debit (₹)', 'Credit (₹)'],
      rows: rows.map((r) => [String(r.account_code), String(r.account_name), String(r.account_type), String(round2(num(r.debit))), String(round2(num(r.credit)))]),
    };
  }

  if (slug === 'balance-sheet') {
    const rows = await db('chart_of_accounts as c')
      .leftJoin('ledger_entries as le', 'le.account_id', 'c.id')
      .whereIn('c.account_type', ['asset', 'liability', 'equity'])
      .groupBy('c.account_type')
      .select('c.account_type', db.raw('COALESCE(SUM(le.debit_amount - le.credit_amount), 0) as balance'));
    return {
      title: 'Balance Sheet',
      headers: ['Category', 'Net Balance (₹)'],
      rows: rows.map((r) => [String(r.account_type).toUpperCase(), String(round2(num(r.balance)))]),
    };
  }

  if (slug === 'profit-loss') {
    const qb = db('chart_of_accounts as c')
      .leftJoin('ledger_entries as le', 'le.account_id', 'c.id')
      .whereIn('c.account_type', ['income', 'expense']);
    if (from) qb.where('le.created_at', '>=', `${from}T00:00:00.000Z`);
    if (to) qb.where('le.created_at', '<=', `${to}T23:59:59.999Z`);
    const rows = await qb
      .groupBy('c.account_code', 'c.account_name', 'c.account_type')
      .orderBy('c.account_type', 'asc')
      .select('c.account_code', 'c.account_name', 'c.account_type', db.raw('COALESCE(SUM(le.debit_amount), 0) as debit'), db.raw('COALESCE(SUM(le.credit_amount), 0) as credit'));
    return {
      title: 'Profit & Loss',
      headers: ['Code', 'Account', 'Type', 'Debit (₹)', 'Credit (₹)'],
      rows: rows.map((r) => [String(r.account_code), String(r.account_name), String(r.account_type), String(round2(num(r.debit))), String(round2(num(r.credit)))]),
    };
  }

  if (slug === 'party-ledger') {
    const rows = await db('ledger_entries')
      .whereNotNull('party_type')
      .groupBy('party_type', 'party_id')
      .select('party_type', 'party_id', db.raw('COALESCE(SUM(debit_amount), 0) as debit'), db.raw('COALESCE(SUM(credit_amount), 0) as credit'))
      .limit(100);
    return {
      title: 'Party Ledger',
      headers: ['Party Type', 'Party ID', 'Debit (₹)', 'Credit (₹)', 'Net (₹)'],
      rows: rows.map((r) => {
        const d = round2(num(r.debit));
        const c = round2(num(r.credit));
        return [String(r.party_type), String(r.party_id ?? '—'), String(d), String(c), String(round2(d - c))];
      }),
    };
  }

  if (slug === 'receivable-aging') {
    const rows = await db('builder_commissions as bc')
      .whereIn('bc.status', ['pending', 'partial'])
      .select(
        db.raw(`CASE WHEN EXTRACT(DAY FROM NOW() - bc.created_at) <= 30 THEN '0-30 days' WHEN EXTRACT(DAY FROM NOW() - bc.created_at) <= 60 THEN '31-60 days' WHEN EXTRACT(DAY FROM NOW() - bc.created_at) <= 90 THEN '61-90 days' ELSE '90+ days' END as bucket`),
        db.raw('COUNT(*)::int as cnt'),
        db.raw('COALESCE(SUM(bc.expected_amount - bc.received_amount), 0) as pending'),
      )
      .groupBy('bucket');
    return {
      title: 'Receivable Aging',
      headers: ['Aging Bucket', 'Count', 'Pending Amount (₹)'],
      rows: rows.map((r) => [String(r.bucket), String(num(r.cnt)), String(round2(num(r.pending)))]),
    };
  }

  if (slug === 'payable-aging') {
    const rows = await db('partner_payouts as pp')
      .whereIn('pp.status', ['pending', 'approved'])
      .select(
        db.raw(`CASE WHEN EXTRACT(DAY FROM NOW() - pp.created_at) <= 30 THEN '0-30 days' WHEN EXTRACT(DAY FROM NOW() - pp.created_at) <= 60 THEN '31-60 days' WHEN EXTRACT(DAY FROM NOW() - pp.created_at) <= 90 THEN '61-90 days' ELSE '90+ days' END as bucket`),
        db.raw('COUNT(*)::int as cnt'),
        db.raw('COALESCE(SUM(pp.net_amount), 0) as payable'),
      )
      .groupBy('bucket');
    return {
      title: 'Payable Aging',
      headers: ['Aging Bucket', 'Count', 'Payable Amount (₹)'],
      rows: rows.map((r) => [String(r.bucket), String(num(r.cnt)), String(round2(num(r.payable)))]),
    };
  }

  if (slug === 'gst-reports') {
    const [inv, exp] = await Promise.all([
      db('invoices').whereNot('status', 'cancelled').select(db.raw('COALESCE(SUM(gst_amount), 0) as gst_out')).first(),
      db('expenses').select(db.raw('COALESCE(SUM(gst_amount), 0) as gst_in')).first(),
    ]);
    const out = round2(num(inv?.gst_out));
    const inn = round2(num(exp?.gst_in));
    return {
      title: 'GST Reports',
      headers: ['Metric', 'Amount (₹)'],
      rows: [
        ['GST Output (Invoices)', String(out)],
        ['GST Input (Expenses)', String(inn)],
        ['Net GST Payable', String(round2(out - inn))],
      ],
    };
  }

  if (slug === 'tds-reports') {
    const [bc, pp, inv] = await Promise.all([
      db('builder_commissions').select(db.raw('COALESCE(SUM(tds_deducted), 0) as total')).first(),
      db('partner_payouts').whereIn('status', ['approved', 'paid']).select(db.raw('COALESCE(SUM(tds_deduction), 0) as total')).first(),
      db('invoices').whereNot('status', 'cancelled').select(db.raw('COALESCE(SUM(tds_amount), 0) as total')).first(),
    ]);
    return {
      title: 'TDS Reports',
      headers: ['Metric', 'Amount (₹)'],
      rows: [
        ['TDS Receivable (Builders)', String(round2(num(bc?.total)))],
        ['TDS Payable (Partner Payouts)', String(round2(num(pp?.total)))],
        ['TDS on Invoices', String(round2(num(inv?.total)))],
      ],
    };
  }

  if (slug === 'builder-commission') {
    const rows = await db('builder_commissions as bc')
      .join('builders as b', 'b.id', 'bc.builder_id')
      .join('bookings as bk', 'bk.id', 'bc.booking_id')
      .orderBy('bc.id', 'desc')
      .limit(100)
      .select('bk.booking_code', 'b.name as builder_name', 'bc.expected_amount', 'bc.received_amount', 'bc.tds_deducted', 'bc.status');
    return {
      title: 'Builder Commission Report',
      headers: ['Booking Code', 'Builder', 'Expected (₹)', 'Received (₹)', 'Pending (₹)', 'TDS (₹)', 'Status'],
      rows: rows.map((r) => [
        String(r.booking_code),
        String(r.builder_name),
        String(round2(num(r.expected_amount))),
        String(round2(num(r.received_amount))),
        String(round2(Math.max(0, num(r.expected_amount) - num(r.received_amount)))),
        String(round2(num(r.tds_deducted))),
        String(r.status),
      ]),
    };
  }

  if (slug === 'partner-payout') {
    const rows = await db('partner_payouts as pp')
      .join('partners as p', 'p.id', 'pp.partner_id')
      .orderBy('pp.id', 'desc')
      .limit(100)
      .select('pp.payout_code', 'p.name as partner_name', 'pp.total_amount', 'pp.clawback_deduction', 'pp.tds_deduction', 'pp.net_amount', 'pp.status');
    return {
      title: 'Partner Payout Report',
      headers: ['Payout Code', 'Partner', 'Gross (₹)', 'Clawback (₹)', 'TDS (₹)', 'Net (₹)', 'Status'],
      rows: rows.map((r) => [
        String(r.payout_code),
        String(r.partner_name),
        String(round2(num(r.total_amount))),
        String(round2(num(r.clawback_deduction))),
        String(round2(num(r.tds_deduction))),
        String(round2(num(r.net_amount))),
        String(r.status),
      ]),
    };
  }

  throw new NotFoundError(`Unknown report slug: ${slug}`);
}

export async function accountantReportsRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('super_admin', 'accountant')];

  app.get('/catalog', { preHandler }, async (_req: FastifyRequest, reply: FastifyReply) => {
    return sendSuccess(reply, { reports: ACCOUNTANT_REPORTS_CATALOG }, 'Reports catalog retrieved');
  });

  app.get('/:slug', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { slug } = parseOrThrow(slugParamSchema, req.params);
    const q = parseOrThrow(querySchema, req.query ?? {});
    const report = await generateReport(slug, q.from, q.to);
    return sendSuccess(reply, { slug, ...report }, `${report.title} generated`);
  });

  app.get('/:slug/export', { preHandler }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { slug } = parseOrThrow(slugParamSchema, req.params);
    const q = parseOrThrow(querySchema, req.query ?? {});
    const report = await generateReport(slug, q.from, q.to);
    const buffer = buildSmXlsx(report.title, report.headers, report.rows);
    const actorId = req.authUser?.sub ? Number(req.authUser.sub) : null;
    await logAudit({
      user_type: 'user',
      user_id: actorId,
      entity_type: 'report_export',
      entity_id: actorId ?? 0,
      action: 'export',
      old_value: null,
      new_value: { report: slug, from: q.from ?? null, to: q.to ?? null },
      ip_address: req.ip ?? null,
      user_agent: req.headers['user-agent'] ?? null,
    });
    return reply
      .header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      .header('Content-Disposition', `attachment; filename="${slug}_${new Date().toISOString().slice(0, 10)}.xlsx"`)
      .send(buffer);
  });
}
