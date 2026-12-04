import type { AiAssistantConfig, BugReportContext } from '../types/module';

export function polishBugReportLocally(ctx: BugReportContext): string {
  const firstErr = ctx.consoleErrors[0]?.message;
  const firstFail = ctx.failedRequests[0];

  const suspectedCause = firstFail
    ? firstFail.status === 401 || firstFail.status === 403
      ? 'Authentication / authorization token missing, expired, or lacking permissions.'
      : firstFail.status >= 500
        ? 'Backend server returned a 5xx error; check server stack trace & payload validation.'
        : 'Client sent invalid request or endpoint returned 4xx.'
    : firstErr
      ? `Uncaught frontend JS exception ("${firstErr.slice(0, 120)}").`
      : 'Check visual state or network latency on target page.';

  const titleHint = firstFail
    ? `[BUG] ${firstFail.method} ${new URL(firstFail.url, 'http://localhost').pathname} failed with ${firstFail.status || 'network error'}`
    : firstErr
      ? `[BUG] Runtime error: ${firstErr.slice(0, 70)}`
      : `[BUG] Issue observed on ${ctx.title || ctx.url}`;

  return [
    `### ${titleHint}`,
    ``,
    `**Environment:** ${ctx.url} (${ctx.viewport.width}x${ctx.viewport.height})`,
    `**Suspected Root Cause:** ${suspectedCause}`,
    ``,
    `**Steps to Reproduce:**`,
    `1. Navigate to \`${ctx.url}\``,
    `2. Trigger the action associated with ${firstFail ? `\`${firstFail.method} ${firstFail.url}\`` : 'the current screen'}`,
    `3. Observe the error state`,
    ``,
    `**Expected Result:** Operation completes with 2xx status and zero console errors.`,
    `**Actual Result:** ${ctx.failedRequests.length} failed API calls, ${ctx.consoleErrors.length} console errors.`
  ].join('\n');
}

export function suggestBddEdgeCasesLocally(
  fields: Array<{ name: string; type: string; placeholder?: string }>
): string {
  if (fields.length === 0) {
    return `Feature: Page Validation\n  Scenario: Submit with empty required controls\n    When the user submits without input\n    Then inline validation errors should appear`;
  }

  const scenarios = fields.slice(0, 6).map((f) => {
    const label = f.name || f.placeholder || f.type;
    if (f.type === 'email') {
      return `  Scenario: Invalid email boundary on "${label}"\n    When the user enters "invalid@@test"\n    Then email validation should reject submission`;
    }
    if (f.type === 'tel') {
      return `  Scenario: Invalid phone format on "${label}"\n    When the user enters "123" or non-digits\n    Then phone format validation should block submission`;
    }
    if (f.type === 'number') {
      return `  Scenario: Negative or zero boundary on "${label}"\n    When the user enters "-1"\n    Then numeric constraint error should be displayed`;
    }
    return `  Scenario: Whitespace & 256+ char boundary on "${label}"\n    When the user enters "   " or 260 characters\n    Then the input should trim/truncate and validate cleanly`;
  });

  return [`Feature: Automated Edge-Case Suite (SQA Hub)`, ...scenarios].join('\n\n');
}

export async function generateAiText(
  cfg: AiAssistantConfig,
  systemPrompt: string,
  userPrompt: string,
  fallbackFn: () => string
): Promise<{ text: string; usedExternalAi: boolean }> {
  if (cfg.provider === 'local-heuristic' || !cfg.apiKey.trim()) {
    return { text: fallbackFn(), usedExternalAi: false };
  }

  try {
    if (cfg.provider === 'gemini') {
      const endpoint =
        cfg.endpointUrl.trim() ||
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          cfg.model || 'gemini-2.5-flash'
        )}:generateContent?key=${encodeURIComponent(cfg.apiKey.trim())}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }]
        })
      });
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return { text, usedExternalAi: true };
    } else {
      const endpoint = cfg.endpointUrl.trim() || 'https://api.openai.com/v1/chat/completions';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.apiKey.trim()}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: cfg.model || 'gpt-4o-mini',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
          ]
        })
      });
      if (!res.ok) throw new Error(`LLM HTTP ${res.status}`);
      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = json.choices?.[0]?.message?.content;
      if (text) return { text, usedExternalAi: true };
    }
  } catch {
    // Graceful fallback to local heuristic output
  }

  return { text: fallbackFn(), usedExternalAi: false };
}
