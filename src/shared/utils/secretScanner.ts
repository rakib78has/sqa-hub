import type { SecretFinding } from '../types/module';

export function maskSecret(raw: string): string {
  const clean = raw.trim();
  if (clean.length <= 8) return '****';
  return `${clean.slice(0, 4)}****${clean.slice(-4)}`;
}

interface PatternSpec {
  kind: SecretFinding['kind'];
  severity: SecretFinding['severity'];
  regex: RegExp;
}

const SECRET_PATTERNS: PatternSpec[] = [
  {
    kind: 'private-key',
    severity: 'high',
    regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g
  },
  {
    kind: 'aws-key',
    severity: 'high',
    regex: /\bAKIA[0-9A-Z]{16}\b/g
  },
  {
    kind: 'stripe-key',
    severity: 'high',
    regex: /\bsk_(?:live|test)_[0-9a-zA-Z]{12,}\b/g
  },
  {
    kind: 'github-token',
    severity: 'high',
    regex: /\bgh[pousr]_[A-Za-z0-9]{16,}\b/g
  },
  {
    kind: 'jwt',
    severity: 'medium',
    regex: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g
  },
  {
    kind: 'credential',
    severity: 'high',
    regex: /(?:api_?key|secret_?key|password|passwd|auth_?token)\s*[:=]\s*['"][^'"]{6,}['"]/gi
  },
  {
    kind: 'pii-phone',
    severity: 'low',
    regex: /\b(?:\+?88)?01[3-9]\d{8}\b/g
  },
  {
    kind: 'pii-email',
    severity: 'low',
    regex: /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g
  }
];

export function scanTextForSecrets(text: string, source: string): SecretFinding[] {
  if (!text) return [];
  const findings: SecretFinding[] = [];
  const seen = new Set<string>();

  for (const spec of SECRET_PATTERNS) {
    spec.regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = spec.regex.exec(text)) !== null) {
      const value = match[0];
      const dedupeKey = `${spec.kind}:${source}:${value}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      findings.push({
        id: `${spec.kind}-${findings.length + 1}`,
        kind: spec.kind,
        severity: spec.severity,
        source,
        maskedMatch: maskSecret(value)
      });

      if (findings.length >= 50) return findings;
    }
  }

  return findings;
}
