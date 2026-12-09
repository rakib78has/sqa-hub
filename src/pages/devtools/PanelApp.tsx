import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bug,
  Copy,
  Database,
  Download,
  FileJson,
  Flame,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Shield,
  Trash2,
  Wifi,
  Zap
} from 'lucide-react';
import { DEFAULT_HUB_STATE } from '../../shared/registry/builtInModules';
import type {
  ApiBurstResult,
  ApiMockRule,
  BugReportContext,
  CapturedAnalyticsEvent,
  CapturedConsoleLog,
  CapturedNetworkLog,
  CapturedRealtimeEvent,
  DeadClickEvent,
  FlightStepEvent,
  HeaderRule,
  HttpMethod,
  HubState
} from '../../shared/types/module';
import {
  getHubState,
  subscribeHubState,
  updateHubState
} from '../../shared/storage/hubStorage';
import {
  sendBgMessage,
  type PageStorageResponse,
  type ReplayResponse,
  type TabTelemetryResponse
} from '../../shared/messaging/bridge';
import {
  decodeJwt,
  formatBugReportJira,
  formatBugReportMarkdown,
  toCurlCommand
} from '../../shared/utils/curlAndJwt';
import { buildHarArchive } from '../../shared/utils/harExporter';
import { ToggleSwitch } from '../../components/ToggleSwitch';
import { Phase3DevToolsTabs } from '../../components/Phase3DevToolsTabs';
import { Phase5DevToolsTabs } from '../../components/Phase5DevToolsTabs';
import { TID, type DevToolsSubTab } from '../../shared/testids';

function getInspectedTabId(): number | undefined {
  if (typeof chrome !== 'undefined' && chrome.devtools?.inspectedWindow?.tabId) {
    return chrome.devtools.inspectedWindow.tabId;
  }
  return undefined;
}

