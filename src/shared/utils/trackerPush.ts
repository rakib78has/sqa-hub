import type {
  TrackerIntegrationConfig,
  TrackerProvider,
  TrackerPushResult
} from '../types/module';

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mime = /data:([^;]+)/.exec(header || '')?.[1] || 'image/png';
  const binary = atob(base64 || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export function buildSlackPayload(title: string, description: string): Record<string, unknown> {
  return {
    text: `*${title}*\n${description.slice(0, 2800)}`
  };
}

export function buildGitHubIssuePayload(title: string, description: string): Record<string, unknown> {
  return {
    title,
    body: description,
    labels: ['bug', 'sqa-hub']
  };
}

export function buildJiraIssuePayload(
  projectKey: string,
  issueType: string,
  title: string,
  description: string
): Record<string, unknown> {
  return {
    fields: {
      project: { key: projectKey },
      summary: title,
      issuetype: { name: issueType || 'Bug' },
      description: {
        type: 'doc',
        version: 1,
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: description.slice(0, 15000) }]
          }
        ]
      }
    }
  };
}

export async function pushToIssueTracker(
  provider: TrackerProvider,
  cfg: TrackerIntegrationConfig,
  title: string,
  description: string,
  screenshotDataUrl?: string
): Promise<TrackerPushResult> {
  try {
    if (provider === 'trello') {
      const { apiBaseUrl, apiKey, token, listId } = cfg.trello;
      if (!apiKey || !token || !listId) {
        return {
          ok: false,
          provider,
          error: 'Trello API Key, Token, and List ID are required.'
        };
      }
      const base = (apiBaseUrl || 'https://api.trello.com').replace(/\/$/, '');
      const cardUrl = `${base}/1/cards?idList=${encodeURIComponent(listId)}&key=${encodeURIComponent(
        apiKey
      )}&token=${encodeURIComponent(token)}`;
      const res = await fetch(cardUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: title, desc: description })
      });
      if (!res.ok) {
        return { ok: false, provider, error: `Trello returned ${res.status}` };
      }
      const card = (await res.json()) as { id?: string; shortUrl?: string; url?: string };

      if (card.id && screenshotDataUrl?.startsWith('data:image/')) {
        const fd = new FormData();
        fd.append('file', dataUrlToBlob(screenshotDataUrl), 'sqa-hub-screenshot.png');
        fd.append('name', 'SQA Hub Screenshot');
        await fetch(
          `${base}/1/cards/${encodeURIComponent(card.id)}/attachments?key=${encodeURIComponent(
            apiKey
          )}&token=${encodeURIComponent(token)}`,
          { method: 'POST', body: fd }
        ).catch(() => {});
      }

      return {
        ok: true,
        provider,
        id: card.id,
        issueUrl: card.shortUrl || card.url
      };
    }

    if (provider === 'github') {
      const { apiBaseUrl, owner, repo, token } = cfg.github;
      if (!owner || !repo || !token) {
        return { ok: false, provider, error: 'GitHub owner, repo, and token are required.' };
      }
      const base = (apiBaseUrl || 'https://api.github.com').replace(/\/$/, '');
      const res = await fetch(`${base}/repos/${owner}/${repo}/issues`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(buildGitHubIssuePayload(title, description))
      });
      if (!res.ok) {
        return { ok: false, provider, error: `GitHub returned ${res.status}` };
      }
      const issue = (await res.json()) as { number?: number; html_url?: string };
      return {
        ok: true,
        provider,
        id: issue.number ? `#${issue.number}` : undefined,
        issueUrl: issue.html_url
      };
    }

    if (provider === 'jira') {
      const { baseUrl, email, apiToken, projectKey, issueType } = cfg.jira;
      if (!baseUrl || !email || !apiToken || !projectKey) {
        return {
          ok: false,
          provider,
          error: 'Jira URL, email, API token, and project key are required.'
        };
      }
      const base = baseUrl.replace(/\/$/, '');
      const auth = btoa(`${email}:${apiToken}`);
      const res = await fetch(`${base}/rest/api/3/issue`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          Accept: 'application/json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(buildJiraIssuePayload(projectKey, issueType, title, description))
      });
      if (!res.ok) {
        return { ok: false, provider, error: `Jira returned ${res.status}` };
      }
      const data = (await res.json()) as { key?: string; self?: string };
      return {
        ok: true,
        provider,
        id: data.key,
        issueUrl: data.key ? `${base}/browse/${data.key}` : data.self
      };
    }

    // Slack webhook
    if (!cfg.slack.webhookUrl) {
      return { ok: false, provider, error: 'Slack Incoming Webhook URL is required.' };
    }
    const res = await fetch(cfg.slack.webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildSlackPayload(title, description))
    });
    if (!res.ok) {
      return { ok: false, provider, error: `Slack returned ${res.status}` };
    }
    return { ok: true, provider, id: 'slack-sent' };
  } catch (err) {
    return {
      ok: false,
      provider,
      error: err instanceof Error ? err.message : 'Tracker push failed'
    };
  }
}
