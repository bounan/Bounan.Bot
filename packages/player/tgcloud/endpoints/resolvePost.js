import { EndpointError } from 'sdk';

import { callBot } from '../lib/bridge.js';
import { parsePostReference } from '../lib/post.js';

export default async function resolvePost(input, ctx) {
  await callBot({ operation: 'access' }, ctx);
  try {
    return parsePostReference(input?.link);
  } catch {
    throw new EndpointError('Expected a public Telegram post link', { code: 'INVALID_POST' });
  }
}
