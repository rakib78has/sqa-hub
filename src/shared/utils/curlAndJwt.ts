import type { BugReportContext, CapturedNetworkLog } from '../types/module';

export function toCurlCommand(req: Pick<CapturedNetworkLog, 'url' | 'method' | 'requestHeaders' | 'requestBodySnippet'>): string {
  const parts = [`curl -X ${req.method.toUpperCase()} '${req.url.replace(/'/g, "'\\''")}'`];

  if (req.requestHeaders) {
    for (const [k, v] of Object.entries(req.requestHeaders)) {
      parts.push(`  -H '${k}: ${v.replace(/'/g, "'\\''")}'`);
    }
  }

  if (req.requestBodySnippet && req.method.toUpperCase() !== 'GET') {
    parts.push(`  --data-raw '${req.requestBodySnippet.replace(/'/g, "'\\''")}'`);
  }

  return parts.join(' \\\n');
}

export interface DecodedJwt {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  isExpired: boolean;
  expiresAtIso: string | null;
}

function base64UrlDecode(segment: string): string {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
  const bin = atob(padded);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function decodeJwt(token: string): DecodedJwt | null {
  const clean = token.replace(/^Bearer\s+/i, '').trim();
  const segments = clean.split('.');
  if (segments.length !== 3) return null;

  try {
    const header = JSON.parse(base64UrlDecode(segments[0])) as Record<string, unknown>;
    const payload = JSON.parse(base64UrlDecode(segments[1])) as Record<string, unknown>;
    const exp = typeof payload.exp === 'number' ? payload.exp : null;
    const expiresAtIso = exp ? new Date(exp * 1000).toISOString() : null;
    const isExpired = exp ? exp * 1000 < Date.now() : false;
    return { header, payload, isExpired, expiresAtIso };
  } catch {
    return null;
  }
}

export function formatBugReportMarkdown(ctx: BugReportContext): string {
  const lines: string[] = [
    `## Bug Report Context (SQA Hub)`,
    `- **URL:** ${ctx.url}`,
    `- **Title:** ${ctx.title || 'N/A'}`,
    `- **Timestamp:** ${ctx.timestampIso}`,
    `- **Viewport:** ${ctx.viewport.width}x${ctx.viewport.height}`,
    `- **User Agent:** \`${ctx.userAgent}\``,
    `- **Active Mocks:** ${ctx.activeMocks.length > 0 ? ctx.activeMocks.join(', ') : 'None'}`,
    ``,
    `### Console Errors (${ctx.consoleErrors.length})`
  ];

  if (ctx.consoleErrors.length === 0) {
    lines.push(`_No console errors captured._`);
  } else {
    for (const err of ctx.consoleErrors.slice(0, 15)) {
      lines.push(`- \`[${err.level}]\` ${err.message}`);
    }
  }

  lines.push(``, `### Failed Network Requests (${ctx.failedRequests.length})`);
  if (ctx.failedRequests.length === 0) {
    lines.push(`_No 4xx/5xx or failed network calls captured._`);
  } else {
    for (const req of ctx.failedRequests.slice(0, 15)) {
      lines.push(
        `- \`${req.method} ${req.url}\` -> **${req.status || 'ERR'}** (${req.durationMs}ms)${req.mocked ? ' [MOCKED]' : ''}`
      );
    }
  }

  if (ctx.slowRequests.length > 0) {
    lines.push(``, `### Slow Requests (${ctx.slowRequests.length})`);
    for (const req of ctx.slowRequests.slice(0, 10)) {
      lines.push(`- \`${req.method} ${req.url}\` -> ${req.status} (**${req.durationMs}ms**)`);
    }
  }

  if (ctx.flightSteps && ctx.flightSteps.length > 0) {
    lines.push(``, `### Flight Recorder — Recent Steps (${ctx.flightSteps.length})`);
    ctx.flightSteps.slice(-15).forEach((step, idx) => {
      lines.push(
        `${idx + 1}. **${step.action.toUpperCase()}** \`${step.target}\`${step.detail ? ` (${step.detail})` : ''}`
      );
    });
  }

  return lines.join('\n');
}

export function formatBugReportJira(ctx: BugReportContext): string {
  const lines: string[] = [
    `h3. Bug Environment & Context (SQA Hub)`,
    `* *URL:* ${ctx.url}`,
    `* *Viewport:* ${ctx.viewport.width}x${ctx.viewport.height}`,
    `* *Timestamp:* ${ctx.timestampIso}`,
    `* *User Agent:* {{${ctx.userAgent}}}`,
    ``,
    `h4. Console Errors (${ctx.consoleErrors.length})`
  ];

  if (ctx.consoleErrors.length === 0) {
    lines.push(`_None_`);
  } else {
    lines.push(`{code}`);
    for (const err of ctx.consoleErrors.slice(0, 15)) {
      lines.push(`[${err.level}] ${err.message}`);
    }
    lines.push(`{code}`);
  }

  lines.push(``, `h4. Failed Requests (${ctx.failedRequests.length})`);
  if (ctx.failedRequests.length === 0) {
    lines.push(`_None_`);
  } else {
    for (const req of ctx.failedRequests.slice(0, 15)) {
      lines.push(`* {{${req.method} ${req.url}}} -> *${req.status || 'ERR'}* (${req.durationMs}ms)`);
    }
  }

  return lines.join('\n');
}
