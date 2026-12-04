import type { ApiMockRule, HttpMethod } from '../types/module';

export function isRestrictedUrl(url: string | undefined): boolean {
  if (!url) return true;
  const lower = url.toLowerCase();
  return (
    lower.startsWith('chrome://') ||
    lower.startsWith('chrome-extension://') ||
    lower.startsWith('edge://') ||
    lower.startsWith('about:') ||
    lower.startsWith('devtools://') ||
    lower.startsWith('https://chromewebstore.google.com') ||
    lower.startsWith('https://chrome.google.com/webstore')
  );
}

export function matchesUrlPattern(
  targetUrl: string,
  pattern: string,
  matchType: ApiMockRule['matchType']
): boolean {
  const cleanPattern = pattern.trim();
  if (!cleanPattern) return false;

  if (matchType === 'exact') {
    return targetUrl === cleanPattern;
  }

  if (matchType === 'regex') {
    try {
      return new RegExp(cleanPattern).test(targetUrl);
    } catch {
      return false;
    }
  }

  return targetUrl.includes(cleanPattern);
}

export function matchesMethod(requestMethod: string, ruleMethod: HttpMethod): boolean {
  if (ruleMethod === 'ALL') return true;
  return requestMethod.toUpperCase() === ruleMethod;
}

export function findMatchingMock(
  rules: ApiMockRule[],
  url: string,
  method: string
): ApiMockRule | undefined {
  return rules.find(
    (rule) =>
      rule.enabled &&
      matchesMethod(method, rule.method) &&
      matchesUrlPattern(url, rule.urlPattern, rule.matchType)
  );
}

// Matches Chrome-style URL glob patterns (e.g. "<all_urls>", "*://*/*", or hostnames).
export function matchesUrlGlob(targetUrl: string, globPattern: string): boolean {
  const trimmed = globPattern.trim();
  if (!trimmed) return false;
  if (trimmed === '<all_urls>' || trimmed === '*://*/*') return true;

  if (!trimmed.includes('://')) {
    try {
      const parsed = new URL(targetUrl);
      const host = parsed.hostname.toLowerCase();
      const clean = trimmed.toLowerCase().replace(/^\*\./, '');
      return host === clean || host.endsWith(`.${clean}`);
    } catch {
      return false;
    }
  }

  const escaped = trimmed
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*');
  try {
    return new RegExp(`^${escaped}$`, 'i').test(targetUrl);
  } catch {
    return false;
  }
}
