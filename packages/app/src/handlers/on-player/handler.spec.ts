import type { APIGatewayProxyEvent } from 'aws-lambda';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { handler } from './handler';

const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  getUser: vi.fn(),
  search: vi.fn(),
  invoke: vi.fn(),
}));

vi.mock('./auth', () => ({ isValidPlayerToken: mocks.authorize }));
vi.mock('../../config/config', () => ({
  config: { value: { database: { usersTableName: 'users' }, telegram: { publisherGroupName: 'publisher' } } },
}));
vi.mock('../../shared/database/repository', () => ({ docClient: { send: mocks.getUser } }));
vi.mock('../../api-clients/cached-shikimori-client', () => ({ searchAnime: mocks.search }));
vi.mock('@aws-sdk/client-lambda', () => ({
  LambdaClient: class {
    send = mocks.invoke;
  },
  InvokeCommand: class {},
}));

const event = (body: unknown): APIGatewayProxyEvent =>
  ({ headers: { Authorization: 'Bearer token' }, body: JSON.stringify(body) }) as unknown as APIGatewayProxyEvent;

beforeEach(() => {
  vi.resetAllMocks();
  mocks.authorize.mockResolvedValue(true);
  mocks.getUser.mockResolvedValue({ Item: { status: 0 } });
});
afterEach(() => vi.unstubAllEnvs());

describe('player API', () => {
  it('rejects unauthorized requests before accessing user data', async () => {
    mocks.authorize.mockResolvedValue(false);
    expect((await handler(event({ operation: 'access', userId: 1 }))).statusCode).toBe(401);
    expect(mocks.getUser).not.toHaveBeenCalled();
  });

  it('rejects suspended users before searching', async () => {
    mocks.getUser.mockResolvedValue({ Item: { status: 2 } });
    expect((await handler(event({ operation: 'search', userId: 1, query: 'anime' }))).statusCode).toBe(403);
    expect(mocks.search).not.toHaveBeenCalled();
  });

  it('returns display metadata for an active user', async () => {
    mocks.search.mockResolvedValue([{ id: '42', name: 'Anime', russian: 'Title', airedOn: { year: 2024 } }]);
    const result = await handler(event({ operation: 'search', userId: 1, query: 'anime' }));
    expect(result.statusCode).toBe(200);
    expect(JSON.parse(result.body)).toEqual({ titles: [{ id: 42, title: 'Title', year: 2024 }] });
  });

  it('maps published episodes to public Telegram links', async () => {
    vi.stubEnv('PLAYER_READ_FUNCTION_NAME', 'reader');
    mocks.invoke.mockResolvedValue({ Payload: Buffer.from('{"episodes":[{"episode":2,"threadId":3,"messageId":4}]}') });
    const result = await handler(event({ operation: 'episode', userId: 1, myAnimeListId: 42, dub: 'Dub', episode: 2 }));
    expect(result.statusCode).toBe(200);
    expect(JSON.parse(result.body)).toEqual({
      episodes: [{ episode: 2, post: 'publisher/4', url: 'https://t.me/publisher/3/4' }],
    });
  });
});
