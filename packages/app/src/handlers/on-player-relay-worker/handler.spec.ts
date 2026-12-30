import type { SQSEvent } from 'aws-lambda';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { handler } from './handler';

const send = vi.hoisted(() => vi.fn());
vi.mock('@aws-sdk/client-lambda', () => ({
  LambdaClient: class {
    send = send;
  },
  InvokeCommand: class {
    constructor(public input: unknown) {}
  },
}));

const event = (body: unknown): SQSEvent => ({ Records: [{ body: JSON.stringify(body) }] }) as SQSEvent;

beforeEach(() => {
  send.mockReset();
  vi.stubEnv('PLAYER_WEBHOOK_FUNCTION_NAME', 'webhook');
});
afterEach(() => vi.unstubAllEnvs());

describe('player relay worker', () => {
  it('forwards a queued update to the webhook', async () => {
    send.mockResolvedValue({ Payload: Buffer.from('{"statusCode":202}') });
    const update = { update_id: 42, message: { text: '/start' } };
    await handler(event(update));
    expect(send).toHaveBeenCalledWith({
      input: { FunctionName: 'webhook', Payload: JSON.stringify({ body: JSON.stringify(update) }) },
    });
  });

  it('fails the queue delivery when the webhook invocation fails', async () => {
    send.mockResolvedValue({ FunctionError: 'Unhandled' });
    await expect(handler(event({ update_id: 42, message: {} }))).rejects.toThrow('Webhook invocation failed');
  });

  it('rejects invalid updates before invoking the webhook', async () => {
    await expect(handler(event({ update_id: 42, edited_message: {} }))).rejects.toThrow('Invalid update');
    expect(send).not.toHaveBeenCalled();
  });
});
