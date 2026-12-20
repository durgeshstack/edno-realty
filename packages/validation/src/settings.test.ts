import { describe, expect, it } from 'vitest';
import {
  testEmailIntegrationSchema,
  updateCategorySettingsSchema,
  updateNotificationTemplateSchema,
} from './settings.js';

describe('Settings Zod schemas', () => {
  it('validates category settings, template updates, and test email payload', () => {
    expect(
      updateCategorySettingsSchema.safeParse({
        settings: { 'tax.gst_rate_percent': 18 },
        confirmed: true,
      }).success,
    ).toBe(true);

    expect(
      updateNotificationTemplateSchema.safeParse({ body: 'hi' }).success,
    ).toBe(false);

    expect(
      testEmailIntegrationSchema.safeParse({ to_email: 'not-an-email' }).success,
    ).toBe(false);
    expect(
      testEmailIntegrationSchema.safeParse({ to_email: 'test@ednorealty.com' }).success,
    ).toBe(true);
  });
});
