import type {
  CapturedConsoleLog,
  ErrorTriageGroup,
  SecurityHeaderFinding,
  SecurityHeaderGradeReport
} from '../types/module';

export interface FuzzMutationSpec {
  id: string;
  label: string;
  mutatedUrl: string;
  method: string;
  mutatedBody?: string;
  stripAuth: boolean;
}

function mutateJsonValues(input: unknown, replacement: unknown): unknown {
  if (Array.isArray(input)) {
    return input.map((item) => mutateJsonValues(item, replacement));
  }
  if (input && typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (v && typeof v === 'object') {
        out[k] = mutateJsonValues(v, replacement);
      } else {
        out[k] = replacement;
      }
    }
    return out;
  }
  return replacement;
}

export function buildFuzzPayloads(
  rawUrl: string,
  method: string,
  body?: string
): FuzzMutationSpec[] {
  const upperMethod = method.toUpperCase();
  const hasBody = upperMethod !== 'GET' && upperMethod !== 'HEAD' && Boolean(body?.trim());

  let parsedBody: unknown = null;
  let bodyIsJson = false;
  if (hasBody && body) {
    try {
      parsedBody = JSON.parse(body);
      bodyIsJson = true;
    } catch {
      bodyIsJson = false;
    }
  }

  const appendParam = (paramVal: string): string => {
    try {
      const u = new URL(rawUrl);
      u.searchParams.set('fuzz', paramVal);
      return u.toString();
    } catch {
      const sep = rawUrl.includes('?') ? '&' : '?';
      return `${rawUrl}${sep}fuzz=${encodeURIComponent(paramVal)}`;
    }
  };

  const cases: FuzzMutationSpec[] = [
    {
      id: 'fuzz-no-auth',
      label: 'Missing Auth / Cookie Stripped',
      mutatedUrl: rawUrl,
      method: upperMethod,
      mutatedBody: hasBody ? body : undefined,
      stripAuth: true
    },
    {
      id: 'fuzz-sqli',
      label: "SQLi Probe (' OR 1=1 --)",
      mutatedUrl: appendParam("' OR 1=1 --"),
      method: upperMethod,
      mutatedBody: bodyIsJson
        ? JSON.stringify(mutateJsonValues(parsedBody, "' OR 1=1 --"))
        : hasBody
          ? "' OR 1=1 --"
          : undefined,
      stripAuth: false
    },
    {
      id: 'fuzz-xss',
      label: 'XSS Probe (<script>alert(1)</script>)',
      mutatedUrl: appendParam('<script>alert(1)</script>'),
      method: upperMethod,
      mutatedBody: bodyIsJson
        ? JSON.stringify(mutateJsonValues(parsedBody, '<script>alert(1)</script>'))
        : hasBody
          ? '<script>alert(1)</script>'
          : undefined,
      stripAuth: false
    },
    {
      id: 'fuzz-null',
      label: 'All Null / Empty Boundary',
      mutatedUrl: appendParam(''),
      method: upperMethod,
      mutatedBody: bodyIsJson
        ? JSON.stringify(mutateJsonValues(parsedBody, null))
        : hasBody
          ? '{}'
          : undefined,
      stripAuth: false
    },
    {
      id: 'fuzz-overflow',
      label: 'Long String Boundary (300 chars)',
      mutatedUrl: appendParam('A'.repeat(300)),
      method: upperMethod,
      mutatedBody: bodyIsJson
        ? JSON.stringify(mutateJsonValues(parsedBody, 'A'.repeat(300)))
        : hasBody
          ? 'A'.repeat(300)
          : undefined,
      stripAuth: false
    },
    {
      id: 'fuzz-neg-int',
      label: 'Negative / Extreme Number (-999999)',
      mutatedUrl: appendParam('-999999'),
      method: upperMethod,
      mutatedBody: bodyIsJson
        ? JSON.stringify(mutateJsonValues(parsedBody, -999999))
        : hasBody
          ? body
          : undefined,
      stripAuth: false
    }
  ];

  if (upperMethod !== 'GET' && upperMethod !== 'HEAD') {
    cases.push({
      id: 'fuzz-malformed-json',
      label: 'Malformed JSON Syntax',
      mutatedUrl: rawUrl,
      method: upperMethod,
      mutatedBody: '{"malformed": [1, 2,',
      stripAuth: false
    });
  }

  return cases;
}

