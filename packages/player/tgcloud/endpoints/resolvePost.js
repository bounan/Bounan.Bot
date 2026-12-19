import { EndpointError } from 'sdk';

import { parsePostReference } from '../lib/post.js';

export default function resolvePost(input, ctx) {
  if (!Number.isSafeInteger(ctx?.initData?.user?.id) || ctx.initData.user.id <= 0) {
    throw new EndpointError('Open this Mini App in Telegram', { code: 'UNAUTHORIZED' });
  }

  try {
    return parsePostReference(input?.link);
  } catch {
    throw new EndpointError('Expected a public Telegram post link', { code: 'INVALID_POST' });
  }
}
