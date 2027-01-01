import { db } from '../database/index.js';
import { emailService } from '../email/index.js';
import { logger } from '../logger/index.js';
import { sendWhatsAppMessage } from '../whatsapp/index.js';

export type NotificationChannel = 'in_app' | 'email' | 'whatsapp' | 'sms';
export type NotificationRecipientType = 'user' | 'builder' | 'partner' | 'customer';

export const NOTIFICATION_JOB_TYPE = 'notification.dispatch';

export interface NotificationDispatchPayload {
  recipientType: NotificationRecipientType;
  recipientId: number;
  type: string;
  title: string;
  message: string;
  email?: string | null;
  phone?: string | null;
  emailHtml?: string | null;
  referenceType?: string;
  referenceId?: number;
  link?: string;
  channels?: NotificationChannel[];
  data?: Record<string, unknown>;
}

export interface NotificationChannelProvider {
  readonly channel: NotificationChannel;
  send(payload: NotificationDispatchPayload): Promise<void>;
}

class InAppNotificationChannel implements NotificationChannelProvider {
  readonly channel: NotificationChannel = 'in_app';

  async send(payload: NotificationDispatchPayload): Promise<void> {
    const metadata: Record<string, unknown> = {
      ...(payload.data ?? {}),
      ...(payload.link ? { link: payload.link } : {}),
    };

    await db('notifications').insert({
      user_id: payload.recipientType === 'user' ? payload.recipientId : null,
      recipient_type: payload.recipientType,
      recipient_id: payload.recipientId,
      channel: 'in_app',
      type: payload.type,
      title: payload.title,
      message: payload.message,
      reference_type: payload.referenceType ?? null,
      reference_id: payload.referenceId ?? null,
      data: JSON.stringify(metadata),
    });
  }
}

class EmailNotificationChannel implements NotificationChannelProvider {
  readonly channel: NotificationChannel = 'email';

  async send(payload: NotificationDispatchPayload): Promise<void> {
    if (!payload.email) {
      logger.debug({ type: payload.type, recipientType: payload.recipientType, recipientId: payload.recipientId }, 'Skipping email notification: no email address');
      return;
    }
    const html =
      payload.emailHtml ??
      `<div style="font-family:system-ui,sans-serif;line-height:1.5;color:#0f172a">
        <h2 style="margin:0 0 8px">${payload.title}</h2>
        <p style="margin:0 0 12px">${payload.message}</p>
        ${payload.link ? `<p style="margin:0"><a href="${payload.link}" style="color:#b4873e;font-weight:600">View Details →</a></p>` : ''}
      </div>`;

    await emailService.queueEmailSafe({
      to: payload.email,
      subject: payload.title,
      text: payload.link ? `${payload.message}\n\nView: ${payload.link}` : payload.message,
      html,
      metadata: {
        type: payload.type,
        recipientType: payload.recipientType,
        recipientId: payload.recipientId,
        referenceType: payload.referenceType,
        referenceId: payload.referenceId,
      },
    });
  }
}

class WhatsAppNotificationChannel implements NotificationChannelProvider {
  readonly channel: NotificationChannel = 'whatsapp';

  async send(payload: NotificationDispatchPayload): Promise<void> {
    if (!payload.phone) return;
    await sendWhatsAppMessage({
      to: payload.phone,
      message: payload.link ? `${payload.title}\n${payload.message}\n${payload.link}` : `${payload.title}\n${payload.message}`,
    });
  }
}

class SmsNotificationChannel implements NotificationChannelProvider {
  readonly channel: NotificationChannel = 'sms';

  async send(payload: NotificationDispatchPayload): Promise<void> {
    if (!payload.phone) return;
    // Future-ready SMS provider hook (e.g. MSG91 / Twilio / AWS SNS)
    logger.debug({ type: payload.type, to: payload.phone }, 'SMS channel not configured yet; skipping');
  }
}

