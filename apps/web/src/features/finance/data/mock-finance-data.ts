import { SEED_CHART_OF_ACCOUNTS } from '@real-estate/shared';
import type { FinanceSeedBundle } from '../types';

export const FINANCE_PARTNERS: Array<{ id: number; name: string }> = [];

export const FINANCE_BUILDERS: Array<{ id: number; name: string }> = [];

export function formatINR(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  })
    .format(value)
    .replace(/\.00$/, '');
}

export function formatISTDateTime(iso: string | null): string {
  if (!iso) return '—';
  try {
    return `${new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso))} IST`;
  } catch {
    return iso;
  }
}

export function buildInitialFinanceSeed(): FinanceSeedBundle {
  return {
    accounts: SEED_CHART_OF_ACCOUNTS.map((acc) => ({ ...acc })),
    transactions: [],
    entries: [],
    partnerCommissions: [],
    quarterlyTrueUps: [],
    builderCommissions: [],
    payouts: [],
    payoutAllocations: [],
    payoutClawbackAllocations: [],
    clawbacks: [],
    settings: {
      min_payout_threshold: 1000,
      partner_tds_percent: 2,
      builder_tds_percent: 2,
      true_up_window_days: 5,
      timezone: 'Asia/Kolkata',
    },
  };
}
