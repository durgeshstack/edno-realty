import { Resend } from 'resend';
import { env } from '../../config/env.js';
import { db } from '../database/index.js';
import { logger } from '../logger/index.js';
import { enqueueJob } from '../queue/index.js';

export const EMAIL_JOB_TYPE = 'email.send';

export function getAppBaseUrl(): string {
  const first = env.CORS_ORIGIN.split(',')[0]?.trim() || 'http://localhost:3000';
  return first.replace(/\/$/, '');
}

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

  staffInvite(params: {
    name: string;
    role:
      | 'city_admin'
      | 'accountant'
      | 'marketing'
      | 'call_center_manager'
      | 'call_center_executive'
      | 'sales_manager'
      | 'sales_executive';
    inviteUrl: string;
    loginUrl: string;
    expiresHours: number;
    cityName?: string | null;
    isResend?: boolean;
  }): Omit<EmailMessage, 'to'> {
    const roleLabelMap: Record<typeof params.role, string> = {
      city_admin: 'City Admin',
      accountant: 'Accountant',
      marketing: 'Marketing',
      call_center_manager: 'Call Center Manager',
      call_center_executive: 'Call Center Executive',
      sales_manager: 'Sales Manager',
      sales_executive: 'Sales Executive',
    };
    const roleLabel = roleLabelMap[params.role];
    const safeName = escapeHtml(params.name);
    const safeInviteUrl = escapeHtml(params.inviteUrl);
    const safeLoginUrl = escapeHtml(params.loginUrl);
    const safeCityLine = params.cityName
      ? `<p><strong>Assigned City:</strong> ${escapeHtml(params.cityName)}</p>`
      : '';
    const cityText = params.cityName ? `Assigned City: ${params.cityName}\n` : '';
    const prefix = params.isResend ? 'Reminder: ' : '';
    const body = `
      <h2 style="margin:0 0 12px;">You are invited as ${escapeHtml(roleLabel)}</h2>
      <p>Hi ${safeName},</p>
      <p>Your <strong>${escapeHtml(roleLabel)}</strong> account has been created on ${escapeHtml(env.APP_NAME)}.</p>
      ${safeCityLine}
      <p>Please set your password using the button below to activate your account:</p>
      <p style="margin:24px 0;">
        <a href="${safeInviteUrl}" style="background:#18181b;color:#ffffff;padding:10px 20px;border-radius:6px;text-decoration:none;display:inline-block;">Accept Invite &amp; Set Password</a>
      </p>
      <p style="font-size:13px;"><strong>Login URL:</strong> <a href="${safeLoginUrl}">${safeLoginUrl}</a></p>
      <p style="color:#71717a;font-size:12px;">This invite link expires in ${params.expiresHours} hours. If the button does not work, copy and paste this URL:<br/>${safeInviteUrl}</p>
    `;
    return {
      subject: `${prefix}You're invited to ${env.APP_NAME} as ${roleLabel}`,
      html: renderEmailLayout(`Invitation — ${roleLabel}`, body),
      text: `Hi ${params.name},\n\nYour ${roleLabel} account on ${env.APP_NAME} is ready.\n${cityText}Set your password: ${params.inviteUrl}\nLogin URL: ${params.loginUrl}\n\nThis link expires in ${params.expiresHours} hours.\n`,
      templateName: `${params.role}_invite`,
    };
  },

  builderInvite(params: {
    name: string;
    builderCode: string;
    loginEmail: string;
    inviteUrl: string;
    loginUrl: string;
    expiresHours: number;
    isResend?: boolean;
  }): Omit<EmailMessage, 'to'> {
    const safeName = escapeHtml(params.name);
    const safeCode = escapeHtml(params.builderCode);
    const safeEmail = escapeHtml(params.loginEmail);
    const safeInviteUrl = escapeHtml(params.inviteUrl);
    const safeLoginUrl = escapeHtml(params.loginUrl);
    const prefix = params.isResend ? 'Reminder: ' : '';
    const body = `
      <h2 style="margin:0 0 12px;">Welcome to ${escapeHtml(env.APP_NAME)}</h2>
      <p>Hi ${safeName},</p>
      <p>Your builder account (<strong>${safeCode}</strong>) has been onboarded on ${escapeHtml(env.APP_NAME)}.</p>
      <p><strong>Login Email:</strong> ${safeEmail}</p>
      <p>Click below to set your password and complete onboarding:</p>
      <p style="margin:24px 0;">
        <a href="${safeInviteUrl}" style="background:#18181b;color:#ffffff;padding:10px 20px;border-radius:6px;text-decoration:none;display:inline-block;">Complete Builder Setup</a>
      </p>
      <p style="font-size:13px;"><strong>Login URL:</strong> <a href="${safeLoginUrl}">${safeLoginUrl}</a></p>
      <p style="color:#71717a;font-size:12px;">This invite link expires in ${params.expiresHours} hours.</p>
    `;
    return {
      subject: `${prefix}Builder Portal Invite — ${params.name} (${params.builderCode})`,
      html: renderEmailLayout('Builder Portal Invitation', body),
      text: `Hi ${params.name},\n\nYour builder account (${params.builderCode}) has been onboarded on ${env.APP_NAME}.\nLogin Email: ${params.loginEmail}\nSet up your account: ${params.inviteUrl}\nLogin URL: ${params.loginUrl}\n\nThis link expires in ${params.expiresHours} hours.\n`,
      templateName: 'builder_invite',
    };
  },

  partnerApproved(params: {
    name: string;
    partnerCode: string;
    referralCode: string;
    setupUrl: string;
    loginUrl: string;
    isResend?: boolean;
  }): Omit<EmailMessage, 'to'> {
    const safeName = escapeHtml(params.name);
    const safeCode = escapeHtml(params.partnerCode);
    const safeReferral = escapeHtml(params.referralCode);
    const safeSetupUrl = escapeHtml(params.setupUrl);
    const safeLoginUrl = escapeHtml(params.loginUrl);
    const prefix = params.isResend ? 'Reminder: ' : '';
    const body = `
      <h2 style="margin:0 0 12px;">Your Partner Account is Approved</h2>
      <p>Hi ${safeName},</p>
      <p>Congratulations! Your partner account on ${escapeHtml(env.APP_NAME)} is ready.</p>
      <p><strong>Partner Code:</strong> ${safeCode}<br/><strong>Referral Code:</strong> ${safeReferral}</p>
      <p>Click below to set your password and access the Partner Portal:</p>
      <p style="margin:24px 0;">
        <a href="${safeSetupUrl}" style="background:#18181b;color:#ffffff;padding:10px 20px;border-radius:6px;text-decoration:none;display:inline-block;">Set Your Password</a>
      </p>
      <p style="font-size:13px;"><strong>Login URL:</strong> <a href="${safeLoginUrl}">${safeLoginUrl}</a></p>
      <p style="color:#71717a;font-size:12px;">This setup link can be used once to activate your account.</p>
    `;
    return {
      subject: `${prefix}Partner Account Approved — ${params.partnerCode} | ${env.APP_NAME}`,
      html: renderEmailLayout('Partner Account Approved', body),
      text: `Hi ${params.name},\n\nYour partner account on ${env.APP_NAME} is approved.\nPartner Code: ${params.partnerCode}\nReferral Code: ${params.referralCode}\nSet your password: ${params.setupUrl}\nLogin URL: ${params.loginUrl}\n`,
      templateName: 'partner_approved',
    };
  },

  partnerRejected(params: { name: string; reason: string }): Omit<EmailMessage, 'to'> {
    const safeName = escapeHtml(params.name);
    const safeReason = escapeHtml(params.reason);
    const body = `
      <h2 style="margin:0 0 12px;">Partner Registration Update</h2>
      <p>Hi ${safeName},</p>
      <p>Thank you for applying to join ${escapeHtml(env.APP_NAME)}. After reviewing your application, we are unable to approve it at this time.</p>
      <p><strong>Reason:</strong> ${safeReason}</p>
      <p style="color:#71717a;font-size:12px;">You may contact our support team if you have questions or wish to reapply with updated details.</p>
    `;
    return {
      subject: `Partner Registration Update — ${env.APP_NAME}`,
      html: renderEmailLayout('Partner Registration Update', body),
      text: `Hi ${params.name},\n\nYour partner registration on ${env.APP_NAME} was not approved at this time.\nReason: ${params.reason}\n`,
      templateName: 'partner_rejected',
    };
  },

  projectStatusUpdate(params: {
    builderName: string;
    projectName: string;
    projectCode: string;
    status: 'approved' | 'rejected' | 'unpublished';
    reason?: string;
  }): Omit<EmailMessage, 'to'> {
    const label =
      params.status === 'approved'
        ? 'Approved & Published'
        : params.status === 'rejected'
          ? 'Rejected'
          : 'Unpublished';
    const safeBuilder = escapeHtml(params.builderName);
    const safeProject = escapeHtml(params.projectName);
    const safeCode = escapeHtml(params.projectCode);
    const reasonHtml = params.reason
      ? `<p><strong>Reason:</strong> ${escapeHtml(params.reason)}</p>`
      : '';
    const reasonText = params.reason ? `Reason: ${params.reason}\n` : '';
    const body = `
      <h2 style="margin:0 0 12px;">Project ${escapeHtml(label)}</h2>
      <p>Hi ${safeBuilder},</p>
      <p>Your project <strong>${safeProject}</strong> (${safeCode}) has been marked as <strong>${escapeHtml(label)}</strong>.</p>
      ${reasonHtml}
    `;
    return {
      subject: `Project ${label}: ${params.projectName} (${params.projectCode})`,
      html: renderEmailLayout(`Project ${label}`, body),
      text: `Hi ${params.builderName},\n\nYour project ${params.projectName} (${params.projectCode}) is now ${label}.\n${reasonText}`,
      templateName: `project_${params.status}`,
    };
  },

  customerVerificationOtp(params: {
    name: string;
    code: string;
    projectName: string;
    flowLabel: 'property enquiry' | 'site visit request';
    expiresMinutes: number;
  }): Omit<EmailMessage, 'to'> {
    const safeName = escapeHtml(params.name);
    const safeProject = escapeHtml(params.projectName);
    const safeCode = escapeHtml(params.code);
    const body = `
      <h2 style="margin:0 0 12px;">Verify your ${params.flowLabel}</h2>
      <p>Hi ${safeName},</p>
      <p>Use the one-time verification code below to confirm your ${params.flowLabel} for <strong>${safeProject}</strong>:</p>
      <div style="margin:20px 0;padding:16px 20px;background:#f4f4f5;border-radius:10px;text-align:center;font-size:28px;font-weight:700;letter-spacing:8px;font-family:monospace;">
        ${safeCode}
      </div>
      <p style="font-size:13px;color:#52525b;">This code expires in ${params.expiresMinutes} minutes. If you did not submit this request, please ignore this email.</p>
    `;
    return {
      subject: `${params.code} is your EDNO Realty verification code`,
      html: renderEmailLayout('Verify Your Email', body),
      text: `Hi ${params.name},\n\nYour EDNO Realty verification code for ${params.projectName} (${params.flowLabel}) is: ${params.code}\n\nThis code expires in ${params.expiresMinutes} minutes.`,
      templateName: 'customer_verification_otp',
    };
  },

  bookingUpdate(params: {
    recipientName: string;
    bookingCode: string;
    projectName: string;
    event: 'created' | 'confirmed' | 'rejected' | 'cancelled';
    reason?: string;
  }): Omit<EmailMessage, 'to'> {
    const titles: Record<typeof params.event, string> = {
      created: 'New Booking Pending Confirmation',
      confirmed: 'Booking Confirmed',
      rejected: 'Booking Rejected',
      cancelled: 'Booking Cancelled',
    };
    const title = titles[params.event];
    const safeName = escapeHtml(params.recipientName);
    const safeCode = escapeHtml(params.bookingCode);
    const safeProject = escapeHtml(params.projectName);
    const reasonHtml = params.reason
      ? `<p><strong>Reason:</strong> ${escapeHtml(params.reason)}</p>`
      : '';
    const reasonText = params.reason ? `Reason: ${params.reason}\n` : '';
    const body = `
      <h2 style="margin:0 0 12px;">${escapeHtml(title)}</h2>
      <p>Hi ${safeName},</p>
      <p>Booking <strong>${safeCode}</strong> for project <strong>${safeProject}</strong>: ${escapeHtml(title)}.</p>
      ${reasonHtml}
    `;
    return {
      subject: `${title}: ${params.bookingCode} — ${params.projectName}`,
      html: renderEmailLayout(title, body),
      text: `Hi ${params.recipientName},\n\nBooking ${params.bookingCode} for ${params.projectName}: ${title}.\n${reasonText}`,
      templateName: `booking_${params.event}`,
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
  async queueEmail(message: EmailMessage): Promise<{ logId: number; jobId: string }> {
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
      .returning<{ id: string | number }[]>('id');

    const logId = Number(log?.id);
    const job = await enqueueJob(EMAIL_JOB_TYPE, {
      logId,
      to: message.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
    });

    return { logId, jobId: job.id };
  }

  /**
   * Queues an email without throwing if queueing fails, so committed entity mutations stay successful.
   */
  async queueEmailSafe(message: EmailMessage): Promise<void> {
    try {
      await this.queueEmail(message);
    } catch (error) {
      logger.error(
        { err: error, to: message.to, templateName: message.templateName },
        'Failed to queue transactional email',
      );
    }
  }

  /**
   * Sends an email immediately via Resend (intended for use by the queue worker).
   */
  async sendNow(payload: {
    logId?: number | string;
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
