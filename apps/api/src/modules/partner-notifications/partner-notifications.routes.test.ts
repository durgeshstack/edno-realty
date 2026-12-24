import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import {
  computeNotificationLink,
  formatNotificationBadge,
  mapNotificationTypeDisplay,
} from './partner-notifications.service.js';

describe('Partner Notifications API (PP-09)', () => {
  it('returns 401 for unauthenticated requests to all 8 partner notification endpoints', async () => {
    const app = await buildApp();
    try {
      const checks = await Promise.all([
        app.inject({ method: 'GET', url: '/api/v1/partner/notifications' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/notifications/recent' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/notifications/unread-count' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/notifications/filters' }),
        app.inject({ method: 'POST', url: '/api/v1/partner/notifications/mark-all-read' }),
        app.inject({ method: 'GET', url: '/api/v1/partner/notifications/1' }),
        app.inject({ method: 'PATCH', url: '/api/v1/partner/notifications/1/read' }),
        app.inject({ method: 'PATCH', url: '/api/v1/partner/notifications/1/unread' }),
      ]);
      for (const res of checks) {
        expect(res.statusCode).toBe(401);
      }
    } finally {
      await app.close();
    }
  });

  it('does not expose DELETE endpoints (auto-expire only)', async () => {
    const app = await buildApp();
    try {
      const res = await app.inject({ method: 'DELETE', url: '/api/v1/partner/notifications/1' });
      expect(res.statusCode).toBe(404);
    } finally {
      await app.close();
    }
  });

  it('formats badge count (99+ cap), type labels, and deep links', () => {
    expect(formatNotificationBadge(5)).toBe('5');
    expect(formatNotificationBadge(120)).toBe('99+');
    expect(mapNotificationTypeDisplay('booking_confirmed')).toBe('Booking Confirmed');
    expect(computeNotificationLink('booking_confirmed', 'booking', 100)).toBe('/partner/bookings/100');
    expect(computeNotificationLink('commission_earned', 'partner_commission', 75)).toBe('/partner/commissions/75');
    expect(computeNotificationLink('payout_status_changed', 'partner_payout', 25)).toBe('/partner/payouts/25');
  });
});
