import { kv } from 'sdk';

export default async function configureBridge(input) {
  const { url, secret } = input ?? {};
  if (
    typeof url !== 'string' ||
    !/^https:\/\/[a-zA-Z0-9.-]+\.execute-api\.[a-z0-9-]+\.amazonaws\.com\/[a-zA-Z0-9_-]+\/player$/.test(url) ||
    typeof secret !== 'string' ||
    !/^[a-f0-9]{64}$/.test(secret)
  ) {
    throw new Error('Expected the PlayerApiUrl and a 32-byte lowercase hex secret');
  }
  await kv.set('player:bridge', { url, secret });
  return { configured: true };
}
