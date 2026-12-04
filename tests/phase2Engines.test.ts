import { describe, expect, it } from 'vitest';
import { switchEnvironmentUrl } from '../src/shared/utils/envSwitcher';
import { generateQrSvg } from '../src/shared/utils/qrGenerator';
import { maskSecret, scanTextForSecrets } from '../src/shared/utils/secretScanner';
import {
  auditCookiesSecurity,
  evaluateSecurityHeaders,
  findMixedContentUrls
} from '../src/shared/utils/securityAudit';
import { pseudolocalizeText } from '../src/shared/utils/pseudoL10n';
import {
  formatRecordedCypress,
  formatRecordedPlaywright
} from '../src/shared/utils/actionRecorder';
import { buildDummyFileSpec } from '../src/shared/utils/dummyFiles';
import { rgbStringToHex } from '../src/shared/utils/styleInspector';

describe('Phase 2 shared engines', () => {
  it('switches environments while preserving pathname, search, and hash', () => {
    const next = switchEnvironmentUrl(
      'https://dev.app.com/orders/42?tab=items#summary',
      'https://staging.app.com'
    );
    expect(next).toBe('https://staging.app.com/orders/42?tab=items#summary');
  });

  it('generates offline SVG QR codes', async () => {
    const svg = await generateQrSvg('https://staging.example.com/login');
    expect(svg).toContain('<svg');
    expect(svg).toContain('</svg>');
  });

  it('detects and masks leaked secrets and PII', () => {
    const sample = `const stripe = "sk_live_51AbCdEfGhIjKlMnOpQr"; const phone = "01711223344";`;
    const findings = scanTextForSecrets(sample, 'inline-script[0]');

    expect(findings.some((f) => f.kind === 'stripe-key')).toBe(true);
    expect(findings.some((f) => f.kind === 'pii-phone')).toBe(true);
    expect(maskSecret('sk_live_51AbCdEfGhIjKlMnOpQr')).toBe('sk_l****OpQr');
  });

  it('audits cookie security flags, mixed content, and security headers', () => {
    const cookieIssues = auditCookiesSecurity(
      [{ name: 'sid', domain: 'example.com', httpOnly: false, secure: false, sameSite: 'unspecified' }],
      true
    );
    expect(cookieIssues[0].missingFlags).toEqual(['HttpOnly', 'Secure', 'SameSite']);

    const mixed = findMixedContentUrls(
      ['https://cdn.example.com/a.js', 'http://legacy.example.com/pic.png'],
      true
    );
    expect(mixed).toEqual(['http://legacy.example.com/pic.png']);

    const headers = evaluateSecurityHeaders({ 'Content-Security-Policy': "default-src 'self'" });
    expect(headers.find((h) => h.header === 'content-security-policy')?.present).toBe(true);
    expect(headers.find((h) => h.header === 'x-frame-options')?.present).toBe(false);
  });

  it('pseudolocalizes visible text and skips whitespace', () => {
    const out = pseudolocalizeText('Checkout');
    expect(out.startsWith('[')).toBe(true);
    expect(out.length).toBeGreaterThan('Checkout'.length + 3);
    expect(pseudolocalizeText('   ')).toBe('   ');
  });

  it('formats recorded actions as Playwright and Cypress tests', () => {
    const actions = [
      {
        id: '1',
        type: 'click' as const,
        playwrightSelector: "page.getByTestId('btn-login')",
        cypressSelector: `cy.get('[data-testid="btn-login"]')`,
        timestamp: 1
      },
      {
        id: '2',
        type: 'input' as const,
        playwrightSelector: "page.getByTestId('email')",
        cypressSelector: `cy.get('[data-testid="email"]')`,
        value: 'qa@test.com',
        timestamp: 2
      }
    ];
    const pw = formatRecordedPlaywright(actions, 'https://app.test');
    const cy = formatRecordedCypress(actions, 'https://app.test');

    expect(pw).toContain("await page.getByTestId('btn-login').click();");
    expect(pw).toContain("await page.getByTestId('email').fill('qa@test.com');");
    expect(cy).toContain("cy.get('[data-testid=\"email\"]').clear().type('qa@test.com');");
  });

  it('builds synthetic valid and malformed dummy upload files and converts RGB to HEX', () => {
    const png = buildDummyFileSpec('png-1kb');
    expect(png.bytes.length).toBe(1024);
    expect(png.bytes[0]).toBe(0x89);
    expect(png.bytes[1]).toBe(0x50);

    const txt1mb = buildDummyFileSpec('txt-1mb');
    expect(txt1mb.bytes.length).toBe(1024 * 1024);

    const fake = buildDummyFileSpec('fake-jpg-exe');
    expect(new TextDecoder().decode(fake.bytes)).toContain('MZ_NOT_A_REAL_JPEG');

    expect(rgbStringToHex('rgb(239, 68, 68)')).toBe('#EF4444');
  });
});
