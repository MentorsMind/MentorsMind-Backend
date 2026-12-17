import { EmailWebhookController } from '../emailWebhook.controller';
import { EmailWebhookService } from '../../services/emailWebhook.service';

jest.mock('../../services/emailWebhook.service', () => ({
  EmailWebhookService: {
    verifySendGridSignature: jest.fn(),
    verifyMailgunSignature: jest.fn(),
    processSendGridEvents: jest.fn(),
    processMailgunEvent: jest.fn(),
  },
}));

const createResponse = () => {
  const res: any = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
};

describe('EmailWebhookController signature requirements', () => {
  beforeEach(() => jest.clearAllMocks());

  it.each([
    ['signature', { 'x-twilio-email-event-webhook-timestamp': '123' }],
    ['timestamp', { 'x-twilio-email-event-webhook-signature': 'a'.repeat(64) }],
  ])('rejects SendGrid events when the %s header is missing', async (_field, headers) => {
    const req: any = { headers, body: [] };
    const res = createResponse();

    await EmailWebhookController.sendgrid(req, res);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(EmailWebhookService.processSendGridEvents).not.toHaveBeenCalled();
  });

  it('rejects SendGrid events with malformed signatures', async () => {
    const req: any = {
      headers: {
        'x-twilio-email-event-webhook-signature': 'malformed',
        'x-twilio-email-event-webhook-timestamp': '123',
      },
      body: [],
    };
    const res = createResponse();
    (EmailWebhookService.verifySendGridSignature as jest.Mock).mockReturnValue(false);

    await EmailWebhookController.sendgrid(req, res);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(EmailWebhookService.processSendGridEvents).not.toHaveBeenCalled();
  });

  it.each(['timestamp', 'token', 'signature'])('rejects Mailgun events when %s is missing', async (field) => {
    const signature: Record<string, string> = { timestamp: '123', token: 'token', signature: 'a'.repeat(64) };
    delete signature[field];
    const req: any = { body: { signature, 'event-data': {} } };
    const res = createResponse();

    await EmailWebhookController.mailgun(req, res);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(EmailWebhookService.processMailgunEvent).not.toHaveBeenCalled();
  });

  it('rejects Mailgun events with malformed signatures', async () => {
    const req: any = {
      body: {
        signature: { timestamp: '123', token: 'token', signature: 'malformed' },
        'event-data': {},
      },
    };
    const res = createResponse();
    (EmailWebhookService.verifyMailgunSignature as jest.Mock).mockReturnValue(false);

    await EmailWebhookController.mailgun(req, res);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(EmailWebhookService.processMailgunEvent).not.toHaveBeenCalled();
  });
});
