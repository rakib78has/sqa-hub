import type { ApiMockInput } from '@e2e/components/devtools';
import { SANDBOX_URL } from '@e2e/sandbox/testids';

export const PROFILE_500_MOCK = {
  name: 'Mock Profile 500',
  method: 'GET',
  urlPattern: '/api/profile',
  statusCode: 500,
  delayMs: 150,
  body: '{"error":"Mocked Failure"}'
} as const satisfies ApiMockInput;

export const SANDBOX_API = {
  orders: `${SANDBOX_URL}/api/orders`,
  burstPing: `${SANDBOX_URL}/api/burst-ping`,
  fuzzCrash: `${SANDBOX_URL}/api/fuzz-crash`,
  adminCheck: `${SANDBOX_URL}/api/admin-check`,
  mockTrello: `${SANDBOX_URL}/mock-trello`
} as const;

/** OpenAPI spec that requires `avatarUrl`, which the sandbox profile response does not return. */
export const PROFILE_OPENAPI_SPEC = JSON.stringify({
  paths: {
    '/api/profile': {
      get: {
        responses: {
          '200': {
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['user', 'avatarUrl'],
                  properties: { user: { type: 'string' }, avatarUrl: { type: 'string' } }
                }
              }
            }
          }
        }
      }
    }
  }
});

export const WS_MOCK_RULE = {
  urlPattern: 'ws-mock-demo',
  trigger: 'ping-ws',
  reply: '{"mockPong":true,"source":"sqa-hub-ws-mock"}'
} as const;

/** Unsigned JWT (`header.payload.sig`) for decoder tests. */
export function buildUnsignedJwt(payload: Record<string, unknown>): string {
  const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc(payload)}.sig`;
}
