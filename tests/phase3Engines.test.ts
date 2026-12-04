import { describe, expect, it } from 'vitest';
import {
  matchOpenApiPath,
  parseOpenApiSpec,
  validateNetworkLogAgainstOpenApi
} from '../src/shared/utils/openApiValidator';
import { parseGraphqlOperation } from '../src/shared/utils/graphqlParser';
import { auditDocumentSeo } from '../src/shared/utils/seoAuditor';
import { computeLineDiff } from '../src/shared/utils/snapshotDiff';
import {
  polishBugReportLocally,
  suggestBddEdgeCasesLocally
} from '../src/shared/utils/aiAssistant';
import {
  buildGitHubIssuePayload,
  buildJiraIssuePayload,
  buildSlackPayload
} from '../src/shared/utils/trackerPush';

describe('Phase 3 shared engines', () => {
  it('validates API network responses against OpenAPI schema templates', () => {
    const spec = parseOpenApiSpec(
      JSON.stringify({
        paths: {
          '/api/users/{id}': {
            get: {
              responses: {
                '200': {
                  content: {
                    'application/json': {
                      schema: {
                        type: 'object',
                        required: ['id', 'email'],
                        properties: {
                          id: { type: 'integer' },
                          email: { type: 'string' }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      })
    )!;

    expect(matchOpenApiPath('/api/users/42', Object.keys(spec.paths ?? {}))).toBe('/api/users/{id}');

    const bad = validateNetworkLogAgainstOpenApi(
      {
        id: '1',
        url: 'https://app.test/api/users/42',
        method: 'GET',
        status: 200,
        durationMs: 25,
        mocked: false,
        timestamp: 1,
        responseSnippet: JSON.stringify({ id: 'not-int' })
      },
      spec
    );

    expect(bad.valid).toBe(false);
    expect(bad.issues.some((i) => i.path === '$.email')).toBe(true);
    expect(bad.issues.some((i) => i.path === '$.id')).toBe(true);
  });

  it('parses GraphQL operations, variables, and errors', () => {
    const parsed = parseGraphqlOperation({
      id: 'g1',
      url: 'https://app.test/graphql',
      method: 'POST',
      status: 200,
      durationMs: 90,
      mocked: false,
      timestamp: 1,
      requestBodySnippet: JSON.stringify({
        query: 'mutation CreateOrder($qty: Int!) { createOrder(qty: $qty) { id } }',
        variables: { qty: 2 }
      }),
      responseSnippet: JSON.stringify({ errors: [{ message: 'Out of stock' }] })
    });

    expect(parsed?.operationType).toBe('mutation');
    expect(parsed?.operationName).toBe('CreateOrder');
    expect(parsed?.variables).toEqual({ qty: 2 });
    expect(parsed?.errors[0].message).toBe('Out of stock');
  });

  it('audits SEO tags and flags noindex + missing canonical/OG tags', () => {
    document.head.innerHTML = `
      <title>Short</title>
      <meta name="robots" content="noindex, nofollow" />
    `;
    document.body.innerHTML = `<h1>A</h1><h1>B</h1>`;
    const report = auditDocumentSeo(document, 'https://example.com/checkout');

    expect(report.hasNoIndex).toBe(true);
    expect(report.h1Count).toBe(2);
    expect(report.issues.some((i) => i.includes('noindex'))).toBe(true);
    expect(report.issues.some((i) => i.includes('canonical'))).toBe(true);
  });

  it('computes line diffs accurately across snapshots', () => {
    const diff = computeLineDiff('{"a":1,\n"b":2}', '{"a":1,\n"b":3,\n"c":4}');
    expect(diff.some((d) => d.kind === 'removed' && d.text.includes('"b":2'))).toBe(true);
    expect(diff.some((d) => d.kind === 'added' && d.text.includes('"c":4'))).toBe(true);
  });

  it('builds AI local bug polish, BDD scenarios, and tracker payloads', () => {
    const polished = polishBugReportLocally({
      url: 'https://app.test/checkout',
      title: 'Checkout',
      timestampIso: '2026-12-02T00:00:00Z',
      userAgent: 'Chrome',
      viewport: { width: 1280, height: 720 },
      consoleErrors: [],
      failedRequests: [
        {
          id: '1',
          url: 'https://app.test/api/pay',
          method: 'POST',
          status: 500,
          durationMs: 120,
          mocked: false,
          timestamp: 1
        }
      ],
      slowRequests: [],
      activeMocks: []
    });
    expect(polished).toContain('5xx error');
    expect(polished).toContain('/api/pay');

    const bdd = suggestBddEdgeCasesLocally([{ name: 'email', type: 'email' }]);
    expect(bdd).toContain('Scenario:');
    expect(bdd).toContain('invalid@@test');

    expect(buildSlackPayload('Bug', 'Body').text).toContain('*Bug*');
    expect(buildGitHubIssuePayload('Bug', 'Body').labels).toContain('sqa-hub');
    expect((buildJiraIssuePayload('QA', 'Bug', 'Title', 'Desc') as { fields: { project: { key: string } } }).fields.project.key).toBe('QA');
  });
});
