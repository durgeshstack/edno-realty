import { EMAIL_JOB_TYPE, emailService } from '../core/email/index.js';
import { registerJobProcessor } from '../core/queue/index.js';

interface EmailJobPayload extends Record<string, unknown> {
  logId?: number | string;
  to: string;
  subject: string;
  html: string;
  text: string;
}

export function registerEmailJobProcessor(): void {
  registerJobProcessor<EmailJobPayload>(EMAIL_JOB_TYPE, async (payload) => {
    await emailService.sendNow({
      logId: payload.logId,
      to: payload.to,
      subject: payload.subject,
      html: payload.html,
      text: payload.text,
    });
  });
}
