import { Resend } from 'resend';
import { env } from '../../config/env.js';
import { db } from '../database/index.js';
import { logger } from '../logger/index.js';
import { enqueueJob } from '../queue/index.js';

export const EMAIL_JOB_TYPE = 'email.send';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  templateName?: string;
  metadata?: Record<string, unknown>;
}

export function renderEmailLayout(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#18181b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="background:#ffffff;border-radius:8px;border:1px solid #e4e4e7;overflow:hidden;">
          <tr>
            <td style="padding:24px 32px;border-bottom:1px solid #e4e4e7;">
              <strong style="font-size:16px;">${env.APP_NAME}</strong>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;font-size:14px;line-height:1.6;">
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 32px;background:#fafafa;border-top:1px solid #e4e4e7;font-size:12px;color:#71717a;">
              This is an automated message from ${env.APP_NAME}.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export const emailTemplates = {
  verification(params: { name: string; verifyUrl: string }): Omit<EmailMessage, 'to'> {
    const safeName = escapeHtml(params.name);
    const safeUrl = escapeHtml(params.verifyUrl);
    const body = `
      <h2 style="margin:0 0 12px;">Verify your email address</h2>
      <p>Hi ${safeName},</p>
      <p>Please verify your email address by clicking the link below:</p>
      <p style="margin:24px 0;">
        <a href="${safeUrl}" style="background:#18181b;color:#ffffff;padding:10px 20px;border-radius:6px;text-decoration:none;display:inline-block;">Verify Email</a>
      </p>
      <p style="color:#71717a;font-size:12px;">If you did not create an account, you can safely ignore this email.</p>
    `;
    return {
      subject: `Verify your email - ${env.APP_NAME}`,
      html: renderEmailLayout('Verify your email', body),
      text: `Hi ${params.name},\n\nVerify your email address here: ${params.verifyUrl}\n`,
      templateName: 'email_verification',
    };
  },

  passwordReset(params: { name: string; resetUrl: string }): Omit<EmailMessage, 'to'> {
    const safeName = escapeHtml(params.name);
    const safeUrl = escapeHtml(params.resetUrl);
    const body = `
      <h2 style="margin:0 0 12px;">Reset your password</h2>
      <p>Hi ${safeName},</p>
      <p>We received a request to reset your password. Click below to choose a new one:</p>
      <p style="margin:24px 0;">
        <a href="${safeUrl}" style="background:#18181b;color:#ffffff;padding:10px 20px;border-radius:6px;text-decoration:none;display:inline-block;">Reset Password</a>
      </p>
      <p style="color:#71717a;font-size:12px;">If you did not request a password reset, you can safely ignore this email.</p>
    `;
    return {
      subject: `Reset your password - ${env.APP_NAME}`,
      html: renderEmailLayout('Reset your password', body),
      text: `Hi ${params.name},\n\nReset your password here: ${params.resetUrl}\n`,
      templateName: 'password_reset',
    };
  },

  notification(params: { title: string; message: string }): Omit<EmailMessage, 'to'> {
    const safeTitle = escapeHtml(params.title);
    const safeMessage = escapeHtml(params.message);
    const body = `
      <h2 style="margin:0 0 12px;">${safeTitle}</h2>
      <p>${safeMessage}</p>
    `;
    return {
      subject: params.title,
      html: renderEmailLayout(safeTitle, body),
      text: `${params.title}\n\n${params.message}\n`,
      templateName: 'notification',
    };
  },

  emailChangeOtp(params: { name: string; code: string; expiresMinutes?: number }): Omit<EmailMessage, 'to'> {
    const safeName = escapeHtml(params.name);
    const safeCode = escapeHtml(params.code);
    const expires = params.expiresMinutes ?? 15;
    const body = `
      <h2 style="margin:0 0 12px;">Verify your new email address</h2>
      <p>Hi ${safeName},</p>
      <p>Use the verification code below to confirm your new email address:</p>
      <p style="margin:24px 0;font-size:28px;font-weight:700;letter-spacing:6px;">${safeCode}</p>
      <p style="color:#71717a;font-size:12px;">This code expires in ${expires} minutes. If you did not request this change, you can safely ignore this email.</p>
    `;
    return {
      subject: `Your email verification code - ${env.APP_NAME}`,
      html: renderEmailLayout('Verify your new email address', body),
      text: `Hi ${params.name},\n\nYour email verification code is: ${params.code}\nIt expires in ${expires} minutes.\n`,
      templateName: 'email_change_otp',
    };
  },
};

class EmailService {
  private resend: Resend | null;

  constructor() {
    this.resend =
      env.RESEND_API_KEY && !env.RESEND_API_KEY.startsWith('re_your_')
        ? new Resend(env.RESEND_API_KEY)
        : null;
  }

  /**
   * Queues an email for asynchronous sending via the PostgreSQL job queue.
   */
  async queueEmail(message: EmailMessage): Promise<{ logId: string; jobId: string }> {
    const fromEmail = `${env.EMAIL_FROM_NAME} <${env.EMAIL_FROM}>`;
    const [log] = await db('email_logs')
      .insert({
        to_email: message.to,
        from_email: fromEmail,
        subject: message.subject,
        template_name: message.templateName ?? null,
        status: 'queued',
        provider: 'resend',
        metadata: message.metadata ?? {},
      })
      .returning('id');

    const job = await enqueueJob(EMAIL_JOB_TYPE, {
      logId: log.id,
      to: message.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
    });

    return { logId: log.id, jobId: job.id };
  }

  /**
   * Sends an email immediately via Resend (intended for use by the queue worker).
   */
  async sendNow(payload: {
    logId?: string;
    to: string;
    subject: string;
    html: string;
    text: string;
  }): Promise<void> {
    const from = `${env.EMAIL_FROM_NAME} <${env.EMAIL_FROM}>`;

    if (!this.resend) {
      logger.info(
        { to: payload.to, subject: payload.subject },
        'RESEND_API_KEY not configured; email delivery simulated in non-configured mode',
      );
      if (payload.logId) {
        await db('email_logs').where({ id: payload.logId }).update({
          status: 'sent',
          provider_message_id: 'simulated-local',
          sent_at: new Date(),
          updated_at: new Date(),
        });
      }
      return;
    }

    try {
      const { data, error } = await this.resend.emails.send({
        from,
        to: payload.to,
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
      });

      if (error) {
        throw new Error(error.message);
      }

      if (payload.logId) {
        await db('email_logs')
          .where({ id: payload.logId })
          .update({
            status: 'sent',
            provider_message_id: data?.id ?? null,
            sent_at: new Date(),
            updated_at: new Date(),
          });
      }
    } catch (error) {
      if (payload.logId) {
        await db('email_logs')
          .where({ id: payload.logId })
          .update({
            status: 'failed',
            error_message: error instanceof Error ? error.message : String(error),
            updated_at: new Date(),
          });
      }
      throw error;
    }
  }
}

export const emailService = new EmailService();
