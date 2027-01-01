import { describe, expect, it } from 'vitest';
import {
  deduplicateRecipients,
  isBudgetMatch,
  type ProjectPublishRecipientCandidate,
} from './property-alerts.service.js';

describe('isBudgetMatch', () => {
  it('returns true when either side has no budget/price metadata', () => {
    expect(
      isBudgetMatch({
        projectMinPrice: null,
        projectMaxPrice: null,
        budgetMin: 5_000_000,
        budgetMax: 8_000_000,
      }),
    ).toBe(true);
    expect(
      isBudgetMatch({
        projectMinPrice: 7_500_000,
        projectMaxPrice: 9_000_000,
        budgetMin: null,
        budgetMax: null,
      }),
    ).toBe(true);
  });

  it('matches overlapping ranges within +/-25% tolerance', () => {
    // Budget 60L-80L -> expanded 45L-100L; project 95L-110L overlaps
    expect(
      isBudgetMatch({
        projectMinPrice: 9_500_000,
        projectMaxPrice: 11_000_000,
        budgetMin: 6_000_000,
        budgetMax: 8_000_000,
      }),
    ).toBe(true);
  });

  it('rejects non-overlapping ranges beyond +/-25% tolerance', () => {
    // Budget 40L-50L -> expanded 30L-62.5L; project 90L-120L does not overlap
    expect(
      isBudgetMatch({
        projectMinPrice: 9_000_000,
        projectMaxPrice: 12_000_000,
        budgetMin: 4_000_000,
        budgetMax: 5_000_000,
      }),
    ).toBe(false);
  });

  it('handles single-sided min-only or max-only budgets', () => {
    expect(
      isBudgetMatch({
        projectMinPrice: 7_000_000,
        projectMaxPrice: 7_500_000,
        budgetMin: null,
        budgetMax: 6_000_000, // max expanded to 7.5M -> matches
      }),
    ).toBe(true);
    expect(
      isBudgetMatch({
        projectMinPrice: 12_000_000,
        projectMaxPrice: 15_000_000,
        budgetMin: 5_000_000,
        budgetMax: null, // expanded max 6.25M -> rejected
      }),
    ).toBe(false);
  });
});

describe('deduplicateRecipients', () => {
  it('deduplicates by lowercase email and prefers property_alert with unsubscribe token', () => {
    const candidates: ProjectPublishRecipientCandidate[] = [
      {
        customerId: 42,
        email: 'Rahul@Example.com',
        name: 'Rahul',
        source: 'tier_a_lead',
      },
      {
        customerId: null,
        email: 'rahul@example.com',
        name: 'Rahul Verma',
        source: 'property_alert',
        unsubscribeToken: 'tok_12345',
      },
      {
        customerId: 99,
        email: 'priya@example.com',
        name: 'Priya',
        source: 'tier_a_lead',
      },
    ];

    const result = deduplicateRecipients(candidates);
    expect(result).toHaveLength(2);

    const rahul = result.find((r) => r.email === 'rahul@example.com');
    expect(rahul).toBeDefined();
    expect(rahul?.source).toBe('property_alert');
    expect(rahul?.unsubscribeToken).toBe('tok_12345');
    expect(rahul?.customerId).toBe(42);

    const priya = result.find((r) => r.email === 'priya@example.com');
    expect(priya?.customerId).toBe(99);
  });

  it('merges customerId when tier_a_lead arrives after guest property_alert', () => {
    const result = deduplicateRecipients([
      {
        customerId: null,
        email: 'amit@example.com',
        name: 'Amit',
        source: 'property_alert',
        unsubscribeToken: 'tok_abc',
      },
      {
        customerId: 7,
        email: 'AMIT@example.com',
        name: 'Amit Kumar',
        source: 'tier_a_lead',
      },
    ]);
    expect(result).toHaveLength(1);
    expect(result[0]?.customerId).toBe(7);
    expect(result[0]?.unsubscribeToken).toBe('tok_abc');
  });
});