export const PanelApp: React.FC = () => {
  const [state, setState] = useState<HubState>(DEFAULT_HUB_STATE);
  const [subTab, setSubTab] = useState<DevToolsSubTab>('network');
  const [toast, setToast] = useState<string | null>(null);

  // Telemetry
  const [bgNetworkLogs, setBgNetworkLogs] = useState<CapturedNetworkLog[]>([]);
  const [dtNetworkLogs, setDtNetworkLogs] = useState<CapturedNetworkLog[]>([]);
  const [consoleLogs, setConsoleLogs] = useState<CapturedConsoleLog[]>([]);
  const [realtimeEvents, setRealtimeEvents] = useState<CapturedRealtimeEvent[]>([]);
  const [analyticsEvents, setAnalyticsEvents] = useState<CapturedAnalyticsEvent[]>([]);
  const [flightSteps, setFlightSteps] = useState<FlightStepEvent[]>([]);
  const [deadClicks, setDeadClicks] = useState<DeadClickEvent[]>([]);
  const [netFilter, setNetFilter] = useState<'all' | 'failed' | 'slow'>('all');

  // API Burst Tester
  const [burstCount, setBurstCount] = useState(10);
  const [burstConcurrency, setBurstConcurrency] = useState(5);
  const [burstRunning, setBurstRunning] = useState(false);
  const [burstResult, setBurstResult] = useState<ApiBurstResult | null>(null);

  // API Mock Form
  const [mockName, setMockName] = useState('');
  const [mockUrl, setMockUrl] = useState('/api/');
  const [mockMatchType, setMockMatchType] = useState<ApiMockRule['matchType']>('contains');
  const [mockMethod, setMockMethod] = useState<HttpMethod>('ALL');
  const [mockStatus, setMockStatus] = useState(500);
  const [mockDelay, setMockDelay] = useState(0);
  const [mockBody, setMockBody] = useState('{"error": "Mocked failure by SQA Hub"}');

  // Header Rule Form
  const [hdrName, setHdrName] = useState('');
  const [hdrUrlFilter, setHdrUrlFilter] = useState('*://*/*');
  const [hdrKey, setHdrKey] = useState('X-SQA-Debug');
  const [hdrVal, setHdrVal] = useState('true');
  const [hdrTarget, setHdrTarget] = useState<'request' | 'response'>('request');

  // Request Replay
  const [replayMethod, setReplayMethod] = useState('GET');
  const [replayUrl, setReplayUrl] = useState('http://127.0.0.1:4173/api/profile');
  const [replayHeadersJson, setReplayHeadersJson] = useState('{\n  "Accept": "application/json"\n}');
  const [replayBody, setReplayBody] = useState('');
  const [replayResult, setReplayResult] = useState<ReplayResponse | null>(null);
  const [replaying, setReplaying] = useState(false);

  // Storage & JWT
  const [storageData, setStorageData] = useState<PageStorageResponse>({
    url: '',
    localStorage: {},
    sessionStorage: {},
    cookies: []
  });
  const [jwtInput, setJwtInput] = useState('');
  const [newStorageKey, setNewStorageKey] = useState('');
  const [newStorageVal, setNewStorageVal] = useState('');
  const [newStorageArea, setNewStorageArea] = useState<'localStorage' | 'sessionStorage'>(
    'localStorage'
  );

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const refreshTelemetry = useCallback(async () => {
    try {
      const resp = await sendBgMessage<TabTelemetryResponse>({
        type: 'GET_TAB_TELEMETRY',
        tabId: getInspectedTabId()
      });
      if (resp) {
        setBgNetworkLogs(resp.networkLogs ?? []);
        setConsoleLogs(resp.consoleLogs ?? []);
        setRealtimeEvents(resp.realtimeEvents ?? []);
        setAnalyticsEvents(resp.analyticsEvents ?? []);
        setFlightSteps(resp.flightSteps ?? []);
        setDeadClicks(resp.deadClicks ?? []);
      }
    } catch {
      // Ignore standalone/mock environment errors
    }
  }, []);

  const refreshStorage = useCallback(async () => {
    try {
      const resp = await sendBgMessage<PageStorageResponse>({
        type: 'GET_PAGE_STORAGE_AND_COOKIES',
        tabId: getInspectedTabId()
      });
      if (resp) setStorageData(resp);
    } catch {
      // Ignore unavailable tab
    }
  }, []);

  useEffect(() => {
    void getHubState().then(setState);
    const unsub = subscribeHubState(setState);
    void refreshTelemetry();
    const timer = setInterval(() => void refreshTelemetry(), 1500);

    // Attach real DevTools network listener when docked inside F12 DevTools
    let dtListener: ((req: chrome.devtools.network.Request) => void) | null = null;
    if (typeof chrome !== 'undefined' && chrome.devtools?.network?.onRequestFinished) {
      dtListener = (req: chrome.devtools.network.Request) => {
        const entry: CapturedNetworkLog = {
          id: `dt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          url: req.request.url,
          method: req.request.method,
          status: req.response.status,
          durationMs: Math.round(req.time || 0),
          mocked: false,
          timestamp: Date.now()
        };
        setDtNetworkLogs((prev) => [entry, ...prev].slice(0, 150));
      };
      chrome.devtools.network.onRequestFinished.addListener(dtListener);
    }

    return () => {
      unsub();
      clearInterval(timer);
      if (dtListener && chrome.devtools?.network?.onRequestFinished) {
        chrome.devtools.network.onRequestFinished.removeListener(dtListener);
      }
    };
  }, [refreshTelemetry]);

  useEffect(() => {
    if (subTab === 'storage') {
      void refreshStorage();
    }
  }, [subTab, refreshStorage]);

  const combinedLogs = useMemo(() => {
    const merged = [...bgNetworkLogs];
    for (const dt of dtNetworkLogs) {
      if (!merged.some((b) => b.url === dt.url && Math.abs(b.timestamp - dt.timestamp) < 500)) {
        merged.push(dt);
      }
    }
    return merged.sort((a, b) => b.timestamp - a.timestamp);
  }, [bgNetworkLogs, dtNetworkLogs]);

  const filteredLogs = useMemo(() => {
    if (netFilter === 'failed') {
      return combinedLogs.filter((l) => l.status === 0 || l.status >= 400);
    }
    if (netFilter === 'slow') {
      return combinedLogs.filter((l) => l.durationMs >= state.slowThresholdMs);
    }
    return combinedLogs;
  }, [combinedLogs, netFilter, state.slowThresholdMs]);

  const discoveredJwts = useMemo(() => {
    const found: Array<{ source: string; token: string }> = [];
    const scanEntries = (sourcePrefix: string, obj: Record<string, string>) => {
      for (const [k, v] of Object.entries(obj)) {
        if (decodeJwt(v)) {
          found.push({ source: `${sourcePrefix}.${k}`, token: v });
        }
      }
    };
    scanEntries('localStorage', storageData.localStorage);
    scanEntries('sessionStorage', storageData.sessionStorage);
    for (const c of storageData.cookies) {
      if (decodeJwt(c.value)) {
        found.push({ source: `cookie.${c.name}`, token: c.value });
      }
    }
    return found;
  }, [storageData]);

  const decodedManualJwt = useMemo(() => {
    return jwtInput.trim() ? decodeJwt(jwtInput) : null;
  }, [jwtInput]);

  const handleAddMock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mockUrl.trim()) return;
    const rule: ApiMockRule = {
      id: `mock-${Date.now()}`,
      name: mockName.trim() || `${mockMethod} ${mockUrl} -> ${mockStatus}`,
      enabled: true,
      urlPattern: mockUrl.trim(),
      matchType: mockMatchType,
      method: mockMethod,
      statusCode: Number(mockStatus) || 200,
      delayMs: Math.max(0, Number(mockDelay) || 0),
      responseHeaders: { 'Content-Type': 'application/json' },
      responseBody: mockBody
    };
    const next = await updateHubState((prev) => ({
      ...prev,
      modules: {
        ...prev.modules,
        'api-mocker': { ...prev.modules['api-mocker'], enabled: true }
      },
      apiMocks: [rule, ...prev.apiMocks]
    }));
    setState(next);
    setMockName('');
    showToast(`Added API Mock: ${rule.name}`);
  };

  const handleToggleMock = async (id: string) => {
    const next = await updateHubState((prev) => ({
      ...prev,
      apiMocks: prev.apiMocks.map((m) => (m.id === id ? { ...m, enabled: !m.enabled } : m))
    }));
    setState(next);
  };

  const handleDeleteMock = async (id: string) => {
    const next = await updateHubState((prev) => ({
      ...prev,
      apiMocks: prev.apiMocks.filter((m) => m.id !== id)
    }));
    setState(next);
  };

  const handleAddHeaderRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hdrKey.trim()) return;
    const rule: HeaderRule = {
      id: `hdr-${Date.now()}`,
      name: hdrName.trim() || `${hdrTarget}: ${hdrKey}`,
      enabled: true,
      urlFilter: hdrUrlFilter.trim() || '*://*/*',
      operation: 'set',
      headerName: hdrKey.trim(),
      headerValue: hdrVal,
      target: hdrTarget
    };
    const next = await updateHubState((prev) => ({
      ...prev,
      headerRules: [rule, ...prev.headerRules]
    }));
    setState(next);
    setHdrName('');
    showToast(`Added Header Rule: ${rule.headerName}`);
  };

  const handleToggleHeaderRule = async (id: string) => {
    const next = await updateHubState((prev) => ({
      ...prev,
      headerRules: prev.headerRules.map((h) => (h.id === id ? { ...h, enabled: !h.enabled } : h))
    }));
    setState(next);
  };

  const handleSendReplay = async (e: React.FormEvent) => {
    e.preventDefault();
    setReplaying(true);
    try {
      let headers: Record<string, string> = {};
      if (replayHeadersJson.trim()) {
        headers = JSON.parse(replayHeadersJson) as Record<string, string>;
      }
      const res = await sendBgMessage<ReplayResponse>({
        type: 'REPLAY_HTTP_REQUEST',
        url: replayUrl.trim(),
        method: replayMethod,
        headers,
        body: replayBody || undefined
      });
      setReplayResult(res);
    } catch (err) {
      setReplayResult({
        ok: false,
        status: 0,
        durationMs: 0,
        headers: {},
        body: '',
        error: err instanceof Error ? err.message : 'Invalid request configuration'
      });
    } finally {
      setReplaying(false);
    }
  };

  const handleRunBurst = async () => {
    setBurstRunning(true);
    try {
      let headers: Record<string, string> = {};
      if (replayHeadersJson.trim()) {
        headers = JSON.parse(replayHeadersJson) as Record<string, string>;
      }
      const res = await sendBgMessage<ApiBurstResult>({
        type: 'RUN_API_BURST',
        url: replayUrl.trim(),
        method: replayMethod,
        headers,
        body: replayBody || undefined,
        count: burstCount,
        concurrency: burstConcurrency
      });
      setBurstResult(res);
      showToast(`Burst done: ${res.succeeded}/${res.total} OK (avg ${res.avgMs}ms)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Burst failed');
    } finally {
      setBurstRunning(false);
    }
  };

  const handleExportHar = () => {
    const harJson = buildHarArchive(combinedLogs);
    const blob = new Blob([harJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sqa-hub-network-${new Date().toISOString().slice(0, 10)}.har`;
    a.click();
    URL.revokeObjectURL(url);
    void navigator.clipboard?.writeText(harJson).catch(() => {});
    showToast(`Exported HAR 1.2 (${combinedLogs.length} entries)`);
  };

  const handleCopyBugContext = async (format: 'md' | 'jira') => {
    try {
      const ctx = await sendBgMessage<BugReportContext>({
        type: 'GET_BUG_CONTEXT',
        tabId: getInspectedTabId()
      });
      const text =
        format === 'jira' ? formatBugReportJira(ctx) : formatBugReportMarkdown(ctx);
      await navigator.clipboard.writeText(text);
      showToast(`Copied Bug Context (${format.toUpperCase()})`);
    } catch {
      showToast('Failed to copy bug context.');
    }
  };

  const handleSetStorageItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStorageKey.trim()) return;
    await sendBgMessage({
      type: 'SET_PAGE_STORAGE_ITEM',
      tabId: getInspectedTabId(),
      area: newStorageArea,
      key: newStorageKey.trim(),
      value: newStorageVal
    });
    setNewStorageKey('');
    setNewStorageVal('');
    await refreshStorage();
    showToast(`Saved ${newStorageArea} key`);
  };

  const handleDeleteStorageItem = async (area: 'localStorage' | 'sessionStorage', key: string) => {
    await sendBgMessage({
      type: 'DELETE_PAGE_STORAGE_ITEM',
      tabId: getInspectedTabId(),
      area,
      key
    });
    await refreshStorage();
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top DevTools Bar */}
      <header className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-blue-600 text-white text-xs font-bold flex items-center justify-center">
            SQ
          </div>
          <span className="text-sm font-bold">SQA Hub DevTools</span>
        </div>

        <nav className="flex flex-wrap gap-1.5 text-xs">
          {(
            [
              ['network', `Network (${combinedLogs.length})`, Wifi],
              ['mocks', `Mocks & Headers (${state.apiMocks.length})`, Shield],
              ['replay', 'Request Replay', Play],
              ['storage', 'Storage & JWT', Database],
              ['realtime', `WS / Analytics (${realtimeEvents.length + analyticsEvents.length})`, Radio],
              ['contracts', 'OpenAPI / GraphQL', FileJson],
              ['chaos', 'Chaos & Spoof', Flame],
              ['security-fuzz', 'Fuzz & JWT', Shield],
              ['ws-mock', 'WS Mocker', Radio],
              ['error-triage', 'Error Triage', Bug],
              ['console', `Console & Bug (${consoleLogs.length})`, Bug]
            ] as Array<[DevToolsSubTab, string, React.FC<{ className?: string }>]>
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              data-testid={TID.devtools.tab(id)}
              onClick={() => setSubTab(id)}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 font-medium cursor-pointer ${
                subTab === id
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </nav>
      </header>

      {toast && (
        <div
          data-testid="devtools-toast"
          className="mx-4 mt-2.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs"
        >
          {toast}
        </div>
      )}

      <main className="p-4 flex-1">
        {/* TAB 1: NETWORK WATCH */}
        {subTab === 'network' && (
          <div className="space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1.5">
                {(['all', 'failed', 'slow'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    data-testid={`net-filter-${f}`}
                    onClick={() => setNetFilter(f)}
                    className={`px-2.5 py-1 rounded border cursor-pointer capitalize ${
                      netFilter === f
                        ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                        : 'bg-slate-900 border-slate-800 text-slate-400'
                    }`}
                  >
                    {f === 'slow' ? `Slow (>${state.slowThresholdMs}ms)` : f}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  data-testid={TID.devtools.exportHarBtn}
                  onClick={handleExportHar}
                  className="px-2.5 py-1 rounded border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  Export .har
                </button>
                <button
                  type="button"
                  onClick={() => void refreshTelemetry()}
                  className="px-2.5 py-1 rounded border border-slate-700 bg-slate-800 flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDtNetworkLogs([]);
                    void sendBgMessage({ type: 'CLEAR_TAB_TELEMETRY', tabId: getInspectedTabId() }).then(
                      refreshTelemetry
                    );
                  }}
                  className="px-2.5 py-1 rounded border border-slate-700 bg-slate-900 text-slate-400 hover:text-rose-400 cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-800 rounded-xl">
              <table className="w-full text-left border-collapse" data-testid="network-watch-table">
                <thead className="bg-slate-900 text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="p-2.5">Method</th>
                    <th className="p-2.5">URL</th>
                    <th className="p-2.5">Status</th>
                    <th className="p-2.5">Duration</th>
                    <th className="p-2.5">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 font-mono">
                  {filteredLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-slate-500 font-sans">
                        No captured requests matching filter yet.
                      </td>
                    </tr>
                  ) : (
                    filteredLogs.map((log) => {
                      const isError = log.status === 0 || log.status >= 400;
                      const isSlow = log.durationMs >= state.slowThresholdMs;
                      return (
                        <tr key={log.id} data-testid="network-log-row" className="hover:bg-slate-900/60">
                          <td className="p-2.5 font-semibold">{log.method}</td>
                          <td className="p-2.5 max-w-[380px] truncate" title={log.url}>
                            {log.url}
                            {log.mocked && (
                              <span className="ml-2 px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 text-xs">
                                MOCKED
                              </span>
                            )}
                          </td>
                          <td
                            className={`p-2.5 ${
                              isError ? 'text-rose-400 font-bold' : 'text-emerald-400'
                            }`}
                          >
                            {log.status || 'ERR'}
                          </td>
                          <td className={`p-2.5 ${isSlow ? 'text-amber-400 font-bold' : ''}`}>
                            {log.durationMs} ms
                          </td>
                          <td className="p-2.5 flex gap-2 font-sans">
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard?.writeText(toCurlCommand(log));
                                showToast('Copied cURL');
                              }}
                              className="text-blue-400 hover:underline cursor-pointer"
                            >
                              Copy cURL
                            </button>
                            <button
                              type="button"
                              data-testid="send-to-replay-btn"
                              onClick={() => {
                                setReplayMethod(log.method);
                                setReplayUrl(log.url);
                                setReplayBody(log.requestBodySnippet || '');
                                setSubTab('replay');
                              }}
                              className="text-emerald-400 hover:underline cursor-pointer"
                            >
                              Replay
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: API MOCKS & HEADER RULES */}
        {subTab === 'mocks' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            {/* API Mock Creator */}
            <div className="space-y-3">
              <form
                onSubmit={(e) => void handleAddMock(e)}
                className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5"
              >
                <div className="font-semibold text-sm">Create API Mock Rule</div>
                <input
                  type="text"
                  data-testid={TID.devtools.mocks.nameInput}
                  placeholder="Rule name (e.g. Force 500 on Profile)"
                  value={mockName}
                  onChange={(e) => setMockName(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700"
                />
                <div className="grid grid-cols-3 gap-2">
                  <select
                    data-testid={TID.devtools.mocks.methodSelect}
                    value={mockMethod}
                    onChange={(e) => setMockMethod(e.target.value as HttpMethod)}
                    className="px-2 py-1.5 rounded bg-slate-950 border border-slate-700"
                  >
                    <option value="ALL">ALL</option>
                    <option value="GET">GET</option>
                    <option value="POST">POST</option>
                    <option value="PUT">PUT</option>
                    <option value="PATCH">PATCH</option>
                    <option value="DELETE">DELETE</option>
                  </select>
                  <select
                    data-testid="mock-match-select"
                    value={mockMatchType}
                    onChange={(e) => setMockMatchType(e.target.value as ApiMockRule['matchType'])}
                    className="px-2 py-1.5 rounded bg-slate-950 border border-slate-700"
                  >
                    <option value="contains">Contains</option>
                    <option value="exact">Exact</option>
                    <option value="regex">Regex</option>
                  </select>
                  <input
                    type="number"
                    data-testid={TID.devtools.mocks.statusInput}
                    value={mockStatus}
                    onChange={(e) => setMockStatus(Number(e.target.value))}
                    placeholder="Status"
                    className="px-2 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    data-testid={TID.devtools.mocks.urlInput}
                    value={mockUrl}
                    onChange={(e) => setMockUrl(e.target.value)}
                    placeholder="URL pattern"
                    className="col-span-2 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
                  />
                  <input
                    type="number"
                    data-testid={TID.devtools.mocks.delayInput}
                    value={mockDelay}
                    onChange={(e) => setMockDelay(Number(e.target.value))}
                    placeholder="Delay ms"
                    className="px-2 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
                  />
                </div>
                <textarea
                  rows={3}
                  data-testid={TID.devtools.mocks.bodyInput}
                  value={mockBody}
                  onChange={(e) => setMockBody(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
                />
                <button
                  type="submit"
                  data-testid={TID.devtools.mocks.saveBtn}
                  className="w-full py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add API Mock Rule
                </button>
              </form>

              <div className="space-y-2" data-testid="mock-rules-list">
                {state.apiMocks.map((m) => (
                  <div
                    key={m.id}
                    data-testid={TID.devtools.mocks.row(m.name)}
                    className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{m.name}</div>
                      <div className="font-mono text-slate-400 truncate">
                        {m.method} {m.urlPattern} → {m.statusCode} ({m.delayMs}ms)
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <ToggleSwitch
                        checked={m.enabled}
                        onChange={() => void handleToggleMock(m.id)}
                        label={`Toggle mock ${m.name}`}
                        testId={TID.devtools.mocks.toggle(m.name)}
                      />
                      <button
                        type="button"
                        onClick={() => void handleDeleteMock(m.id)}
                        className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* HTTP Header Rules (DNR) */}
            <div className="space-y-3">
              <form
                onSubmit={(e) => void handleAddHeaderRule(e)}
                className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5"
              >
                <div className="font-semibold text-sm">HTTP Header Rule (MV3 DNR)</div>
                <input
                  type="text"
                  placeholder="Rule name"
                  value={hdrName}
                  onChange={(e) => setHdrName(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={hdrTarget}
                    onChange={(e) => setHdrTarget(e.target.value as 'request' | 'response')}
                    className="px-2 py-1.5 rounded bg-slate-950 border border-slate-700"
                  >
                    <option value="request">Request Header</option>
                    <option value="response">Response Header</option>
                  </select>
                  <input
                    type="text"
                    value={hdrUrlFilter}
                    onChange={(e) => setHdrUrlFilter(e.target.value)}
                    placeholder="URL filter"
                    className="px-2 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={hdrKey}
                    onChange={(e) => setHdrKey(e.target.value)}
                    placeholder="Header Name"
                    className="px-2 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
                  />
                  <input
                    type="text"
                    value={hdrVal}
                    onChange={(e) => setHdrVal(e.target.value)}
                    placeholder="Header Value"
                    className="px-2 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 font-medium cursor-pointer"
                >
                  Add Header Rule
                </button>
              </form>

              <div className="space-y-2">
                {state.headerRules.map((h) => (
                  <div
                    key={h.id}
                    className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{h.name}</div>
                      <div className="font-mono text-slate-400 truncate">
                        [{h.target}] {h.headerName}: {h.headerValue}
                      </div>
                    </div>
                    <ToggleSwitch
                      checked={h.enabled}
                      onChange={() => void handleToggleHeaderRule(h.id)}
                      label={`Toggle header ${h.name}`}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: REQUEST REPLAY */}
        {subTab === 'replay' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            <form
              onSubmit={(e) => void handleSendReplay(e)}
              className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5"
            >
              <div className="font-semibold text-sm">Mini API Replay Client</div>
              <div className="flex gap-2">
                <select
                  data-testid={TID.devtools.replay.methodSelect}
                  value={replayMethod}
                  onChange={(e) => setReplayMethod(e.target.value)}
                  className="px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
                >
                  <option>GET</option>
                  <option>POST</option>
                  <option>PUT</option>
                  <option>PATCH</option>
                  <option>DELETE</option>
                </select>
                <input
                  type="text"
                  data-testid={TID.devtools.replay.urlInput}
                  value={replayUrl}
                  onChange={(e) => setReplayUrl(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Headers (JSON)</label>
                <textarea
                  rows={3}
                  value={replayHeadersJson}
                  onChange={(e) => setReplayHeadersJson(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Request Body</label>
                <textarea
                  rows={4}
                  value={replayBody}
                  onChange={(e) => setReplayBody(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
                />
              </div>
              <button
                type="submit"
                data-testid={TID.devtools.replay.sendBtn}
                disabled={replaying}
                className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium cursor-pointer"
              >
                {replaying ? 'Sending...' : 'Send Request'}
              </button>
            </form>

            <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm">Replay Response</span>
                {replayResult && (
                  <span
                    data-testid={TID.devtools.replay.statusBadge}
                    className={`px-2 py-0.5 rounded font-mono ${
                      replayResult.ok
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-rose-500/15 text-rose-400'
                    }`}
                  >
                    {replayResult.status || 'ERR'} ({replayResult.durationMs}ms)
                  </span>
                )}
              </div>
              {replayResult ? (
                <pre
                  data-testid={TID.devtools.replay.responseBody}
                  className="p-3 rounded-lg bg-slate-950 border border-slate-800 font-mono whitespace-pre-wrap break-all max-h-[300px] overflow-y-auto"
                >
                  {replayResult.error || replayResult.body}
                </pre>
              ) : (
                <div className="text-slate-500 py-10 text-center">
                  Send a request to inspect status, headers, and response body.
                </div>
              )}
            </div>

            {/* Phase 4D: API Load Burst Tester */}
            <div className="lg:col-span-2 p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-sm">
                  <Zap className="w-4 h-4 text-amber-400" />
                  <span>API Concurrent Burst Tester (Uses URL/Method Above)</span>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-slate-400">Requests</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    data-testid={TID.devtools.replay.burstCountInput}
                    value={burstCount}
                    onChange={(e) => setBurstCount(Number(e.target.value) || 1)}
                    className="w-16 px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono"
                  />
                  <label className="text-slate-400">Concurrency</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    data-testid={TID.devtools.replay.burstConcurrencyInput}
                    value={burstConcurrency}
                    onChange={(e) => setBurstConcurrency(Number(e.target.value) || 1)}
                    className="w-16 px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono"
                  />
                  <button
                    type="button"
                    data-testid={TID.devtools.replay.burstRunBtn}
                    disabled={burstRunning}
                    onClick={() => void handleRunBurst()}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold cursor-pointer"
                  >
                    {burstRunning ? 'Running...' : 'Run Burst'}
                  </button>
                </div>
              </div>
              {burstResult && (
                <div
                  data-testid={TID.devtools.replay.burstResultBox}
                  className="p-2.5 rounded bg-slate-950 border border-slate-800 font-mono flex flex-wrap gap-4"
                >
                  <span>Total: {burstResult.total}</span>
                  <span className="text-emerald-400">OK: {burstResult.succeeded}</span>
                  <span className="text-rose-400">Fail: {burstResult.failed}</span>
                  <span>
                    Latency: {burstResult.minMs}ms min / {burstResult.avgMs}ms avg /{' '}
                    {burstResult.maxMs}ms max
                  </span>
                  <span>Statuses: {JSON.stringify(burstResult.statusCounts)}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: STORAGE & JWT */}
        {subTab === 'storage' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            <div className="space-y-3">
              <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm">Storage & Cookies</span>
                  <button
                    type="button"
                    onClick={() => void refreshStorage()}
                    className="px-2 py-1 rounded bg-slate-800 border border-slate-700 cursor-pointer"
                  >
                    Refresh
                  </button>
                </div>

                <form onSubmit={(e) => void handleSetStorageItem(e)} className="grid grid-cols-3 gap-1.5">
                  <select
                    value={newStorageArea}
                    onChange={(e) =>
                      setNewStorageArea(e.target.value as 'localStorage' | 'sessionStorage')
                    }
                    className="px-2 py-1 rounded bg-slate-950 border border-slate-700"
                  >
                    <option value="localStorage">localStorage</option>
                    <option value="sessionStorage">sessionStorage</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Key"
                    value={newStorageKey}
                    onChange={(e) => setNewStorageKey(e.target.value)}
                    className="px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono"
                  />
                  <div className="flex gap-1">
                    <input
                      type="text"
                      placeholder="Value"
                      value={newStorageVal}
                      onChange={(e) => setNewStorageVal(e.target.value)}
                      className="flex-1 min-w-0 px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono"
                    />
                    <button type="submit" className="px-2 py-1 rounded bg-blue-600 text-white cursor-pointer">
                      Set
                    </button>
                  </div>
                </form>

                <div className="space-y-1.5 max-h-[240px] overflow-y-auto pt-1">
                  {Object.entries(storageData.localStorage).map(([k, v]) => (
                    <div
                      key={`ls-${k}`}
                      className="p-2 rounded bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 font-mono"
                    >
                      <span className="truncate">
                        <strong className="text-blue-300">[LS] {k}:</strong> {v}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleDeleteStorageItem('localStorage', k)}
                        className="text-rose-400 hover:underline cursor-pointer shrink-0"
                      >
                        Del
                      </button>
                    </div>
                  ))}
                  {storageData.cookies.map((c) => (
                    <div
                      key={`ck-${c.name}`}
                      className="p-2 rounded bg-slate-950 border border-slate-800 font-mono truncate"
                    >
                      <strong className="text-emerald-300">[Cookie] {c.name}:</strong> {c.value}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* JWT Decoder */}
            <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
              <div className="font-semibold text-sm">JWT Inspector & Decoder</div>
              <textarea
                rows={3}
                data-testid={TID.devtools.storage.jwtInput}
                value={jwtInput}
                onChange={(e) => setJwtInput(e.target.value)}
                placeholder="Paste JWT token here (or click an auto-detected token below)..."
                className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
              />

              {discoveredJwts.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {discoveredJwts.map((item) => (
                    <button
                      key={item.source}
                      type="button"
                      onClick={() => setJwtInput(item.token)}
                      className="px-2 py-1 rounded bg-slate-800 border border-slate-700 text-blue-300 font-mono cursor-pointer"
                    >
                      Load {item.source}
                    </button>
                  ))}
                </div>
              )}

              {decodedManualJwt && (
                <div data-testid={TID.devtools.storage.jwtDecodedOutput} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">Payload</span>
                    <span
                      className={`px-2 py-0.5 rounded font-mono ${
                        decodedManualJwt.isExpired
                          ? 'bg-rose-500/15 text-rose-400'
                          : 'bg-emerald-500/15 text-emerald-400'
                      }`}
                    >
                      {decodedManualJwt.isExpired ? 'Expired' : 'Valid'}{' '}
                      {decodedManualJwt.expiresAtIso ? `(${decodedManualJwt.expiresAtIso})` : ''}
                    </span>
                  </div>
                  <pre className="p-2.5 rounded bg-slate-950 border border-slate-800 font-mono overflow-x-auto">
                    {JSON.stringify(decodedManualJwt.payload, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 5: CONSOLE & BUG CONTEXT */}
        {subTab === 'console' && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-sm">
                Captured Console Errors & Warnings ({consoleLogs.length})
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  data-testid="dt-copy-bug-md-btn"
                  onClick={() => void handleCopyBugContext('md')}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-medium flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy Bug MD
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyBugContext('jira')}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 font-medium cursor-pointer"
                >
                  Copy Jira
                </button>
              </div>
            </div>

            <div className="space-y-1.5 max-h-[340px] overflow-y-auto">
              {consoleLogs.length === 0 ? (
                <div className="p-6 text-center text-slate-500 border border-dashed border-slate-800 rounded-xl">
                  No console errors or warnings captured on this tab.
                </div>
              ) : (
                consoleLogs.map((c) => (
                  <div
                    key={c.id}
                    data-testid="console-log-item"
                    className={`p-2.5 rounded-lg border font-mono ${
                      c.level === 'warn'
                        ? 'bg-amber-950/20 border-amber-500/30 text-amber-200'
                        : 'bg-rose-950/20 border-rose-500/30 text-rose-200'
                    }`}
                  >
                    <span className="uppercase font-bold mr-2">[{c.level}]</span>
                    {c.message}
                  </div>
                ))
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-800">
              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-1.5">
                <div className="font-semibold text-amber-300">
                  Dead & Rage Clicks ({deadClicks.length})
                </div>
                {deadClicks.length === 0 ? (
                  <div className="text-slate-500">None detected yet.</div>
                ) : (
                  <div className="space-y-1 max-h-36 overflow-y-auto font-mono text-[11px]">
                    {deadClicks.slice(0, 12).map((d) => (
                      <div key={d.id} className="truncate text-amber-200">
                        [{d.kind}] {d.selector} {d.text ? `("${d.text}")` : ''}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-1.5">
                <div className="font-semibold text-sky-300">
                  Bug Flight Recorder Steps ({flightSteps.length})
                </div>
                {flightSteps.length === 0 ? (
                  <div className="text-slate-500">No flight steps captured yet.</div>
                ) : (
                  <div className="space-y-1 max-h-36 overflow-y-auto font-mono text-[11px]">
                    {flightSteps.slice(0, 15).map((s) => (
                      <div key={s.id} className="truncate text-slate-200">
                        [{s.action}] {s.target} {s.detail ? `(${s.detail})` : ''}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {(subTab === 'realtime' || subTab === 'contracts' || subTab === 'chaos') && (
          <Phase3DevToolsTabs
            subTab={subTab}
            state={state}
            networkLogs={combinedLogs}
            realtimeEvents={realtimeEvents}
            analyticsEvents={analyticsEvents}
            inspectedTabId={getInspectedTabId()}
            onStateChange={setState}
            onToast={showToast}
          />
        )}

        {(subTab === 'security-fuzz' || subTab === 'ws-mock' || subTab === 'error-triage') && (
          <Phase5DevToolsTabs
            subTab={subTab}
            state={state}
            consoleLogs={consoleLogs}
            inspectedTabId={getInspectedTabId()}
            defaultApiUrl={replayUrl}
            onStateChange={setState}
            onToast={showToast}
          />
        )}
      </main>
    </div>
  );
};