function toBase64Url(jsonText: string): string {
  const bytes = new TextEncoder().encode(jsonText);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(segment: string): string {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((segment.length + 3) % 4);
  const bin = atob(padded);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function forgeTamperedJwt(
  token: string,
  patchedClaims: Record<string, unknown>,
  setAlgNone = false
): { ok: boolean; tamperedToken: string; error?: string } {
  const parts = token.trim().split('.');
  if (parts.length < 2) {
    return { ok: false, tamperedToken: token, error: 'Token must have header.payload segments' };
  }
  try {
    const header = JSON.parse(fromBase64Url(parts[0])) as Record<string, unknown>;
    const payload = JSON.parse(fromBase64Url(parts[1])) as Record<string, unknown>;

    const nextHeader = setAlgNone ? { ...header, alg: 'none' } : header;
    const nextPayload = { ...payload, ...patchedClaims };

    const h64 = toBase64Url(JSON.stringify(nextHeader));
    const p64 = toBase64Url(JSON.stringify(nextPayload));
    const sig = setAlgNone ? '' : 'sqa_tampered_sig';

    return {
      ok: true,
      tamperedToken: `${h64}.${p64}.${sig}`
    };
  } catch (err) {
    return {
      ok: false,
      tamperedToken: token,
      error: err instanceof Error ? err.message : 'Invalid base64url JWT structure'
    };
  }
}

export function gradeSecurityHeaders(
  url: string,
  rawHeaders: Record<string, string>
): SecurityHeaderGradeReport {
  const normalized: Record<string, string> = {};
  for (const [k, v] of Object.entries(rawHeaders)) {
    normalized[k.toLowerCase()] = v;
  }

  const findings: SecurityHeaderFinding[] = [];
  let score = 100;

  const isHttps = /^https:\/\//i.test(url);

  const csp = normalized['content-security-policy'] || '';
  if (!csp) {
    score -= 25;
    findings.push({
      header: 'Content-Security-Policy',
      present: false,
      value: '',
      status: 'fail',
      recommendation: 'Add a strict CSP header restricting script-src and object-src.'
    });
  } else if (/unsafe-inline|unsafe-eval|\*/i.test(csp)) {
    score -= 10;
    findings.push({
      header: 'Content-Security-Policy',
      present: true,
      value: csp,
      status: 'warn',
      recommendation: 'Avoid unsafe-inline, unsafe-eval, or wildcard sources in CSP.'
    });
  } else {
    findings.push({
      header: 'Content-Security-Policy',
      present: true,
      value: csp,
      status: 'pass',
      recommendation: 'CSP policy configured cleanly.'
    });
  }

  const hsts = normalized['strict-transport-security'] || '';
  if (isHttps && !hsts) {
    score -= 20;
    findings.push({
      header: 'Strict-Transport-Security',
      present: false,
      value: '',
      status: 'fail',
      recommendation: 'Set Strict-Transport-Security: max-age=31536000; includeSubDomains.'
    });
  } else {
    findings.push({
      header: 'Strict-Transport-Security',
      present: Boolean(hsts),
      value: hsts || (isHttps ? '' : 'N/A (HTTP origin)'),
      status: hsts || !isHttps ? 'pass' : 'warn',
      recommendation: isHttps ? 'HSTS enabled.' : 'Enable HSTS when deploying over HTTPS.'
    });
  }

  const xfo = normalized['x-frame-options'] || '';
  const hasFrameAncestors = /frame-ancestors/i.test(csp);
  if (!xfo && !hasFrameAncestors) {
    score -= 15;
    findings.push({
      header: 'X-Frame-Options',
      present: false,
      value: '',
      status: 'fail',
      recommendation: 'Add X-Frame-Options: DENY/SAMEORIGIN or CSP frame-ancestors.'
    });
  } else {
    findings.push({
      header: 'X-Frame-Options',
      present: true,
      value: xfo || 'CSP frame-ancestors',
      status: 'pass',
      recommendation: 'Clickjacking protection present.'
    });
  }

  const xcto = normalized['x-content-type-options'] || '';
  if (xcto.toLowerCase() !== 'nosniff') {
    score -= 10;
    findings.push({
      header: 'X-Content-Type-Options',
      present: Boolean(xcto),
      value: xcto,
      status: 'fail',
      recommendation: 'Set X-Content-Type-Options: nosniff.'
    });
  } else {
    findings.push({
      header: 'X-Content-Type-Options',
      present: true,
      value: xcto,
      status: 'pass',
      recommendation: 'MIME sniffing protection active.'
    });
  }

  const refPolicy = normalized['referrer-policy'] || '';
  if (!refPolicy) {
    score -= 10;
    findings.push({
      header: 'Referrer-Policy',
      present: false,
      value: '',
      status: 'warn',
      recommendation: 'Set Referrer-Policy: strict-origin-when-cross-origin.'
    });
  } else {
    findings.push({
      header: 'Referrer-Policy',
      present: true,
      value: refPolicy,
      status: 'pass',
      recommendation: 'Referrer Policy configured.'
    });
  }

  const permPolicy = normalized['permissions-policy'] || '';
  if (!permPolicy) {
    score -= 5;
    findings.push({
      header: 'Permissions-Policy',
      present: false,
      value: '',
      status: 'warn',
      recommendation: 'Restrict camera/mic/geolocation with Permissions-Policy.'
    });
  } else {
    findings.push({
      header: 'Permissions-Policy',
      present: true,
      value: permPolicy,
      status: 'pass',
      recommendation: 'Permissions-Policy present.'
    });
  }

  const acao = normalized['access-control-allow-origin'] || '';
  const acac = (normalized['access-control-allow-credentials'] || '').toLowerCase() === 'true';
  const corsWildcardRisk = acao.trim() === '*';
  if (corsWildcardRisk) {
    score -= acac ? 20 : 10;
    findings.push({
      header: 'Access-Control-Allow-Origin',
      present: true,
      value: acac ? `${acao} (with Credentials=true)` : acao,
      status: acac ? 'fail' : 'warn',
      recommendation:
        'Avoid wildcard Access-Control-Allow-Origin: * on authenticated or private endpoints.'
    });
  }

  const clamped = Math.max(0, Math.min(100, score));
  const grade: SecurityHeaderGradeReport['grade'] =
    clamped >= 85 ? 'A' : clamped >= 70 ? 'B' : clamped >= 55 ? 'C' : clamped >= 40 ? 'D' : 'F';

  return {
    url,
    grade,
    score: clamped,
    corsWildcardRisk,
    findings
  };
}

const THIRD_PARTY_HINT_RE =
  /google-analytics|googletagmanager|doubleclick|facebook|hotjar|intercom|mixpanel|segment|sentry|chrome-extension:/i;

export function groupConsoleErrors(
  logs: CapturedConsoleLog[],
  pageOrigin = ''
): ErrorTriageGroup[] {
  const buckets = new Map<string, ErrorTriageGroup>();

  for (const log of logs) {
    const fingerprint = log.message
      .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<UUID>')
      .replace(/\b\d+\b/g, '<N>')
      .slice(0, 140);

    const src = log.source || '';
    const isThirdParty =
      THIRD_PARTY_HINT_RE.test(src) ||
      THIRD_PARTY_HINT_RE.test(log.message) ||
      (Boolean(pageOrigin) && /^https?:\/\//i.test(src) && !src.startsWith(pageOrigin));

    const existing = buckets.get(fingerprint);
    if (existing) {
      existing.count += 1;
      existing.latestTimestamp = Math.max(existing.latestTimestamp, log.timestamp);
    } else {
      buckets.set(fingerprint, {
        fingerprint,
        sampleMessage: log.message,
        count: 1,
        party: isThirdParty ? 'third-party' : 'first-party',
        sourceHint: src || 'inline / page runtime',
        latestTimestamp: log.timestamp
      });
    }
  }

  return Array.from(buckets.values()).sort((a, b) => {
    if (a.party !== b.party) return a.party === 'first-party' ? -1 : 1;
    return b.count - a.count;
  });
}
