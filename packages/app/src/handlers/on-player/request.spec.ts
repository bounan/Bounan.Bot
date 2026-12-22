import { describe, expect, it } from 'vitest';

import { parsePlayerRequest, parseRelayUpdate } from './request';

describe('player request contract', () => {
  it('accepts access and search requests', () => {
    expect(parsePlayerRequest({ operation: 'access', userId: 1 })).toEqual({ operation: 'access', userId: 1 });
    expect(parsePlayerRequest({ operation: 'search', userId: 1, query: ' anime ' })).toEqual({
      operation: 'search',
      userId: 1,
      query: 'anime',
    });
  });

  it('accepts catalog requests and strips unexpected fields', () => {
    const key = { userId: 1, myAnimeListId: 42, dub: 'Dub' };
    expect(parsePlayerRequest({ ...key, operation: 'dubs' })).toEqual({
      userId: 1,
      myAnimeListId: 42,
      operation: 'dubs',
    });
    expect(parsePlayerRequest({ ...key, operation: 'episodes', after: 12, secret: 'ignored' })).toEqual({
      ...key,
      operation: 'episodes',
      after: 12,
    });
    expect(parsePlayerRequest({ ...key, operation: 'episode', episode: 2 })).toEqual({
      ...key,
      operation: 'episode',
      episode: 2,
    });
  });

  it.each([
    null,
    { operation: 'access', userId: '1' },
    { operation: 'search', userId: 1, query: ' ' },
    { operation: 'dubs', userId: 1, myAnimeListId: 0 },
    { operation: 'episodes', userId: 1, myAnimeListId: 42, dub: 'Dub', after: -1 },
    { operation: 'episode', userId: 1, myAnimeListId: 42, dub: 'Dub', episode: 1.5 },
    { operation: 'download', userId: 1, myAnimeListId: 42, dub: 'Dub', episode: 1 },
  ])('rejects invalid or mutating input: %j', (input) => {
    expect(() => parsePlayerRequest(input)).toThrow();
  });

  it('accepts only update types the Bot currently handles', () => {
    const message = { update_id: 1, message: { text: '/start' } };
    expect(parseRelayUpdate(message)).toEqual(message);
    expect(() => parseRelayUpdate({ update_id: 1, edited_message: {} })).toThrow();
    expect(() => parseRelayUpdate({ update_id: 1, message: {}, inline_query: {} })).toThrow();
    expect(() => parseRelayUpdate(null)).toThrow();
  });
});
