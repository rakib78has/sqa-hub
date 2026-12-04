import type { ConsentAuditReport } from '../types/module';

const TRACKER_COOKIE_PREFIXES = [
  '_ga',
  '_gid',
  '_gat',
  '_gcl_',
  '_fbp',
  '_fbc',
  'fr',
  '_hj',
  'ajs_',
  'mp_',
  'amp_',
  '_tt_',
  'mixpanel'
];

export function auditConsentCompliance(
  url: string,
  cookies: Array<{ name: string; domain: string }>,
  trackingEventsDetected: number
): ConsentAuditReport {
  const trackingCookiesFound: ConsentAuditReport['trackingCookiesFound'] = [];

  for (const c of cookies) {
    const lower = c.name.toLowerCase();
    const matched = TRACKER_COOKIE_PREFIXES.find(
      (prefix) => lower === prefix || lower.startsWith(prefix)
    );
    if (matched) {
      trackingCookiesFound.push({
        name: c.name,
        domain: c.domain,
        matchedRule: matched
      });
    }
  }

  return {
    url,
    totalCookies: cookies.length,
    trackingCookiesFound,
    trackingEventsDetected,
    compliant: trackingCookiesFound.length === 0 && trackingEventsDetected === 0
  };
}
