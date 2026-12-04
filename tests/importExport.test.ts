import { describe, expect, it } from 'vitest';
import { DEFAULT_HUB_STATE } from '../src/shared/registry/builtInModules';
import { exportHubBundle, parseAndValidateHubBundle } from '../src/shared/utils/importExport';

describe('importExport', () => {
  it('roundtrips a valid SQA Hub bundle cleanly', () => {
    const state = structuredClone(DEFAULT_HUB_STATE);
    state.apiMocks.push({
      id: 'm1',
      name: 'Mock 500',
      enabled: true,
      urlPattern: '/api/orders',
      matchType: 'contains',
      method: 'GET',
      statusCode: 500,
      delayMs: 250,
      responseHeaders: { 'Content-Type': 'application/json' },
      responseBody: '{"error":"fail"}'
    });

    const exported = JSON.stringify(exportHubBundle(state));
    const parsed = parseAndValidateHubBundle(exported);

    expect(parsed.ok).toBe(true);
    expect(parsed.bundle?.state.apiMocks).toHaveLength(1);
    expect(parsed.bundle?.state.apiMocks[0].statusCode).toBe(500);
  });

  it('rejects malformed or wrong-app bundles', () => {
    expect(parseAndValidateHubBundle('not json').ok).toBe(false);
    expect(
      parseAndValidateHubBundle(JSON.stringify({ app: 'other', schemaVersion: 1, state: {} })).ok
    ).toBe(false);
  });
});
