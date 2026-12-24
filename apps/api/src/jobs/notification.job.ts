import {
  NOTIFICATION_JOB_TYPE,
  notificationService,
  type NotificationDispatchPayload,
} from '../core/notifications/index.js';
import { registerJobProcessor } from '../core/queue/index.js';

export function registerNotificationJobProcessor(): void {
  registerJobProcessor<NotificationDispatchPayload & Record<string, unknown>>(
    NOTIFICATION_JOB_TYPE,
    async (payload) => {
      await notificationService.sendNow(payload);
    },
  );
}
