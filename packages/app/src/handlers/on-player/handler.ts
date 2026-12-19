import { timingSafeEqual } from 'node:crypto';
import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { GetCommand } from '@aws-sdk/lib-dynamodb';
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';

import { searchAnime } from '../../api-clients/cached-shikimori-client';
import { config, initConfig } from '../../config/config';
import { UserStatus } from '../../shared/database/entities/user-status';
import { docClient } from '../../shared/database/repository';
import { logger } from '../../shared/logger';
import { getRegisteredDubs } from '../library-repository';
import type { PlayerRequest } from './request';
import { parsePlayerRequest, parseRelayUpdate } from './request';

type ReadRequest = { myAnimeListId: number; dub: string; episode?: number; after?: number };
type PublishedEpisode = { episode: number; threadId: number; messageId: number };
type ReadResult = { episodes: PublishedEpisode[]; next?: number };

const ssm = new SSMClient();
const lambda = new LambdaClient();
const decoder = new TextDecoder();
let cachedSecret: { value: string; expires: number } | undefined;

const getSecret = async (): Promise<string> => {
  if (cachedSecret && cachedSecret.expires > Date.now()) {
    return cachedSecret.value;
  }
  const result = await ssm.send(
    new GetParameterCommand({ Name: process.env.PLAYER_SECRET_PARAMETER, WithDecryption: true }),
  );
  const value = result.Parameter?.Value;
  if (!value || !/^[a-f0-9]{64}$/.test(value)) {
    throw new Error('Player bridge secret is not configured');
  }
  cachedSecret = { value, expires: Date.now() + 60_000 };
  return value;
};

const response = (statusCode: number, body: unknown): APIGatewayProxyResult => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(body),
});

const getHeader = (event: APIGatewayProxyEvent, name: string): string | undefined =>
  Object.entries(event.headers ?? {}).find(([key]) => key.toLowerCase() === name)?.[1];

const isAuthorized = async (event: APIGatewayProxyEvent): Promise<boolean> => {
  const token = getHeader(event, 'authorization');
  if (!token || !/^Bearer [a-f0-9]{64}$/.test(token)) {
    return false;
  }
  return timingSafeEqual(Buffer.from(token.slice(7)), Buffer.from(await getSecret()));
};

const isActiveUser = async (userId: number): Promise<boolean> => {
  const result = await docClient.send(
    new GetCommand({
      TableName: config.value.database.usersTableName,
      Key: { userId },
      ProjectionExpression: '#status',
      ExpressionAttributeNames: { '#status': 'status' },
      ConsistentRead: true,
    }),
  );
  return result.Item?.status === UserStatus.ACTIVE;
};

const invoke = async <T>(functionName: string, payload: unknown): Promise<T> => {
  const result = await lambda.send(new InvokeCommand({ FunctionName: functionName, Payload: JSON.stringify(payload) }));
  if (result.FunctionError || !result.Payload) {
    throw new Error('Upstream Lambda invocation failed');
  }
  return JSON.parse(decoder.decode(result.Payload)) as T;
};

const readPublished = async (request: ReadRequest): Promise<ReadResult> => {
  const functionName = process.env.PLAYER_READ_FUNCTION_NAME;
  if (!functionName) {
    throw new Error('Player read function is not configured');
  }
  return invoke<ReadResult>(functionName, request);
};

const execute = async (request: PlayerRequest): Promise<unknown> => {
  if (request.operation === 'access') {
    return { allowed: true };
  }
  if (request.operation === 'search') {
    return {
      titles: (await searchAnime(request.query)).map((title) => ({
        id: Number(title.id),
        title: title.russian || title.name,
        year: title.airedOn?.year,
      })),
    };
  }
  if (request.operation === 'dubs') {
    return { dubs: [...(await getRegisteredDubs(request.myAnimeListId))].sort() };
  }

  const { myAnimeListId, dub } = request;
  const readRequest =
    request.operation === 'episodes'
      ? { myAnimeListId, dub, after: request.after }
      : { myAnimeListId, dub, episode: request.episode };
  const result = await readPublished(readRequest);
  const group = config.value.telegram.publisherGroupName;
  if (!/^[a-zA-Z][a-zA-Z0-9_]{3,31}$/.test(group)) {
    throw new Error('Invalid public publisher group');
  }

  return {
    episodes: result.episodes.map(({ episode, threadId, messageId }) => ({
      episode,
      post: `${group}/${messageId}`,
      url: `https://t.me/${group}/${threadId}/${messageId}`,
    })),
    next: result.next,
  };
};

export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  try {
    if (!(await isAuthorized(event))) {
      return response(401, { error: 'Unauthorized' });
    }
    if (!event.body || event.body.length > 128_000 || event.isBase64Encoded) {
      return response(400, { error: 'Invalid body' });
    }

    let input: unknown;
    try {
      input = JSON.parse(event.body);
    } catch {
      return response(400, { error: 'Invalid JSON' });
    }

    if (event.resource === '/player/relay') {
      let update: Record<string, unknown>;
      try {
        update = parseRelayUpdate(input);
      } catch {
        return response(400, { error: 'Invalid update' });
      }
      const functionName = process.env.PLAYER_WEBHOOK_FUNCTION_NAME;
      if (!functionName) {
        throw new Error('Webhook function is not configured');
      }
      const result = await invoke<{ statusCode: number }>(functionName, {
        body: JSON.stringify(update),
      });
      return response(result.statusCode === 202 ? 202 : 502, {});
    }

    let request: PlayerRequest;
    try {
      request = parsePlayerRequest(input);
    } catch {
      return response(400, { error: 'Invalid request' });
    }
    await initConfig();
    if (!(await isActiveUser(request.userId))) {
      return response(403, { error: 'Open the bot with /start first, or contact the owner.' });
    }
    return response(200, await execute(request));
  } catch {
    // Never log event headers, the bridge secret, or the upstream response.
    logger.error('Player API request failed');
    return response(503, { error: 'Player temporarily unavailable' });
  }
};
