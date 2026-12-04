import { describe, expect, it } from 'vitest';
import {
  buildFuzzPayloads,
  forgeTamperedJwt,
  gradeSecurityHeaders,
  groupConsoleErrors
} from '../src/shared/utils/phase5ApiSecurity';
import {
  buildTestMatrixFromInputs,
  diffRgbaPixels,
  scanTextForI18nIssues
} from '../src/shared/utils/phase5UiAndData';

describe('Phase 5 Security, Fuzz, Matrix, i18n & Visual Diff Engines', () => {
  it('generates API fuzz payloads covering SQLi, XSS, boundaries, auth strip & malformed JSON', () => {
    const getCases = buildFuzzPayloads('http://127.0.0.1:4173/api/profile', 'GET');
    expect(getCases.some((c) => c.stripAuth)).toBe(true);
    expect(getCases.some((c) => c.mutatedUrl.includes('OR'))).toBe(true);

    const postCases = buildFuzzPayloads(
      'http://127.0.0.1:4173/api/orders',
      'POST',
      '{"qty": 1, "note": "hi"}'
    );
    expect(postCases.some((c) => c.id === 'fuzz-malformed-json')).toBe(true);
    const nullCase = postCases.find((c) => c.id === 'fuzz-null');
    expect(JSON.parse(nullCase?.mutatedBody || '{}')).toEqual({ qty: null, note: null });
  });

  it('forges tampered JWT payloads and optional alg=none header', () => {
    const sample =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxIiwicm9sZSI6InVzZXIifQ.sig';
    const forged = forgeTamperedJwt(sample, { role: 'admin', exp: 9999999999 }, true);
    expect(forged.ok).toBe(true);
    const [h, p, s] = forged.tamperedToken.split('.');
    const headerJson = JSON.parse(Buffer.from(h, 'base64url').toString('utf8'));
    const payloadJson = JSON.parse(Buffer.from(p, 'base64url').toString('utf8'));
    expect(headerJson.alg).toBe('none');
    expect(payloadJson.role).toBe('admin');
    expect(s).toBe('');
  });

  it('grades HTTP security headers accurately (Grade A vs insecure CORS wildcard)', () => {
    const secure = gradeSecurityHeaders('https://app.example.com', {
      'Content-Security-Policy': "default-src 'self'",
      'Strict-Transport-Security': 'max-age=31536000',
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin',
      'Permissions-Policy': 'camera=()'
    });
    expect(secure.grade).toBe('A');
    expect(secure.score).toBe(100);
    expect(secure.corsWildcardRisk).toBe(false);

    const weak = gradeSecurityHeaders('https://app.example.com', {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Credentials': 'true'
    });
    expect(weak.corsWildcardRisk).toBe(true);
    expect(['D', 'F']).toContain(weak.grade);
  });

  it('groups duplicate console errors by normalized fingerprint and separates 1st/3rd party', () => {
    const groups = groupConsoleErrors(
      [
        {
          id: '1',
          level: 'error',
          message: 'Failed user 12345 in checkout',
          source: 'http://127.0.0.1:4173/app.js:10',
          timestamp: 100
        },
        {
          id: '2',
          level: 'error',
          message: 'Failed user 99999 in checkout',
          source: 'http://127.0.0.1:4173/app.js:10',
          timestamp: 200
        },
        {
          id: '3',
          level: 'warn',
          message: 'Pixel blocked',
          source: 'https://www.googletagmanager.com/gtm.js:1',
          timestamp: 150
        }
      ],
      'http://127.0.0.1:4173'
    );
    expect(groups).toHaveLength(2);
    expect(groups[0].party).toBe('first-party');
    expect(groups[0].count).toBe(2);
    expect(groups[0].fingerprint).toContain('<N>');
    expect(groups[1].party).toBe('third-party');
  });

  it('generates Positive/Boundary/Negative test matrix CSV and Playwright expect() assertions', () => {
    const report = buildTestMatrixFromInputs('http://127.0.0.1:4173/', [
      { name: 'email', type: 'email', required: true, selector: '#field-email' },
      { name: 'phone', type: 'tel', required: false, selector: '#field-phone' }
    ]);
    expect(report.cases).toHaveLength(6);
    expect(report.csvText).toContain('"positive"');
    expect(report.csvText).toContain('"boundary"');
    expect(report.csvText).toContain('"negative"');
    expect(report.playwrightSnippet).toContain("await expect(page.locator('#field-email')).toHaveValue");
  });

  it('computes RGBA pixel diff mismatch counts and percentages', () => {
    // 2x2 RGBA = 4 pixels
    const base = new Uint8ClampedArray([
      255, 255, 255, 255,
      255, 255, 255, 255,
      0, 0, 0, 255,
      0, 0, 0, 255
    ]);
    const same = new Uint8ClampedArray(base);
    expect(diffRgbaPixels(base, same, 2, 2).mismatchPct).toBe(0);

    const changed = new Uint8ClampedArray(base);
    changed[0] = 0; // flip pixel 0 red channel by 255
    changed[1] = 0;
    changed[2] = 0;
    const res = diffRgbaPixels(base, changed, 2, 2);
    expect(res.changedPixels).toBe(1);
    expect(res.totalPixels).toBe(4);
    expect(res.mismatchPct).toBe(25);
  });

  it('flags untranslated keys, placeholders, raw JS values & raw ISO dates in DOM text', () => {
    const issues = scanTextForI18nIssues([
      { selector: '#a', text: 'auth.login.missing_key' },
      { selector: '#b', text: 'Welcome {{userName}}' },
      { selector: '#c', text: 'Total price: NaN' },
      { selector: '#d', text: 'Updated 2026-12-02T08:00:00Z' },
      { selector: '#ok', text: 'Contact support@example.com for help' }
    ]);
    expect(issues.map((i) => i.kind)).toEqual([
      'untranslated-key',
      'template-placeholder',
      'raw-js-value',
      'raw-iso-date'
    ]);
  });
});
