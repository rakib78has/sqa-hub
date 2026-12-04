import { describe, expect, it } from 'vitest';
import type { ApiMockRule } from '../src/shared/types/module';
import { findMatchingMock, isRestrictedUrl, matchesUrlGlob } from '../src/shared/utils/mockMatcher';
import { decodeJwt, toCurlCommand } from '../src/shared/utils/curlAndJwt';

describe('mockMatcher & curlAndJwt', () => {
  const rules: ApiMockRule[] = [
    {
      id: '1',
      name: 'Profile 500',
      enabled: true,
      urlPattern: '/api/profile',
      matchType: 'contains',
      method: 'GET',
      statusCode: 500,
      delayMs: 100,
      responseHeaders: {},
      responseBody: '{}'
    },
    {
      id: '2',
      name: 'Disabled Regex',
      enabled: false,
      urlPattern: '.*orders.*',
      matchType: 'regex',
      method: 'POST',
      statusCode: 404,
      delayMs: 0,
      responseHeaders: {},
      responseBody: '{}'
    }
  ];

  it('matches enabled mocks by URL pattern and HTTP method', () => {
    expect(findMatchingMock(rules, 'https://app.test/api/profile?v=1', 'GET')?.id).toBe('1');
    expect(findMatchingMock(rules, 'https://app.test/api/profile', 'POST')).toBeUndefined();
    expect(findMatchingMock(rules, 'https://app.test/api/orders', 'POST')).toBeUndefined();
  });

  it('identifies restricted internal browser URLs and matches URL globs', () => {
    expect(isRestrictedUrl('chrome://extensions')).toBe(true);
    expect(isRestrictedUrl('https://staging.example.com/app')).toBe(false);
    expect(matchesUrlGlob('https://staging.example.com/login', 'https://*.example.com/*')).toBe(true);
  });

  it('formats cURL and decodes JWT payloads', () => {
    const curl = toCurlCommand({
      url: 'https://api.test/login',
      method: 'POST',
      requestHeaders: { 'Content-Type': 'application/json' },
      requestBodySnippet: '{"a":1}'
    });
    expect(curl).toContain('curl -X POST');
    expect(curl).toContain('--data-raw');

    const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const payload = btoa(JSON.stringify({ sub: 'user1', exp: 4102444800 }));
    const decoded = decodeJwt(`Bearer ${header}.${payload}.sig`);
    expect(decoded?.payload.sub).toBe('user1');
    expect(decoded?.isExpired).toBe(false);
  });
});
