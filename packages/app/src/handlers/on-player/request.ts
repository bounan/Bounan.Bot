export type PlayerRequest =
  | { operation: 'access'; userId: number }
  | { operation: 'search'; userId: number; query: string }
  | { operation: 'dubs'; userId: number; myAnimeListId: number }
  | { operation: 'episodes'; userId: number; myAnimeListId: number; dub: string; after?: number }
  | { operation: 'episode'; userId: number; myAnimeListId: number; dub: string; episode: number };

const positiveInt = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;

const boundedString = (value: unknown, limit: number): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= limit;

export const parsePlayerRequest = (value: unknown): PlayerRequest => {
  if (!value || typeof value !== 'object') {
    throw new Error('Invalid request');
  }
  const input = value as Record<string, unknown>;
  if (!positiveInt(input.userId)) {
    throw new Error('Invalid user');
  }
  const userId = input.userId;
  if (input.operation === 'access') {
    return { operation: 'access', userId };
  }
  if (input.operation === 'search' && boundedString(input.query, 120)) {
    return { operation: 'search', userId, query: input.query.trim() };
  }
  if (!positiveInt(input.myAnimeListId)) {
    throw new Error('Invalid title');
  }
  const myAnimeListId = input.myAnimeListId;
  if (input.operation === 'dubs') {
    return { operation: 'dubs', userId, myAnimeListId };
  }
  if (!boundedString(input.dub, 200)) {
    throw new Error('Invalid dub');
  }
  const dub = input.dub;
  if (input.operation === 'episodes' && (input.after === undefined || positiveInt(input.after))) {
    return { operation: 'episodes', userId, myAnimeListId, dub, after: input.after };
  }
  if (input.operation === 'episode' && positiveInt(input.episode)) {
    return { operation: 'episode', userId, myAnimeListId, dub, episode: input.episode };
  }
  throw new Error('Invalid operation');
};

export const parseRelayUpdate = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== 'object') {
    throw new Error('Invalid update');
  }
  const update = value as Record<string, unknown>;
  const fields = ['message', 'callback_query', 'inline_query'];
  if (
    !Number.isSafeInteger(update.update_id) ||
    fields.filter((field) => update[field] && typeof update[field] === 'object').length !== 1
  ) {
    throw new Error('Invalid update');
  }
  return update;
};
