import { describe, expect, it } from 'vitest';

import { parsePostReference } from '../tgcloud/lib/post.js';

describe('parsePostReference', () => {
  it('normalizes a public post', () => {
    expect(parsePostReference('https://t.me/Test_Group/123')).toEqual({
      post: 'test_group/123',
      url: 'https://t.me/test_group/123',
    });
  });

  it('preserves forum topic navigation while embedding the message ID', () => {
    expect(parsePostReference('https://t.me/test_group/12/123?single')).toEqual({
      post: 'test_group/123',
      url: 'https://t.me/test_group/12/123',
    });
  });

  it('supports a Mini App start parameter', () => {
    expect(parsePostReference('p_test_group_123')).toEqual({
      post: 'test_group/123',
      url: 'https://t.me/test_group/123',
    });
  });

  it('accepts a public preview link', () => {
    expect(parsePostReference('https://t.me/s/test_group/123').post).toBe('test_group/123');
  });

  it.each([
    'https://t.me/c/123456/123',
    'https://t.me/+invite',
    'http://t.me/test_group/123',
    'https://t.me.evil.example/test_group/123',
    'https://t.me/test_group/0',
    'https://t.me/test_group/2147483648',
    'https://t.me/test_group/123#fragment',
    'https://t.me/test_group/123/456/789',
    'javascript:alert(1)',
    null,
  ])('rejects invalid or private references: %s', (input) => {
    expect(() => parsePostReference(input)).toThrow();
  });
});
