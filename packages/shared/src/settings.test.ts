import { describe, expect, it } from 'vitest';
import {
  ENCRYPTED_PLACEHOLDER,
  NOTIFICATION_TEMPLATE_SEEDS,
  SETTINGS_CATEGORIES,
  canEditSettings,
  canViewSettingsCategory,
  formatSequenceCode,
  isPasswordPolicyWeakened,
  renderNotificationTemplate,
  sanitizeSettingsForExport,
} from './settings.js';

describe('Settings shared registry, RBAC, templates, and sequences', () => {
  it('defines 8 categories, 21 templates (3 locked OTP), and enforces RBAC', () => {
    expect(SETTINGS_CATEGORIES).toHaveLength(8);
    expect(NOTIFICATION_TEMPLATE_SEEDS).toHaveLength(21);
    expect(NOTIFICATION_TEMPLATE_SEEDS.filter((t) => t.is_system)).toHaveLength(3);

    expect(canEditSettings({ role: 'super_admin' })).toBe(true);
    expect(canEditSettings({ role: 'accountant' })).toBe(false);
    expect(canViewSettingsCategory('tax', { role: 'accountant' })).toBe(true);
    expect(canViewSettingsCategory('integrations', { role: 'accountant' })).toBe(false);
  });

  it('detects weakened password policy and redacts encrypted settings on export', () => {
    expect(
      isPasswordPolicyWeakened(
        { 'system.password_min_length': 10, 'system.password_require_upper': true },
        { 'system.password_min_length': 8 },
      ),
    ).toBe(true);
    expect(
      isPasswordPolicyWeakened(
        { 'system.password_min_length': 8, 'system.password_require_upper': true },
        { 'system.password_min_length': 12 },
      ),
    ).toBe(false);

    const exported = sanitizeSettingsForExport({
      'company.name': 'Edno Realty',
      'integrations.smtp_password': 'super-secret-password',
    });
    expect(exported.company?.['company.name']).toBe('Edno Realty');
    expect(exported.integrations?.['integrations.smtp_password']).toBe(ENCRYPTED_PLACEHOLDER);
  });

  it('renders templates, flags invalid variables, and formats sequence codes', () => {
    const rendered = renderNotificationTemplate({
      subject: 'Hello {{partner_name}}',
      body: 'Code {{partner_code}} {{hack_var}}',
      allowed_variables: ['partner_name', 'partner_code'],
      sample_data: { partner_name: 'Sharma', partner_code: 'PART0001' },
    });
    expect(rendered.subject).toBe('Hello Sharma');
    expect(rendered.invalid_variables).toEqual(['hack_var']);

    expect(
      formatSequenceCode({ prefix: 'BOOK', sequence: 42, year: 2026, yearly_reset: true, pad_length: 4 }),
    ).toBe('BOOK-2026-0042');
    expect(
      formatSequenceCode({ prefix: 'EMP', sequence: 7, yearly_reset: false, pad_length: 4 }),
    ).toBe('EMP0007');
  });
});
