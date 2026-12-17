import crypto from 'crypto';
import config from '../../config';
import { EmailWebhookService } from '../emailWebhook.service';

jest.mock('../../config', () => ({
  __esModule: true,
  default: { email: { webhookSecret: 'test-secret' }, isTest: false },
}));
jest.mock('../../config/database', () => ({
  __esModule: true,
  default: { query: jest.fn() },
}));
jest.mock('../../models/notification-delivery-tracking.model', () => ({
  NotificationDeliveryTrackingModel: { create: jest.fn() },
  DeliveryStatus: {},
}));
jest.mock('../webhook-idempotency.service', () => ({
  WebhookIdempotencyService: { claim: jest.fn() },
}));

describe('EmailWebhookService signature verification', () => {
  it('rejects malformed or wrong-length signatures without throwing', () => {
    expect(EmailWebhookService.verifySendGridSignature('payload', 'abc', '123')).toBe(false);
    expect(EmailWebhookService.verifyMailgunSignature('123', 'token', 'abc')).toBe(false);
  });

  it('fails closed outside test mode when no webhook secret is configured', () => {
    const settings = config as any;
    const originalSecret = settings.email.webhookSecret;
    settings.email.webhookSecret = undefined;
    settings.isTest = false;

    expect(EmailWebhookService.verifySendGridSignature('payload', 'a'.repeat(64), '123')).toBe(false);
    expect(EmailWebhookService.verifyMailgunSignature('123', 'token', 'a'.repeat(64))).toBe(false);

    settings.email.webhookSecret = originalSecret;
  });

  it('validates provider signatures using a timing-safe digest comparison', () => {
    const timestamp = '123';
    const payload = '[{"event":"delivered"}]';
    const sendGridSignature = crypto
      .createHmac('sha256', 'test-secret')
      .update(timestamp + payload)
      .digest('hex');
    const mailgunToken = 'token';
    const mailgunSignature = crypto
      .createHmac('sha256', 'test-secret')
      .update(timestamp + mailgunToken)
      .digest('hex');

    expect(EmailWebhookService.verifySendGridSignature(payload, sendGridSignature, timestamp)).toBe(true);
    expect(EmailWebhookService.verifyMailgunSignature(timestamp, mailgunToken, mailgunSignature)).toBe(true);
  });
});
