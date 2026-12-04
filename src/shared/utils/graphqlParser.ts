import type { CapturedNetworkLog } from '../types/module';

export interface ParsedGraphqlCall {
  logId: string;
  url: string;
  operationType: 'query' | 'mutation' | 'subscription' | 'unknown';
  operationName: string;
  variables: Record<string, unknown>;
  querySnippet: string;
  errors: Array<{ message?: string }>;
  durationMs: number;
  status: number;
}

export function parseGraphqlOperation(log: CapturedNetworkLog): ParsedGraphqlCall | null {
  if (!log.requestBodySnippet) return null;
  let reqJson: Record<string, unknown>;
  try {
    reqJson = JSON.parse(log.requestBodySnippet) as Record<string, unknown>;
  } catch {
    return null;
  }

  if (typeof reqJson.query !== 'string') return null;

  const query = reqJson.query.trim();
  const opMatch = /^(query|mutation|subscription)\s+([A-Za-z0-9_]+)?/i.exec(query);
  const operationType = opMatch
    ? (opMatch[1].toLowerCase() as ParsedGraphqlCall['operationType'])
    : 'query';

  const operationName =
    (typeof reqJson.operationName === 'string' && reqJson.operationName) ||
    opMatch?.[2] ||
    'AnonymousOperation';

  const variables =
    reqJson.variables && typeof reqJson.variables === 'object' && !Array.isArray(reqJson.variables)
      ? (reqJson.variables as Record<string, unknown>)
      : {};

  let errors: Array<{ message?: string }> = [];
  if (log.responseSnippet) {
    try {
      const respJson = JSON.parse(log.responseSnippet) as { errors?: Array<{ message?: string }> };
      if (Array.isArray(respJson.errors)) {
        errors = respJson.errors;
      }
    } catch {
      // Ignore partial response text
    }
  }

  return {
    logId: log.id,
    url: log.url,
    operationType,
    operationName,
    variables,
    querySnippet: query.slice(0, 300),
    errors,
    durationMs: log.durationMs,
    status: log.status
  };
}
