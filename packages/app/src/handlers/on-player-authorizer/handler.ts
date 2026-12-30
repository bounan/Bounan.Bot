import type { APIGatewayAuthorizerResult, APIGatewayTokenAuthorizerEvent } from 'aws-lambda';

import { isValidPlayerToken } from '../on-player/auth';

export const handler = async (event: APIGatewayTokenAuthorizerEvent): Promise<APIGatewayAuthorizerResult> => ({
  principalId: 'player-bridge',
  policyDocument: {
    Version: '2012-10-17',
    Statement: [
      {
        Action: 'execute-api:Invoke',
        Effect: (await isValidPlayerToken(event.authorizationToken)) ? 'Allow' : 'Deny',
        Resource: event.methodArn,
      },
    ],
  },
});
