import { timingSafeEqual } from 'node:crypto';
import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';

const ssm = new SSMClient();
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

export const isValidPlayerToken = async (token?: string | null): Promise<boolean> => {
  if (!token || !/^Bearer [a-f0-9]{64}$/.test(token)) {
    return false;
  }
  return timingSafeEqual(Buffer.from(token.slice(7)), Buffer.from(await getSecret()));
};
