import { afterEach, describe, expect, it, vi } from 'vitest';

import { getTenraiAnimePoster } from './tenrai-client';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('getTenraiAnimePoster', () => {
  it('reads the large JPG for the requested MAL ID', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          images: {
            jpg: { large_image_url: 'https://example.org/large.jpg', image_url: 'https://example.org/small.jpg' },
          },
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);
    expect(await getTenraiAnimePoster(53833)).toBe('https://example.org/large.jpg');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.tenrai.org/v1/anime/53833',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it('returns no poster on an HTTP error or missing images', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ data: {} }) });
    vi.stubGlobal('fetch', fetchMock);
    expect(await getTenraiAnimePoster(53833)).toBeUndefined();
    expect(await getTenraiAnimePoster(53833)).toBeUndefined();
  });

  it('aborts a slow request and returns no poster', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, options: { signal: AbortSignal }) =>
          new Promise((_resolve, reject) =>
            options.signal.addEventListener('abort', () => reject(new Error('aborted'))),
          ),
      ),
    );
    const result = getTenraiAnimePoster(53833);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await result).toBeUndefined();
  });
});
