import { timingSafeEqual } from 'node:crypto';

import { config, initConfig } from '../../config/config';

let configExpires = 0;

export const isValidPlayerToken = async (token?: string | null): Promise<boolean> => {
  if (!token || !/^Bearer [a-f0-9]{64}$/.test(token)) {
    return false;
  }
  if (Date.now() >= configExpires) {
    await initConfig();
    configExpires = Date.now() + 60_000;
  }
  const expected = config.value.player?.bridgeToken;
  if (!expected || !/^[a-f0-9]{64}$/.test(expected)) {
    throw new Error('Player bridge token is not configured');
  }
  return timingSafeEqual(Buffer.from(token.slice(7)), Buffer.from(expected));
};