class NotificationService {
  private readonly providers = new Map<NotificationChannel, NotificationChannelProvider>();

  constructor() {
    this.registerChannel(new InAppNotificationChannel());
    this.registerChannel(new EmailNotificationChannel());
    this.registerChannel(new WhatsAppNotificationChannel());
    this.registerChannel(new SmsNotificationChannel());
  }

  registerChannel(provider: NotificationChannelProvider): void {
    this.providers.set(provider.channel, provider);
  }

  async sendNow(payload: NotificationDispatchPayload): Promise<void> {
    const channels = payload.channels && payload.channels.length > 0 ? payload.channels : (['in_app'] as NotificationChannel[]);

    for (const ch of channels) {
      const provider = this.providers.get(ch);
      if (!provider) {
        logger.debug({ channel: ch, type: payload.type }, 'Notification channel provider not registered yet; skipping');
        continue;
      }
      await provider.send(payload);
    }
  }

  /**
   * Non-blocking background dispatch. Schedules execution after the current I/O tick
   * so the primary API request completes immediately even if notification delivery is slow or fails.
   */
  dispatchAsync(payload: NotificationDispatchPayload): void {
    setImmediate(() => {
      void this.sendNow(payload).catch((err) => {
        logger.error(
          { err, type: payload.type, recipientType: payload.recipientType, recipientId: payload.recipientId },
          'Background notification dispatch failed',
        );
      });
    });
  }

  /**
   * Non-blocking batch dispatch for project submission -> notifies all active Super Admins.
   */
  dispatchProjectSubmittedAsync(input: {
    projectId: number;
    projectCode: string;
    projectName: string;
    builderName: string;
  }): void {
    setImmediate(() => {
      void (async () => {
        const admins = await db('users as u')
          .join('roles as r', 'r.id', 'u.role_id')
          .where('r.slug', 'super_admin')
          .where('u.status', 'active')
          .whereNull('u.deleted_at')
          .select('u.id');

        for (const admin of admins as Array<{ id: number | string }>) {
          await this.sendNow({
            recipientType: 'user',
            recipientId: Number(admin.id),
            type: 'project_submitted',
            title: `Project Submitted: ${input.projectName}`,
            message: `${input.builderName} submitted ${input.projectCode} (${input.projectName}) for approval.`,
            referenceType: 'project',
            referenceId: input.projectId,
            link: '/super-admin/projects',
            channels: ['in_app'],
            data: {
              project_id: input.projectId,
              project_code: input.projectCode,
              builder_name: input.builderName,
            },
          });
        }
      })().catch((err) => {
        logger.error({ err, projectId: input.projectId }, 'Failed to dispatch project_submitted notifications');
      });
    });
  }

  /**
   * Non-blocking dispatch for project approval/rejection -> notifies the project's Builder.
   */
  dispatchProjectReviewedAsync(input: {
    projectId: number;
    projectCode: string;
    projectName: string;
    builderId: number;
    decision: 'approved' | 'rejected';
    reason?: string | null;
  }): void {
    const isApproved = input.decision === 'approved';
    this.dispatchAsync({
      recipientType: 'builder',
      recipientId: input.builderId,
      type: isApproved ? 'project_approved' : 'project_rejected',
      title: isApproved
        ? `Project Approved: ${input.projectName}`
        : `Project Rejected: ${input.projectName}`,
      message: isApproved
        ? `Your project ${input.projectCode} (${input.projectName}) has been approved and published.`
        : `Your project ${input.projectCode} (${input.projectName}) was rejected.${input.reason ? ` Reason: ${input.reason}` : ''}`,
      referenceType: 'project',
      referenceId: input.projectId,
      link: `/builder/projects/${input.projectId}`,
      channels: ['in_app'],
      data: {
        project_id: input.projectId,
        project_code: input.projectCode,
        decision: input.decision,
        reason: input.reason ?? null,
      },
    });
  }
}

export const notificationService = new NotificationService();
