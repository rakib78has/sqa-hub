import type {
  CapturedNetworkLog,
  OpenApiValidationIssue,
  OpenApiValidationResult
} from '../types/module';

interface JsonSchemaNode {
  type?: string;
  required?: string[];
  properties?: Record<string, JsonSchemaNode>;
  items?: JsonSchemaNode;
}

interface OpenApiSpec {
  paths?: Record<
    string,
    Record<
      string,
      {
        responses?: Record<
          string,
          {
            content?: Record<string, { schema?: JsonSchemaNode }>;
            schema?: JsonSchemaNode;
          }
        >;
      }
    >
  >;
}

export function parseOpenApiSpec(raw: string): OpenApiSpec | null {
  try {
    const parsed = JSON.parse(raw) as OpenApiSpec;
    if (!parsed || typeof parsed !== 'object' || !parsed.paths) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function matchOpenApiPath(pathname: string, templates: string[]): string | null {
  if (templates.includes(pathname)) return pathname;

  for (const tpl of templates) {
    const regexStr =
      '^' +
      tpl
        .replace(/[.+?^$()|[\]\\]/g, '\\$&')
        .replace(/\{[^}]+\}/g, '[^/]+') +
      '$';
    if (new RegExp(regexStr).test(pathname)) {
      return tpl;
    }
  }
  return null;
}

export function validateAgainstJsonSchema(
  data: unknown,
  schema: JsonSchemaNode,
  path = '$'
): OpenApiValidationIssue[] {
  const issues: OpenApiValidationIssue[] = [];

  if (schema.type) {
    const actualType = Array.isArray(data)
      ? 'array'
      : data === null
        ? 'null'
        : typeof data;

    if (schema.type === 'integer') {
      if (typeof data !== 'number' || !Number.isInteger(data)) {
        issues.push({ path, message: `Expected integer, got ${actualType}` });
        return issues;
      }
    } else if (actualType !== schema.type) {
      issues.push({ path, message: `Expected ${schema.type}, got ${actualType}` });
      return issues;
    }
  }

  if (schema.type === 'object' && data && typeof data === 'object' && !Array.isArray(data)) {
    const record = data as Record<string, unknown>;
    for (const reqKey of schema.required ?? []) {
      if (!(reqKey in record)) {
        issues.push({ path: `${path}.${reqKey}`, message: `Missing required property "${reqKey}"` });
      }
    }
    if (schema.properties) {
      for (const [propKey, propSchema] of Object.entries(schema.properties)) {
        if (propKey in record) {
          issues.push(...validateAgainstJsonSchema(record[propKey], propSchema, `${path}.${propKey}`));
        }
      }
    }
  }

  if (schema.type === 'array' && Array.isArray(data) && schema.items) {
    data.slice(0, 10).forEach((item, idx) => {
      issues.push(...validateAgainstJsonSchema(item, schema.items!, `${path}[${idx}]`));
    });
  }

  return issues;
}

export function validateNetworkLogAgainstOpenApi(
  log: CapturedNetworkLog,
  spec: OpenApiSpec
): OpenApiValidationResult {
  let pathname = log.url;
  try {
    pathname = new URL(log.url).pathname;
  } catch {
    // Use raw string
  }

  const paths = Object.keys(spec.paths ?? {});
  const matchedPath = matchOpenApiPath(pathname, paths);
  if (!matchedPath) {
    return {
      logId: log.id,
      url: log.url,
      method: log.method,
      status: log.status,
      matchedEndpoint: null,
      valid: true,
      issues: []
    };
  }

  const pathItem = spec.paths?.[matchedPath];
  const methodOp = pathItem?.[log.method.toLowerCase()];
  if (!methodOp?.responses) {
    return {
      logId: log.id,
      url: log.url,
      method: log.method,
      status: log.status,
      matchedEndpoint: matchedPath,
      valid: false,
      issues: [{ path: '$', message: `Method ${log.method} not documented for ${matchedPath}` }]
    };
  }

  const respSpec = methodOp.responses[String(log.status)] ?? methodOp.responses.default;
  if (!respSpec) {
    return {
      logId: log.id,
      url: log.url,
      method: log.method,
      status: log.status,
      matchedEndpoint: matchedPath,
      valid: false,
      issues: [{ path: '$', message: `Status ${log.status} not documented in OpenAPI spec` }]
    };
  }

  const schema = respSpec.content?.['application/json']?.schema ?? respSpec.schema;
  if (!schema || !log.responseSnippet) {
    return {
      logId: log.id,
      url: log.url,
      method: log.method,
      status: log.status,
      matchedEndpoint: matchedPath,
      valid: true,
      issues: []
    };
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(log.responseSnippet);
  } catch {
    return {
      logId: log.id,
      url: log.url,
      method: log.method,
      status: log.status,
      matchedEndpoint: matchedPath,
      valid: false,
      issues: [{ path: '$', message: 'Response body is not valid JSON' }]
    };
  }

  const issues = validateAgainstJsonSchema(parsedBody, schema);
  return {
    logId: log.id,
    url: log.url,
    method: log.method,
    status: log.status,
    matchedEndpoint: matchedPath,
    valid: issues.length === 0,
    issues
  };
}
