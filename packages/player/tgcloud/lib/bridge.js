import { cache, EndpointError, fetch, kv } from 'sdk';

const readConfig = async () => {
  const config = await kv.get('player:bridge');
  if (
    !config ||
    typeof config.url !== 'string' ||
    !/^https:\/\/[a-zA-Z0-9.-]+\.execute-api\.[a-z0-9-]+\.amazonaws\.com\/[a-zA-Z0-9_-]+\/player$/.test(config.url) ||
    typeof config.secret !== 'string' ||
    !/^[a-f0-9]{64}$/.test(config.secret)
  ) {
    throw new Error('Player bridge is not configured');
  }
  return config;
};

const send = async (body, relay = false) => {
  const { url, secret } = await readConfig();
  const response = await fetch(relay ? url + '/relay' : url, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    if (!relay && response.status === 403) {
      throw new EndpointError('Start the bot with /start first, or contact the owner.', { code: 'FORBIDDEN' });
    }
    if (!relay && response.status === 400) {
      throw new EndpointError('Invalid request', { code: 'INVALID_REQUEST' });
    }
    throw new Error('Bot API request failed: ' + response.status);
  }
  return response.json();
};

export const callBot = async (input, ctx) => {
  const userId = ctx?.initData?.user?.id;
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    throw new EndpointError('Open this Mini App in Telegram', { code: 'UNAUTHORIZED' });
  }
  const count = await cache.incr('player:rate:' + userId, 1, { ttl: 60, create: 0 });
  if (count > 30) {
    throw new EndpointError('Too many requests. Try again shortly.', { code: 'RATE_LIMITED' });
  }

  return send({ ...input, userId });
};

export const forwardUpdate = async (_payload, ctx) => {
  if (!ctx?.update || !Number.isSafeInteger(ctx.update.update_id)) {
    throw new Error('Missing Telegram update');
  }
  await send(ctx.update, true);
};
