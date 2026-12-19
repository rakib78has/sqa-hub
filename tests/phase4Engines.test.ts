import { describe, expect, it } from 'vitest';
import { SANDBOX_CARDS } from '../src/shared/utils/sandboxCards';
import { extractOtpFromMessage, generateDisposableAlias } from '../src/shared/utils/tempInboxOtp';
import { detectFlakySelector, generatePomClass, toCamelIdentifier } from '../src/shared/utils/pomGenerator';
import { parseCsvDataset } from '../src/shared/utils/csvRunner';
import { buildHarArchive } from '../src/shared/utils/harExporter';
import { auditConsentCompliance } from '../src/shared/utils/cookieConsentAudit';
import {
  decodeBase64Utf8,
  encodeBase64Utf8,
  epochToReadable,
  formatJsonPretty,
  generateUuidV4,
  runRegexOnText,
  sha256Hex
} from '../src/shared/utils/qaToolbox';

describe('Phase 4 SQA Pure Utilities', () => {
  it('provides Visa/Stripe/Mastercard/SSLCommerz sandbox test cards', () => {
    expect(SANDBOX_CARDS.length).toBeGreaterThanOrEqual(5);
    expect(SANDBOX_CARDS.some((c) => c.provider === 'Stripe' && c.outcome === 'success')).toBe(true);
    expect(SANDBOX_CARDS.some((c) => c.outcome === '3ds')).toBe(true);
    expect(SANDBOX_CARDS.some((c) => c.provider === 'SSLCommerz')).toBe(true);
  });

  it('generates disposable aliases and extracts 4-8 digit OTPs', () => {
    const alias = generateDisposableAlias('sqa.test');
    expect(alias).toMatch(/^sqa\.[a-z0-9]+@sqa\.test$/);
    expect(extractOtpFromMessage('Your verification OTP is 849201. Do not share.')).toBe('849201');
    expect(extractOtpFromMessage('Code: 4412 valid for 3m')).toBe('4412');
    expect(extractOtpFromMessage('No digits here')).toBeNull();
  });

  it('detects flaky selectors and generates Playwright/Cypress/Selenium POM classes', () => {
    expect(detectFlakySelector('#:r12a:')).toContain('React');
    expect(detectFlakySelector('.css-1x9abcde')).toContain('CSS-in-JS');
    expect(detectFlakySelector('div > span:nth-of-type(2) > a:nth-of-type(1)')).toContain(
      'nth-of-type'
    );
    expect(detectFlakySelector('[data-testid="login-btn"]')).toBeNull();
    expect(toCamelIdentifier('submit-login_btn', 0)).toBe('submitLoginBtn');

    const fields = [
      {
        propName: 'emailInput',
        locator: {
          playwright: "page.getByTestId('input-email')",
          css: '[data-testid="input-email"]',
          xpath: '//*[@data-testid="input-email"]',
          cypress: "cy.get('[data-testid=\"input-email\"]')",
          tagName: 'input',
          matchCount: 1,
          counts: { playwright: 1, cypress: 1, css: 1, xpath: 1 },
          inShadowDom: false,
          notes: []
        }
      },
      {
        propName: 'flakyBox',
        locator: {
          playwright: "page.locator('#:r0f:')",
          css: '#:r0f:',
          xpath: '//*[@id=":r0f:"]',
          cypress: "cy.get('#:r0f:')",
          tagName: 'div',
          matchCount: 1,
          counts: { playwright: 1, cypress: 1, css: 1, xpath: 1 },
          inShadowDom: false,
          notes: []
        }
      }
    ];

    const pw = generatePomClass(fields, 'playwright', 'LoginPage');
    expect(pw.code).toContain('export class LoginPage');
    expect(pw.code).toContain("this.page.getByTestId('input-email')");
    expect(pw.flakyWarnings.length).toBe(1);

    const cy = generatePomClass(fields, 'cypress', 'LoginPage');
    expect(cy.code).toContain('emailInput()');
    expect(cy.code).toContain('cy.get(');

    const sel = generatePomClass(fields, 'selenium', 'LoginPage');
    expect(sel.code).toContain('class LoginPage:');
    expect(sel.code).toContain('By.CSS_SELECTOR');
  });

  it('parses RFC CSV datasets including quoted commas', () => {
    const csv = 'name,email,note\n"Alice, QA",alice@example.com,"Hello ""World"""\nBob,bob@example.com,Plain';
    const parsed = parseCsvDataset(csv);
    expect(parsed.headers).toEqual(['name', 'email', 'note']);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0].name).toBe('Alice, QA');
    expect(parsed.rows[0].note).toBe('Hello "World"');
    expect(parsed.rows[1].email).toBe('bob@example.com');
  });

  it('builds valid HAR 1.2 JSON archives from captured network logs', () => {
    const harText = buildHarArchive(
      [
        {
          id: '1',
          url: 'http://127.0.0.1:4173/api/profile',
          method: 'GET',
          status: 200,
          durationMs: 42,
          mocked: true,
          timestamp: Date.parse('2026-12-02T00:00:00.000Z'),
          responseSnippet: '{"ok":true}'
        }
      ],
      'http://127.0.0.1:4173/'
    );
    const har = JSON.parse(harText);
    expect(har.log.version).toBe('1.2');
    expect(har.log.entries).toHaveLength(1);
    expect(har.log.entries[0].request.method).toBe('GET');
    expect(har.log.entries[0].response.status).toBe(200);
    expect(har.log.entries[0].comment).toContain('Mocked');
  });

  it('audits GDPR pre-consent tracking cookies and events', () => {
    const clean = auditConsentCompliance(
      'https://example.com',
      [{ name: 'session_id', domain: 'example.com' }],
      0
    );
    expect(clean.compliant).toBe(true);
    expect(clean.trackingCookiesFound).toHaveLength(0);

    const violation = auditConsentCompliance(
      'https://example.com',
      [
        { name: 'session_id', domain: 'example.com' },
        { name: '_ga', domain: 'example.com' },
        { name: '_fbp', domain: 'example.com' }
      ],
      1
    );
    expect(violation.compliant).toBe(false);
    expect(violation.trackingCookiesFound.map((c) => c.name)).toEqual(['_ga', '_fbp']);
  });

  it('supports JSON pretty, Epoch UTC/BDT, Base64, UUID v4, SHA-256 and Regex tools', async () => {
    const pretty = formatJsonPretty('{"a":1,"b":[2]}');
    expect(pretty.ok).toBe(true);
    expect(pretty.output).toContain('\n  "a": 1');

    const badJson = formatJsonPretty('{bad');
    expect(badJson.ok).toBe(false);

    const epoch = epochToReadable('1733100000');
    expect(epoch?.iso).toBe('2024-12-02T00:40:00.000Z');
    expect(epoch?.bdt).toContain('+06:00 (BDT)');

    const encoded = encodeBase64Utf8('বাংলা SQA Hub ✓');
    expect(decodeBase64Utf8(encoded)).toBe('বাংলা SQA Hub ✓');

    const uuid = generateUuidV4();
    expect(uuid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);

    const digest = await sha256Hex('abc');
    expect(digest).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');

    const rx = runRegexOnText('[a-z]+@[a-z]+\\.com', 'gi', 'Contact qa@example.com or admin@test.com');
    expect(rx.ok).toBe(true);
    expect(rx.matches).toEqual(['qa@example.com', 'admin@test.com']);
  });
});
