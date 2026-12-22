import { EndpointError } from 'sdk';

import { callBot } from '../lib/bridge.js';

export default function catalog(input, ctx) {
  if (!['search', 'dubs', 'episodes', 'episode'].includes(input?.operation)) {
    throw new EndpointError('Invalid operation', { code: 'INVALID_REQUEST' });
  }
  return callBot(input, ctx);
}
