import { describe, expect, it, vi } from 'vitest';

import { isValidPlayerToken } from './auth';

const initConfig = vi.hoisted(() => vi.fn());
vi.mock('../../config/config', () => ({
  initConfig,
  config: { value: { player: { bridgeToken: 'a'.repeat(64) } } },
}));

describe('player bridge authorization', () => {
  it('rejects malformed credentials without loading configuration', async () => {
    expect(await isValidPlayerToken('Bearer invalid')).toBe(false);
    expect(await isValidPlayerToken(undefined)).toBe(false);
    expect(initConfig).not.toHaveBeenCalled();
  });

  it('compares credentials with the runtime configuration', async () => {
    expect(await isValidPlayerToken(`Bearer ${'a'.repeat(64)}`)).toBe(true);
    expect(await isValidPlayerToken(`Bearer ${'b'.repeat(64)}`)).toBe(false);
    expect(initConfig).toHaveBeenCalledTimes(1);
  });
});
