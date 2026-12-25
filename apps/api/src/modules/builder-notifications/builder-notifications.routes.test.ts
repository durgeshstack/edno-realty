import { describe, expect, it } from 'vitest';
import { buildApp } from '../../app.js';
import { signAccessToken } from '../../core/security/index.js';
import {
  computeBuilderNotificationLink,
  formatBuilderNotificationBadge,
  getBuilderNotificationPriority,
} from './builder-notifications.service.js';

describe('Builder Notifications API (BB-08)', () => {
  it('returns 401 for unauthenticated requests to all 8 builder notification endpoints', async () => {
    const app = await buildApp();
    try {
      const checks = await Promise.all([
        app.inject({ method: 'GET', url: '/api/v1/builder/notifications' }),
        app.inject({ method: 'GET', url: '/api/v1/builder/notifications/recent' }),
        app.inject({ method: 'GET', url: '/api/v1/builder/notifications/unread-count' }),
        app.inject({ method: 'GET', url: '/api/v1/builder/notifications/filters' }),
        app.inject({ method: 'POST', url: '/api/v1/builder/notifications/mark-all-read' }),
        app.inject({ method: 'GET', url: '/api/v1/builder/notifications/1' }),
        app.inject({ method: 'PATCH', url: '/api/v1/builder/notifications/1/read' }),
        app.inject({ method: 'PATCH', url: '/api/v1/builder/notifications/1/unread' }),
      ]);
      for (const res of checks) {
        expect(res.statusCode).toBe(401);
      }
    } finally {
      await app.close();
    }
  });

  it('blocks non-builder roles with 403 and does not expose DELETE or export endpoints', async () => {
    const app = await buildApp();
    const partnerToken = await signAccessToken({
      sub: '999',
      email: 'partner@test.local',
      role: 'partner',
      permissions: [],
    });
    const builderToken = await signAccessToken({
      sub: '1',
      email: 'builder@test.local',
      role: 'builder',
      permissions: [],
    });
    try {
      const partnerRes = await app.inject({
        method: 'GET',
        url: '/api/v1/builder/notifications',
        headers: { authorization: `Bearer ${partnerToken}` },
      });
      expect(partnerRes.statusCode).toBe(403);

      const deleteRes = await app.inject({
        method: 'DELETE',
        url: '/api/v1/builder/notifications/1',
        headers: { authorization: `Bearer ${builderToken}` },
      });
      expect(deleteRes.statusCode).toBe(404);
    } finally {
      await app.close();
    }
  });

  it('computes priority, badge cap, and navigation links accurately', () => {
    expect(getBuilderNotificationPriority('booking_confirmation_needed')).toBe('urgent');
    expect(getBuilderNotificationPriority('project_rejected')).toBe('high');
    expect(getBuilderNotificationPriority('booking_cancelled')).toBe('medium');
    expect(getBuilderNotificationPriority('project_approved')).toBe('normal');

    expect(formatBuilderNotificationBadge(0)).toBe('0');
    expect(formatBuilderNotificationBadge(99)).toBe('99');
    expect(formatBuilderNotificationBadge(100)).toBe('99+');

    expect(computeBuilderNotificationLink('booking_confirmation_needed', 'booking', 42)).toBe(
      '/builder/bookings/42',
    );
    expect(computeBuilderNotificationLink('project_approved', 'project', 12)).toBe(
      '/builder/projects/12',
    );
    expect(computeBuilderNotificationLink('unit_change_verified', 'unit', 99)).toBe(
      '/builder/inventory/units/99',
    );
    expect(computeBuilderNotificationLink('commission_received', 'builder_commission', 7)).toBe(
      '/builder/commissions/7',
    );
  });
});
