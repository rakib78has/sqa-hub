import React, { useMemo, useState } from 'react';
import {
  Bug,
  Flame,
  KeyRound,
  Plus,
  Radio,
  Send,
  Trash2
} from 'lucide-react';
import type {
  ApiFuzzReport,
  CapturedConsoleLog,
  HubState,
  WsMockRule
} from '../shared/types/module';
import { toggleModuleEnabled, updateHubState } from '../shared/storage/hubStorage';
import { sendBgMessage, type ReplayResponse } from '../shared/messaging/bridge';
import { forgeTamperedJwt, groupConsoleErrors } from '../shared/utils/phase5ApiSecurity';
import { ToggleSwitch } from './ToggleSwitch';
import { TID } from '../shared/testids';

interface Phase5DevToolsTabsProps {
  subTab: 'security-fuzz' | 'ws-mock' | 'error-triage';
  state: HubState;
  consoleLogs: CapturedConsoleLog[];
  inspectedTabId?: number;
  defaultApiUrl: string;
  onStateChange: (next: HubState) => void;
  onToast: (msg: string) => void;
}

const SAMPLE_JWT =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyXzEiLCJyb2xlIjoidXNlciIsImV4cCI6NDEwMjQ0NDgwMH0.sig';

export const Phase5DevToolsTabs: React.FC<Phase5DevToolsTabsProps> = ({
  subTab,
  state,
  consoleLogs,
  inspectedTabId,
  defaultApiUrl,
  onStateChange,
  onToast
}) => {
  // 5A: API Fuzzing
  const [fuzzUrl, setFuzzUrl] = useState(defaultApiUrl || 'http://127.0.0.1:4173/api/profile');
  const [fuzzMethod, setFuzzMethod] = useState('GET');
  const [fuzzBody, setFuzzBody] = useState('{"userId": 101}');
  const [fuzzRunning, setFuzzRunning] = useState(false);
  const [fuzzReport, setFuzzReport] = useState<ApiFuzzReport | null>(null);

  // 5A: JWT Tamper Studio
  const [rawJwt, setRawJwt] = useState(SAMPLE_JWT);
  const [claimsPatchJson, setClaimsPatchJson] = useState('{"role": "admin"}');
  const [setAlgNone, setSetAlgNone] = useState(false);
  const [tamperedJwt, setTamperedJwt] = useState('');
  const [tamperReplayRes, setTamperReplayRes] = useState<ReplayResponse | null>(null);

  // 5C: WS Auto-Responder Mock + Push
  const [wsRuleName, setWsRuleName] = useState('');
  const [wsUrlPat, setWsUrlPat] = useState('ws-mock');
  const [wsTrigger, setWsTrigger] = useState('ping');
  const [wsReply, setWsReply] = useState('{"type":"pong","mocked":true}');
  const [wsDelay, setWsDelay] = useState(20);
  const [pushProto, setPushProto] = useState<'ws' | 'sse'>('ws');
  const [pushFilter, setPushFilter] = useState('');
  const [pushPayload, setPushPayload] = useState('{"event":"order_updated","status":"PAID"}');

  // 5C: Error Triage Filter
  const [triageFilter, setTriageFilter] = useState<'all' | 'first-party' | 'third-party'>('all');

  const errorGroups = useMemo(() => {
    const all = groupConsoleErrors(consoleLogs);
    if (triageFilter === 'all') return all;
    return all.filter((g) => g.party === triageFilter);
  }, [consoleLogs, triageFilter]);

  const handleRunFuzz = async (e: React.FormEvent) => {
    e.preventDefault();
    setFuzzRunning(true);
    try {
      const res = await sendBgMessage<ApiFuzzReport>({
        type: 'RUN_API_FUZZ',
        url: fuzzUrl.trim(),
        method: fuzzMethod,
        headers: { 'Content-Type': 'application/json' },
        body: fuzzMethod !== 'GET' ? fuzzBody : undefined
      });
      setFuzzReport(res);
      onToast(`Fuzzed ${res.totalCases} cases (${res.serverErrors} 5xx crashes)`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Fuzz failed');
    } finally {
      setFuzzRunning(false);
    }
  };

  const handleForgeJwt = () => {
    try {
      const patch = JSON.parse(claimsPatchJson) as Record<string, unknown>;
      const forged = forgeTamperedJwt(rawJwt, patch, setAlgNone);
      if (!forged.ok) {
        onToast(forged.error || 'Could not forge JWT');
        return;
      }
      setTamperedJwt(forged.tamperedToken);
      onToast('Forged tampered JWT token!');
    } catch {
      onToast('Claims Patch must be valid JSON.');
    }
  };

  const handleReplayTamperedJwt = async () => {
    const tokenToSend = tamperedJwt || rawJwt;
    const res = await sendBgMessage<ReplayResponse>({
      type: 'REPLAY_HTTP_REQUEST',
      url: fuzzUrl.trim(),
      method: fuzzMethod,
      headers: {
        Authorization: `Bearer ${tokenToSend}`
      }
    });
    setTamperReplayRes(res);
    onToast(`Tampered Auth Replay -> HTTP ${res.status}`);
  };

  const handleAddWsMock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wsReply.trim()) return;
    const rule: WsMockRule = {
      id: `wsm-${Date.now()}`,
      name: wsRuleName.trim() || `WS Mock: ${wsUrlPat || 'all'}`,
      enabled: true,
      urlPattern: wsUrlPat.trim(),
      triggerOnSendContains: wsTrigger.trim(),
      responsePayload: wsReply,
      delayMs: wsDelay
    };
    const nextModules = {
      ...state.modules,
      'ws-mocker': { ...state.modules['ws-mocker'], enabled: true }
    };
    onStateChange({ ...state, modules: nextModules, wsMocks: [rule, ...state.wsMocks] });
    setWsRuleName('');
    await updateHubState((prev) => ({
      ...prev,
      modules: {
        ...prev.modules,
        'ws-mocker': { ...prev.modules['ws-mocker'], enabled: true }
      },
      wsMocks: [rule, ...prev.wsMocks]
    }));
    onToast(`Added WS Auto-Responder: ${rule.name}`);
  };

  const handleDeleteWsMock = async (id: string) => {
    onStateChange({ ...state, wsMocks: state.wsMocks.filter((r) => r.id !== id) });
    await updateHubState((prev) => ({
      ...prev,
      wsMocks: prev.wsMocks.filter((r) => r.id !== id)
    }));
  };

  const handlePushFakeFrame = async () => {
    await sendBgMessage({
      type: 'PUSH_FAKE_WS_EVENT',
      tabId: inspectedTabId,
      urlFilter: pushFilter,
      payload: pushPayload,
      protocol: pushProto
    });
    onToast(`Injected fake ${pushProto.toUpperCase()} server frame`);
  };

  if (subTab === 'security-fuzz') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        {/* API Fuzzer */}
        <section className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Flame className="w-4 h-4 text-rose-400" />
            <span>API Negative Payload & Crash Fuzzer</span>
          </div>
          <form onSubmit={(e) => void handleRunFuzz(e)} className="space-y-2">
            <div className="flex gap-1.5">
              <select
                data-testid="fuzz-method-select"
                value={fuzzMethod}
                onChange={(e) => setFuzzMethod(e.target.value)}
                className="px-2 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
              >
                <option>GET</option>
                <option>POST</option>
                <option>PUT</option>
              </select>
              <input
                type="text"
                data-testid={TID.devtools.securityFuzz.urlInput}
                value={fuzzUrl}
                onChange={(e) => setFuzzUrl(e.target.value)}
                className="flex-1 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
              />
            </div>
            {fuzzMethod !== 'GET' && (
              <textarea
                rows={2}
                data-testid="fuzz-body-input"
                value={fuzzBody}
                onChange={(e) => setFuzzBody(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
              />
            )}
            <button
              type="submit"
              data-testid={TID.devtools.securityFuzz.runBtn}
              disabled={fuzzRunning}
              className="w-full py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer"
            >
              {fuzzRunning ? 'Fuzzing...' : 'Run Boundary / SQLi / XSS Fuzz Suite'}
            </button>
          </form>

          {fuzzReport && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between p-2 rounded bg-slate-950 border border-slate-800 font-mono">
                <span>Cases Run: {fuzzReport.totalCases}</span>
                <span
                  data-testid={TID.devtools.securityFuzz.crashCount}
                  className={
                    fuzzReport.serverErrors > 0 ? 'text-rose-400 font-bold' : 'text-emerald-400'
                  }
                >
                  5xx / Crashes: {fuzzReport.serverErrors}
                </span>
              </div>
              <div className="max-h-56 overflow-y-auto space-y-1">
                {fuzzReport.results.map((r) => (
                  <div
                    key={r.id}
                    data-testid={TID.devtools.securityFuzz.caseRow}
                    className={`p-2 rounded border font-mono text-[11px] flex items-center justify-between gap-2 ${
                      r.flagged5xx
                        ? 'bg-rose-950/30 border-rose-500/40 text-rose-200'
                        : 'bg-slate-950 border-slate-800 text-slate-300'
                    }`}
                  >
                    <span className="truncate">{r.label}</span>
                    <span>
                      {r.status} ({r.durationMs}ms)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* JWT Tamper & Auth Replay */}
        <section className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <KeyRound className="w-4 h-4 text-amber-400" />
            <span>JWT Tamper & IDOR Replay Studio</span>
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Original Bearer JWT</label>
            <textarea
              rows={2}
              data-testid="jwt-raw-input"
              value={rawJwt}
              onChange={(e) => setRawJwt(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Override Claims (JSON)</label>
            <input
              type="text"
              data-testid={TID.devtools.securityFuzz.jwtPatchInput}
              value={claimsPatchJson}
              onChange={(e) => setClaimsPatchJson(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
            />
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              data-testid="jwt-alg-none-checkbox"
              checked={setAlgNone}
              onChange={(e) => setSetAlgNone(e.target.checked)}
            />
            <span>Force header alg=&quot;none&quot; unsigned test</span>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid={TID.devtools.securityFuzz.jwtForgeBtn}
              onClick={handleForgeJwt}
              className="py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold cursor-pointer"
            >
              Forge JWT
            </button>
            <button
              type="button"
              data-testid={TID.devtools.securityFuzz.jwtReplayBtn}
              onClick={() => void handleReplayTamperedJwt()}
              className="py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold cursor-pointer"
            >
              Replay w/ Bearer
            </button>
          </div>
          {tamperedJwt && (
            <pre
              data-testid={TID.devtools.securityFuzz.jwtTamperedOutput}
              className="p-2 rounded bg-slate-950 border border-amber-500/40 font-mono text-[11px] break-all whitespace-pre-wrap"
            >
              {tamperedJwt}
            </pre>
          )}
          {tamperReplayRes && (
            <div
              data-testid={TID.devtools.securityFuzz.jwtReplayStatus}
              className="p-2 rounded bg-slate-950 border border-slate-800 font-mono text-[11px]"
            >
              Replay Status: {tamperReplayRes.status} ({tamperReplayRes.durationMs}ms) —{' '}
              {tamperReplayRes.body.slice(0, 120)}
            </div>
          )}
        </section>
      </div>
    );
  }

  if (subTab === 'ws-mock') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        <section className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <Radio className="w-4 h-4 text-violet-400" />
              <span>WebSocket Auto-Responder Rules</span>
            </div>
            <ToggleSwitch
              checked={Boolean(state.modules['ws-mocker']?.enabled)}
              onChange={() => void toggleModuleEnabled('ws-mocker').then(onStateChange)}
              label="Toggle WS Mocker"
              testId={TID.devtools.moduleToggle('ws-mocker')}
            />
          </div>
          <form onSubmit={(e) => void handleAddWsMock(e)} className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                data-testid={TID.devtools.wsMock.urlInput}
                value={wsUrlPat}
                onChange={(e) => setWsUrlPat(e.target.value)}
                placeholder="URL filter (e.g. ws-mock)"
                className="px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
              />
              <input
                type="text"
                data-testid={TID.devtools.wsMock.triggerInput}
                value={wsTrigger}
                onChange={(e) => setWsTrigger(e.target.value)}
                placeholder="Match sent msg (optional)"
                className="px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
              />
            </div>
            <textarea
              rows={2}
              data-testid={TID.devtools.wsMock.replyInput}
              value={wsReply}
              onChange={(e) => setWsReply(e.target.value)}
              placeholder="Mock server response frame..."
              className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
            />
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Rule name (optional)"
                value={wsRuleName}
                onChange={(e) => setWsRuleName(e.target.value)}
                className="flex-1 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700"
              />
              <input
                type="number"
                min={0}
                value={wsDelay}
                onChange={(e) => setWsDelay(Number(e.target.value) || 0)}
                className="w-20 px-2 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
              />
              <button
                type="submit"
                data-testid={TID.devtools.wsMock.saveBtn}
                className="px-3 py-1.5 rounded bg-violet-600 hover:bg-violet-500 text-white font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Save Rule
              </button>
            </div>
          </form>

          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            {state.wsMocks.map((rule) => (
              <div
                key={rule.id}
                data-testid={TID.devtools.wsMock.row(rule.urlPattern)}
                className="p-2 rounded bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 font-mono text-[11px]"
              >
                <div className="min-w-0">
                  <div className="text-slate-100 truncate">{rule.name}</div>
                  <div className="text-slate-400 truncate">
                    {rule.urlPattern || '*'} → {rule.responsePayload}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeleteWsMock(rule.id)}
                  className="text-slate-400 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
          <div className="font-semibold text-sm">Push Fake Incoming WS / SSE Server Frame</div>
          <div className="flex gap-2">
            <select
              value={pushProto}
              onChange={(e) => setPushProto(e.target.value as 'ws' | 'sse')}
              className="px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
            >
              <option value="ws">WebSocket</option>
              <option value="sse">SSE</option>
            </select>
            <input
              type="text"
              value={pushFilter}
              onChange={(e) => setPushFilter(e.target.value)}
              placeholder="URL filter (optional)"
              className="flex-1 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
            />
          </div>
          <textarea
            rows={3}
            data-testid="ws-push-payload-input"
            value={pushPayload}
            onChange={(e) => setPushPayload(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
          />
          <button
            type="button"
            data-testid="ws-push-fake-btn"
            onClick={() => void handlePushFakeFrame()}
            className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            Inject Fake Server Event into Page
          </button>
        </section>
      </div>
    );
  }

  // subTab === 'error-triage'
  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold text-sm">
          <Bug className="w-4 h-4 text-rose-400" />
          <span>First-Party Console Error Triage ({errorGroups.length} unique groups)</span>
        </div>
        <div className="flex gap-1.5">
          {(['all', 'first-party', 'third-party'] as const).map((f) => (
            <button
              key={f}
              type="button"
              data-testid={`triage-filter-${f}`}
              onClick={() => setTriageFilter(f)}
              className={`px-2.5 py-1 rounded border cursor-pointer capitalize ${
                triageFilter === f
                  ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                  : 'bg-slate-900 border-slate-800 text-slate-400'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {errorGroups.length === 0 ? (
        <div className="p-6 text-center text-slate-500 border border-dashed border-slate-800 rounded-xl">
          No console errors or warnings match the selected filter.
        </div>
      ) : (
        <div className="space-y-2 max-h-[380px] overflow-y-auto">
          {errorGroups.map((g, idx) => (
            <div
              key={idx}
              data-testid={TID.devtools.errorTriage.groupRow}
              className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-1 font-mono"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                    g.party === 'first-party'
                      ? 'bg-rose-500/20 text-rose-300'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {g.party}
                </span>
                <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300">
                  x{g.count}
                </span>
              </div>
              <div className="text-slate-100 break-all">{g.fingerprint}</div>
              <div className="text-[11px] text-slate-400">Source: {g.sourceHint}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
