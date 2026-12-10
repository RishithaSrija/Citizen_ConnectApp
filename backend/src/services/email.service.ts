import { env } from '../config/env';
import { logger } from '../utils/logger';

export class EmailService {
  static async sendNotification(input: { notificationId: string; eventKey: string | null; to: string; title: string; message: string }) {
    if (!env.resendApiKey || !env.emailFrom) throw new Error('Email delivery is not configured.');
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.resendApiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `citizen-connect-notification-${input.eventKey || input.notificationId}`,
      },
      body: JSON.stringify({
        from: env.emailFrom,
        to: [input.to],
        subject: input.title,
        text: `${input.message}\n\nSign in to Citizen Connect to review the details.`,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      logger.warn('Notification email provider returned an error.', { status: response.status, notificationId: input.notificationId });
      throw new Error(`Email provider returned ${response.status}.`);
    }
  }
}
