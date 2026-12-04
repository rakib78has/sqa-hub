import type { CookieSecurityIssue, SecurityHeaderCheck } from '../types/module';

const RECOMMENDED_SECURITY_HEADERS = [
  'content-security-policy',
  'x-frame-options',
  'strict-transport-security',
  'x-content-type-options',
  'referrer-policy'
];

export function auditCookiesSecurity(
  cookies: Array<Pick<chrome.cookies.Cookie, 'name' | 'domain' | 'httpOnly' | 'secure' | 'sameSite'>>,
  isHttps: boolean
): CookieSecurityIssue[] {
  const issues: CookieSecurityIssue[] = [];

  for (const cookie of cookies) {
    const missingFlags: CookieSecurityIssue['missingFlags'] = [];
    if (!cookie.httpOnly) {
      missingFlags.push('HttpOnly');
    }
    if (isHttps && !cookie.secure) {
      missingFlags.push('Secure');
    }
    if (!cookie.sameSite || cookie.sameSite === 'unspecified') {
      missingFlags.push('SameSite');
    }
    if (missingFlags.length > 0) {
      issues.push({
        name: cookie.name,
        domain: cookie.domain,
        missingFlags
      });
    }
  }

  return issues;
}

export function findMixedContentUrls(assetUrls: string[], pageIsHttps: boolean): string[] {
  if (!pageIsHttps) return [];
  const unique = new Set<string>();
  for (const raw of assetUrls) {
    if (raw.trim().toLowerCase().startsWith('http://')) {
      unique.add(raw.trim());
    }
  }
  return Array.from(unique);
}

export function evaluateSecurityHeaders(headersMap: Record<string, string>): SecurityHeaderCheck[] {
  const lowerMap: Record<string, string> = {};
  for (const [k, v] of Object.entries(headersMap)) {
    lowerMap[k.toLowerCase()] = v;
  }

  return RECOMMENDED_SECURITY_HEADERS.map((header) => {
    const val = lowerMap[header];
    return {
      header,
      present: Boolean(val && val.trim().length > 0),
      value: val
    };
  });
}
