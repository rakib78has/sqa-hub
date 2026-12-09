import React, { useMemo, useState } from 'react';
import {
  Bot,
  GitCompare,
  Save,
  Search,
  Send,
  Trash2,
  UserCheck
} from 'lucide-react';
import type {
  FormDraftSnapshot,
  HubState,
  RoleSnapshot,
  SeoAuditReport,
  TrackerProvider
} from '../shared/types/module';
import { sendBgMessage } from '../shared/messaging/bridge';
import { updateHubState } from '../shared/storage/hubStorage';
import { computeLineDiff } from '../shared/utils/snapshotDiff';
import { TID } from '../shared/testids';

interface Props {
  mode: 'phase3-qa' | 'integrations';
  state: HubState;
  activeTabId: number | null;
  activeUrl: string;
  onStateChange: (next: HubState) => void;
  onToast: (msg: string) => void;
}

export const Phase3SidePanelTabs: React.FC<Props> = ({
  mode,
  state,
  activeTabId,
  activeUrl,
  onStateChange,
  onToast
}) => {
  const [seoReport, setSeoReport] = useState<SeoAuditReport | null>(null);
  const [roleName, setRoleName] = useState('');
  const [diffLeft, setDiffLeft] = useState('');
  const [diffRight, setDiffRight] = useState('');
  const [bddOutput, setBddOutput] = useState('');
  const [trackerProvider, setTrackerProvider] = useState<TrackerProvider>('trello');

  let urlKey = 'global';
  try {
    if (activeUrl) {
      const u = new URL(activeUrl);
      urlKey = `${u.origin}${u.pathname}`;
    }
  } catch {
    urlKey = 'global';
  }
  const savedDraft = state.formDrafts[urlKey];

  const diffLines = useMemo(() => {
    if (!diffLeft && !diffRight) return [];
    return computeLineDiff(diffLeft, diffRight);
  }, [diffLeft, diffRight]);

  const handleRunSeo = async () => {
    try {
      const res = await sendBgMessage<SeoAuditReport>({
        type: 'RUN_SEO_AUDIT',
        tabId: activeTabId ?? undefined
      });
      if (res && typeof res.title === 'string') {
        setSeoReport(res);
        onToast(`SEO Audit: ${res.issues.length} issue(s) found`);
      }
    } catch {
      onToast('Unable to run SEO audit on current tab.');
    }
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleName.trim()) return;
    const snap = await sendBgMessage<RoleSnapshot>({
      type: 'CAPTURE_ROLE_SNAPSHOT',
      tabId: activeTabId ?? undefined,
      name: roleName.trim()
    });
    if (snap?.id) {
      const next = await updateHubState((prev) => ({
        ...prev,
        roleSnapshots: [snap, ...prev.roleSnapshots]
      }));
      onStateChange(next);
      setRoleName('');
      onToast(`Saved Role Snapshot: ${snap.name}`);
    }
  };

  const handleApplyRole = async (snap: RoleSnapshot) => {
    await sendBgMessage({
      type: 'APPLY_ROLE_SNAPSHOT',
      tabId: activeTabId ?? undefined,
      snapshot: snap
    });
    onToast(`Switched session to ${snap.name}`);
  };

  const handleSaveDraft = async () => {
    const res = await sendBgMessage<FormDraftSnapshot>({
      type: 'CAPTURE_FORM_DRAFT',
      tabId: activeTabId ?? undefined
    });
    if (res?.fields) {
      const next = await updateHubState((prev) => ({
        ...prev,
        formDrafts: { ...prev.formDrafts, [res.urlKey]: res }
      }));
      onStateChange(next);
      onToast(`Saved ${res.fields.length} form field(s) for reload restore.`);
    }
  };

  const handleRestoreDraft = async () => {
    if (!savedDraft) return;
    const res = await sendBgMessage<{ ok: boolean; restoredCount?: number }>({
      type: 'RESTORE_FORM_DRAFT',
      tabId: activeTabId ?? undefined,
      fields: savedDraft.fields
    });
    onToast(`Restored ${res?.restoredCount ?? 0} form field(s).`);
  };

  const handleCaptureDomToDiff = async (side: 'left' | 'right') => {
    const res = await sendBgMessage<{ html?: string }>({
      type: 'CAPTURE_DOM_SNAPSHOT',
      tabId: activeTabId ?? undefined
    });
    if (res?.html) {
      if (side === 'left') setDiffLeft(res.html);
      else setDiffRight(res.html);
      onToast(`Captured live DOM into ${side === 'left' ? 'Baseline (A)' : 'Compare (B)'}`);
    }
  };

  const handleGenerateBdd = async () => {
    const res = await sendBgMessage<{ text: string; usedExternalAi: boolean }>({
      type: 'AI_SUGGEST_BDD',
      tabId: activeTabId ?? undefined
    });
    if (res?.text) {
      setBddOutput(res.text);
      onToast(
        res.usedExternalAi
          ? 'Generated Gherkin scenarios via external AI'
          : 'Generated Gherkin edge-case suite locally'
      );
    }
  };

  if (mode === 'phase3-qa') {
    return (
      <div className="space-y-4 text-xs" data-testid="phase3-qa-panel">
        {/* SEO & OG Share Preview Auditor */}
        <section className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-semibold text-slate-100">
              <Search className="w-3.5 h-3.5 text-emerald-400" />
              SEO &amp; Share Preview Auditor
            </span>
            <button
              type="button"
              data-testid={TID.sidepanel.phase3.runSeoAuditBtn}
              onClick={() => void handleRunSeo()}
              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium cursor-pointer"
            >
              Audit SEO
            </button>
          </div>
          {seoReport && (
            <div data-testid="seo-audit-results" className="space-y-2">
              {seoReport.hasNoIndex && (
                <div
                  data-testid={TID.sidepanel.phase3.seoNoindexAlert}
                  className="p-2 rounded bg-rose-950/50 border border-rose-500 text-rose-200 font-semibold"
                >
                  CRITICAL: robots &quot;noindex&quot; detected on page!
                </div>
              )}
              <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
                <div className="text-slate-400">Social OG Link Preview</div>
                <div className="font-semibold text-slate-100">
                  {seoReport.ogTitle || seoReport.title || '(No title)'}
                </div>
                <div className="text-slate-400">
                  {seoReport.ogDescription || seoReport.description || '(No description)'}
                </div>
                <div className="font-mono text-blue-400 truncate">{seoReport.url}</div>
              </div>
              {seoReport.issues.map((iss, i) => (
                <div key={i} className="text-amber-300">
                  • {iss}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Multi-Role Session Switcher */}
        <section className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
          <div className="flex items-center gap-1.5 font-semibold text-slate-100">
            <UserCheck className="w-3.5 h-3.5 text-blue-400" />
            Multi-Role Session Switcher
          </div>
          <form onSubmit={(e) => void handleSaveRole(e)} className="flex gap-1.5">
            <input
              type="text"
              data-testid={TID.sidepanel.phase3.roleNameInput}
              placeholder="Role name (e.g. Admin)"
              value={roleName}
              onChange={(e) => setRoleName(e.target.value)}
              className="flex-1 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700"
            />
            <button
              type="submit"
              data-testid={TID.sidepanel.phase3.roleSaveBtn}
              className="px-3 py-1.5 rounded bg-blue-600 text-white font-medium cursor-pointer"
            >
              Save Role
            </button>
          </form>
          <div className="space-y-1.5">
            {state.roleSnapshots.map((snap) => (
              <div
                key={snap.id}
                data-testid={TID.sidepanel.phase3.roleRow(snap.name)}
                className="p-2 rounded bg-slate-950 border border-slate-800 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-semibold truncate">{snap.name}</div>
                  <div className="font-mono text-slate-400">
                    {Object.keys(snap.localStorage).length} LS keys, {snap.cookies.length} cookies
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid={TID.sidepanel.phase3.roleApply(snap.name)}
                    onClick={() => void handleApplyRole(snap)}
                    className="px-2 py-1 rounded bg-emerald-600 text-white cursor-pointer"
                  >
                    Switch
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void updateHubState((prev) => ({
                        ...prev,
                        roleSnapshots: prev.roleSnapshots.filter((r) => r.id !== snap.id)
                      })).then(onStateChange)
                    }
                    className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Multi-Step Form Draft Saver */}
        <section className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
          <div className="flex items-center gap-1.5 font-semibold text-slate-100">
            <Save className="w-3.5 h-3.5 text-purple-400" />
            Multi-Step Form Draft Saver
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid={TID.sidepanel.phase3.formDraftSaveBtn}
              onClick={() => void handleSaveDraft()}
              className="py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-medium cursor-pointer"
            >
              Save Form Draft
            </button>
            <button
              type="button"
              data-testid={TID.sidepanel.phase3.formDraftRestoreBtn}
              disabled={!savedDraft}
              onClick={() => void handleRestoreDraft()}
              className="py-1.5 rounded-lg bg-slate-800 border border-slate-700 disabled:opacity-40 cursor-pointer"
            >
              Restore ({savedDraft?.fields.length ?? 0} fields)
            </button>
          </div>
        </section>

        {/* Snapshot Diff */}
        <section className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-semibold text-slate-100">
              <GitCompare className="w-3.5 h-3.5 text-amber-400" />
              API / DOM Snapshot Diff
            </span>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => void handleCaptureDomToDiff('left')}
                className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 cursor-pointer"
              >
                Cap A
              </button>
              <button
                type="button"
                onClick={() => void handleCaptureDomToDiff('right')}
                className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 cursor-pointer"
              >
                Cap B
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <textarea
              rows={3}
              data-testid={TID.sidepanel.phase3.diffLeft}
              placeholder="Baseline JSON / DOM A"
              value={diffLeft}
              onChange={(e) => setDiffLeft(e.target.value)}
              className="p-2 rounded bg-slate-950 border border-slate-700 font-mono"
            />
            <textarea
              rows={3}
              data-testid={TID.sidepanel.phase3.diffRight}
              placeholder="Compare JSON / DOM B"
              value={diffRight}
              onChange={(e) => setDiffRight(e.target.value)}
              className="p-2 rounded bg-slate-950 border border-slate-700 font-mono"
            />
          </div>
          {diffLines.length > 0 && (
            <div
              data-testid={TID.sidepanel.phase3.diffOutput}
              className="p-2 rounded bg-slate-950 border border-slate-800 font-mono max-h-[160px] overflow-auto space-y-0.5"
            >
              {diffLines.map((line, i) => (
                <div
                  key={i}
                  className={
                    line.kind === 'added'
                      ? 'text-emerald-400 bg-emerald-950/30 px-1'
                      : line.kind === 'removed'
                        ? 'text-rose-400 bg-rose-950/30 px-1'
                        : 'text-slate-400 px-1'
                  }
                >
                  {line.kind === 'added' ? '+ ' : line.kind === 'removed' ? '- ' : '  '}
                  {line.text}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  // mode === 'integrations'
  const patchTrackerProvider = <K extends keyof HubState['trackerConfig']>(
    provider: K,
    patch: Partial<HubState['trackerConfig'][K]>
  ) => {
    onStateChange({
      ...state,
      trackerConfig: {
        ...state.trackerConfig,
        [provider]: { ...state.trackerConfig[provider], ...patch }
      }
    });
    void updateHubState((prev) => ({
      ...prev,
      trackerConfig: {
        ...prev.trackerConfig,
        [provider]: { ...prev.trackerConfig[provider], ...patch }
      }
    }));
  };

  const patchAi = (patch: Partial<HubState['aiConfig']>) => {
    onStateChange({ ...state, aiConfig: { ...state.aiConfig, ...patch } });
    void updateHubState((prev) => ({
      ...prev,
      aiConfig: { ...prev.aiConfig, ...patch }
    }));
  };

  return (
    <div className="space-y-4 text-xs" data-testid="phase3-integrations-panel">
      {/* Tracker Config: Trello, Jira, GitHub, Slack */}
      <section className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
        <div className="flex items-center gap-1.5 font-semibold text-slate-100">
          <Send className="w-3.5 h-3.5 text-blue-400" />
          Bug Tracker Integrations (1-Click Push)
        </div>
        <div className="grid grid-cols-4 gap-1">
          {(['trello', 'jira', 'github', 'slack'] as TrackerProvider[]).map((p) => (
            <button
              key={p}
              type="button"
              data-testid={`tracker-config-tab-${p}`}
              onClick={() => setTrackerProvider(p)}
              className={`py-1 rounded capitalize cursor-pointer ${
                trackerProvider === p ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300'
              }`}
            >
              {p}
            </button>
          ))}
        </div>

        {trackerProvider === 'trello' && (
          <div className="space-y-1.5">
            <input
              type="text"
              data-testid={TID.sidepanel.integrations.trelloBaseUrlInput}
              placeholder="Trello API Base URL (https://api.trello.com)"
              value={state.trackerConfig.trello.apiBaseUrl}
              onChange={(e) => patchTrackerProvider('trello', { apiBaseUrl: e.target.value })}
              className="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
            />
            <input
              type="text"
              data-testid={TID.sidepanel.integrations.trelloKeyInput}
              placeholder="Trello API Key"
              value={state.trackerConfig.trello.apiKey}
              onChange={(e) => patchTrackerProvider('trello', { apiKey: e.target.value })}
              className="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
            />
            <input
              type="password"
              data-testid={TID.sidepanel.integrations.trelloTokenInput}
              placeholder="Trello Token"
              value={state.trackerConfig.trello.token}
              onChange={(e) => patchTrackerProvider('trello', { token: e.target.value })}
              className="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
            />
            <input
              type="text"
              data-testid={TID.sidepanel.integrations.trelloListIdInput}
              placeholder="Target List ID"
              value={state.trackerConfig.trello.listId}
              onChange={(e) => patchTrackerProvider('trello', { listId: e.target.value })}
              className="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
            />
          </div>
        )}

        {trackerProvider === 'jira' && (
          <div className="space-y-1.5">
            <input
              type="text"
              placeholder="Jira Site URL (https://team.atlassian.net)"
              value={state.trackerConfig.jira.baseUrl}
              onChange={(e) => patchTrackerProvider('jira', { baseUrl: e.target.value })}
              className="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
            />
            <input
              type="email"
              placeholder="Jira Email"
              value={state.trackerConfig.jira.email}
              onChange={(e) => patchTrackerProvider('jira', { email: e.target.value })}
              className="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700"
            />
            <input
              type="password"
              placeholder="Jira API Token"
              value={state.trackerConfig.jira.apiToken}
              onChange={(e) => patchTrackerProvider('jira', { apiToken: e.target.value })}
              className="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
            />
            <input
              type="text"
              placeholder="Project Key (e.g. QA)"
              value={state.trackerConfig.jira.projectKey}
              onChange={(e) => patchTrackerProvider('jira', { projectKey: e.target.value })}
              className="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
            />
          </div>
        )}

        {trackerProvider === 'github' && (
          <div className="space-y-1.5">
            <input
              type="text"
              placeholder="Owner (username/org)"
              value={state.trackerConfig.github.owner}
              onChange={(e) => patchTrackerProvider('github', { owner: e.target.value })}
              className="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
            />
            <input
              type="text"
              placeholder="Repo name"
              value={state.trackerConfig.github.repo}
              onChange={(e) => patchTrackerProvider('github', { repo: e.target.value })}
              className="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
            />
            <input
              type="password"
              placeholder="GitHub PAT Token"
              value={state.trackerConfig.github.token}
              onChange={(e) => patchTrackerProvider('github', { token: e.target.value })}
              className="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
            />
          </div>
        )}

        {trackerProvider === 'slack' && (
          <input
            type="text"
            placeholder="Slack Incoming Webhook URL"
            value={state.trackerConfig.slack.webhookUrl}
            onChange={(e) => patchTrackerProvider('slack', { webhookUrl: e.target.value })}
            className="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
          />
        )}
      </section>

      {/* AI Assistant (BYOK / Local Heuristic) */}
      <section className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 font-semibold text-slate-100">
            <Bot className="w-3.5 h-3.5 text-purple-400" />
            AI Edge-Case &amp; BDD Suggester
          </span>
          <button
            type="button"
            data-testid={TID.sidepanel.integrations.aiSuggestBddBtn}
            onClick={() => void handleGenerateBdd()}
            className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-medium cursor-pointer"
          >
            Generate BDD
          </button>
        </div>

        <select
          value={state.aiConfig.provider}
          onChange={(e) =>
            patchAi({ provider: e.target.value as HubState['aiConfig']['provider'] })
          }
          className="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700"
        >
          <option value="local-heuristic">Offline Local Heuristic (Free, Instant)</option>
          <option value="openai-compatible">OpenAI-Compatible BYOK / Local Ollama</option>
          <option value="gemini">Google Gemini BYOK</option>
        </select>

        {state.aiConfig.provider !== 'local-heuristic' && (
          <div className="space-y-1.5">
            <input
              type="text"
              placeholder="Custom Endpoint URL (optional)"
              value={state.aiConfig.endpointUrl}
              onChange={(e) => patchAi({ endpointUrl: e.target.value })}
              className="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
            />
            <input
              type="password"
              placeholder="API Key"
              value={state.aiConfig.apiKey}
              onChange={(e) => patchAi({ apiKey: e.target.value })}
              className="w-full px-2 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
            />
          </div>
        )}

        {bddOutput && (
          <pre
            data-testid={TID.sidepanel.integrations.aiBddOutput}
            className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 font-mono whitespace-pre-wrap max-h-[180px] overflow-auto"
          >
            {bddOutput}
          </pre>
        )}
      </section>
    </div>
  );
};
