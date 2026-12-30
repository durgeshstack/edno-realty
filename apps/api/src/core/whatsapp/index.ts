import { env } from '../../config/env.js';
import { logger } from '../logger/index.js';

export interface WhatsAppMessage {
  to: string;
  body: string;
  template?: string;
}

export interface WhatsAppSendResult {
  sent: boolean;
  skipped: boolean;
  reason?: string;
}

/**
 * Clean WhatsApp dispatch helper.
 * Gracefully logs and skips if WhatsApp API credentials are not configured yet.
 */
export async function sendWhatsAppSafe(message: WhatsAppMessage): Promise<WhatsAppSendResult> {
  const phone = message.to.replace(/[^\d+]/g, '').trim();
  if (!phone) {
    return { sent: false, skipped: true, reason: 'missing_phone' };
  }

  if (!env.WHATSAPP_API_URL || !env.WHATSAPP_API_TOKEN) {
    logger.info(
      { to: phone, template: message.template ?? 'generic', preview: message.body.slice(0, 120) },
      'WhatsApp credentials not configured; skipping outbound message',
    );
    return { sent: false, skipped: true, reason: 'not_configured' };
  }

  try {
    const response = await fetch(env.WHATSAPP_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.WHATSAPP_API_TOKEN}`,
      },
      body: JSON.stringify({
        from: env.WHATSAPP_FROM_NUMBER || undefined,
        to: phone,
        body: message.body,
        template: message.template,
      }),
    });

    if (!response.ok) {
      logger.warn(
        { status: response.status, to: phone },
        'WhatsApp API returned non-2xx response',
      );
      return { sent: false, skipped: false, reason: `http_${response.status}` };
    }

    return { sent: true, skipped: false };
  } catch (err) {
    logger.warn({ err, to: phone }, 'WhatsApp dispatch failed gracefully');
    return { sent: false, skipped: false, reason: 'network_error' };
  }
}
