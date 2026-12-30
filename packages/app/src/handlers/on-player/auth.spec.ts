import { describe, expect, it, vi } from 'vitest';

import { isValidPlayerToken } from './auth';

const send = vi.hoisted(() => vi.fn());
vi.mock('@aws-sdk/client-ssm', () => ({
  SSMClient: class {
    send = send;
  },
  GetParameterCommand: class {},
}));

describe('player bridge authorization', () => {
  it('rejects malformed credentials without loading the secret', async () => {
    expect(await isValidPlayerToken('Bearer invalid')).toBe(false);
    expect(await isValidPlayerToken(undefined)).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });

  it('compares credentials with the configured secret', async () => {
    send.mockResolvedValue({ Parameter: { Value: 'a'.repeat(64) } });
    expect(await isValidPlayerToken(`Bearer ${'a'.repeat(64)}`)).toBe(true);
    expect(await isValidPlayerToken(`Bearer ${'b'.repeat(64)}`)).toBe(false);
    expect(send).toHaveBeenCalledTimes(1);
  });
});
