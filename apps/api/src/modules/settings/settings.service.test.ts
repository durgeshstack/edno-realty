import { describe, expect, it } from 'vitest';
import type { Knex } from 'knex';
import { ENCRYPTED_PLACEHOLDER } from '@real-estate/shared';
import { BadRequestError, ForbiddenError, ValidationError } from '../../core/errors/index.js';
import { decryptSecret, encryptSecret } from '../../core/security/index.js';
import {
  exportSettingsPayload,
  nextSequenceCodeTransactional,
  resolveSettingWithEnvOverride,
  updateCategorySettingsTransactional,
  updateNotificationTemplateTransactional,
} from './settings.service.js';

function createSettingsMockTrx() {
  const settings = [
    { id: 1, category: 'tax', key: 'tax.gst_rate_percent', value: '18', is_encrypted: false, is_critical: true },
    { id: 2, category: 'integrations', key: 'integrations.smtp_password', value: '""', is_encrypted: true, is_critical: false },
  ];
  const history: Array<Record<string, unknown>> = [];
  const audits: Array<Record<string, unknown>> = [];
  const templates = [
    { id: 1, code: 'partner_approved', channel: 'email', subject: 'Hi', body: 'Hello {{partner_name}}', variables: ['partner_name'], is_active: true, is_system: false },
    { id: 19, code: 'otp_email', channel: 'email', subject: 'OTP', body: '{{otp}}', variables: ['otp'], is_active: true, is_system: true },
  ];
  const seqMap = new Map<string, number>();

  const trxFn = ((table: string) => {
    const filters: Array<(r: Record<string, unknown>) => boolean> = [];
    const store = (
      table === 'settings'
        ? settings
        : table === 'settings_history'
          ? history
          : table === 'notification_templates'
            ? templates
            : audits
    ) as Array<Record<string, unknown>>;

    const match = () => store.filter((r) => filters.every((f) => f(r)));
    const chain: Record<string, unknown> = {
      where: (obj: Record<string, unknown>) => {
        filters.push((r) => Object.entries(obj).every(([k, v]) => r[k] === v));
        return chain;
      },
      whereIn: (col: string, vals: readonly unknown[]) => {
        const s = new Set(vals);
        filters.push((r) => s.has(r[col]));
        return chain;
      },
      first: () => Promise.resolve(match()[0] ?? undefined),
      update: (patch: Record<string, unknown>) => {
        for (const r of match()) Object.assign(r, patch);
        return Promise.resolve(match().length);
      },
      insert: (payload: Record<string, unknown>) => {
        store.push({ id: store.length + 1, ...payload });
        return Promise.resolve([store.length]);
      },
      then: (res: (v: unknown) => void) => res(match()),
    };
    return chain;
  }) as unknown as Knex.Transaction & { fn: { now: () => string } };

  trxFn.raw = (async (_sql: string, bindings?: unknown[]) => {
    const key = `${String(bindings?.[0])}:${String(bindings?.[1])}`;
    const next = (seqMap.get(key) ?? 0) + 1;
    seqMap.set(key, next);
    return { rows: [{ current_value: next }] };
  }) as unknown as Knex.Raw;
  trxFn.fn = { now: () => '2026-12-21T00:00:00Z' };

  return { trx: trxFn, settings, history, audits, templates };
}

describe('settings.service encryption, RBAC, confirmation, templates, and sequences', () => {
  it('round-trips AES-256-GCM encryption and honors .env overrides (BR-8 / BR-18)', () => {
    const cipher = encryptSecret('smtp-live-password');
    expect(cipher.startsWith('enc:v1:')).toBe(true);
    expect(decryptSecret(cipher)).toBe('smtp-live-password');

    const envRes = resolveSettingWithEnvOverride('integrations.smtp_host', 'db-host', {
      SMTP_HOST: 'env-host',
    });
    expect(envRes).toEqual({ value: 'env-host', overridden_by_env: true });
  });

  it('requires confirmed: true for critical settings, blocks Accountant edits, and encrypts secrets', async () => {
    const mock = createSettingsMockTrx();
    const superAdmin = { id: 1, role: 'super_admin' };

    await expect(
      updateCategorySettingsTransactional(
        { category: 'tax', user: { id: 20, role: 'accountant' }, input: { settings: { 'tax.gst_rate_percent': 20 } } },
        mock.trx,
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);

    await expect(
      updateCategorySettingsTransactional(
        { category: 'tax', user: superAdmin, input: { settings: { 'tax.gst_rate_percent': 20 }, confirmed: false } },
        mock.trx,
      ),
    ).rejects.toBeInstanceOf(BadRequestError);

    let invalidated = '';
    await updateCategorySettingsTransactional(
      {
        category: 'tax',
        user: superAdmin,
        input: { settings: { 'tax.gst_rate_percent': 20 }, confirmed: true },
        onInvalidateCache: (cat) => {
          invalidated = cat;
        },
      },
      mock.trx,
    );
    expect(invalidated).toBe('tax');
    expect(mock.history).toHaveLength(1);
    expect(mock.audits).toHaveLength(1);

    await updateCategorySettingsTransactional(
      {
        category: 'integrations',
        user: superAdmin,
        input: { settings: { 'integrations.smtp_password': 'plain-secret' } },
      },
      mock.trx,
    );
    const storedSecret = JSON.parse(mock.settings[1]!.value) as string;
    expect(decryptSecret(storedSecret)).toBe('plain-secret');

    const exported = exportSettingsPayload({ 'integrations.smtp_password': storedSecret }, 'Super Admin');
    expect(exported.settings.integrations?.['integrations.smtp_password']).toBe(ENCRYPTED_PLACEHOLDER);
  });

  it('locks system OTP templates, validates variables, and generates yearly sequences', async () => {
    const mock = createSettingsMockTrx();
    const superAdmin = { id: 1, role: 'super_admin' };

    await expect(
      updateNotificationTemplateTransactional(
        { template_id: 19, user: superAdmin, input: { body: 'Hack OTP {{otp}}' } },
        mock.trx,
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);

    await expect(
      updateNotificationTemplateTransactional(
        { template_id: 1, user: superAdmin, input: { body: 'Bad {{unknown_var}}' } },
        mock.trx,
      ),
    ).rejects.toBeInstanceOf(ValidationError);

    const b1 = await nextSequenceCodeTransactional(
      { entity_type: 'booking', prefix: 'BOOK', yearly_reset: true, year: 2026, pad_length: 4 },
      mock.trx,
    );
    const b2 = await nextSequenceCodeTransactional(
      { entity_type: 'booking', prefix: 'BOOK', yearly_reset: true, year: 2027, pad_length: 4 },
      mock.trx,
    );
    expect(b1.code).toBe('BOOK-2026-0001');
    expect(b2.code).toBe('BOOK-2027-0001'); // Yearly reset!
  });
});
