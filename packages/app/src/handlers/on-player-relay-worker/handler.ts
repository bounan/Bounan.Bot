import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import type { SQSEvent } from 'aws-lambda';

import { parseRelayUpdate } from '../on-player/request';

const lambda = new LambdaClient();

export const handler = async (event: SQSEvent): Promise<void> => {
  const functionName = process.env.PLAYER_WEBHOOK_FUNCTION_NAME;
  if (!functionName) {
    throw new Error('Webhook function is not configured');
  }
  for (const record of event.Records) {
    const update = parseRelayUpdate(JSON.parse(record.body));
    const result = await lambda.send(
      new InvokeCommand({ FunctionName: functionName, Payload: JSON.stringify({ body: JSON.stringify(update) }) }),
    );
    if (
      result.FunctionError ||
      !result.Payload ||
      JSON.parse(Buffer.from(result.Payload).toString()).statusCode !== 202
    ) {
      throw new Error('Webhook invocation failed');
    }
  }
};
