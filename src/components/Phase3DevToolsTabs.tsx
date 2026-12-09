import React, { useMemo, useState } from 'react';
import { CheckCircle2, FileJson, Flame, Radio, Send, Sparkles, XCircle } from 'lucide-react';
import type {
  CapturedAnalyticsEvent,
  CapturedNetworkLog,
  CapturedRealtimeEvent,
  HubState,
  OpenApiValidationResult
} from '../shared/types/module';
import { sendBgMessage } from '../shared/messaging/bridge';
import { toggleModuleEnabled, updateHubState } from '../shared/storage/hubStorage';
import {
  parseOpenApiSpec,
  validateNetworkLogAgainstOpenApi
} from '../shared/utils/openApiValidator';
import { parseGraphqlOperation } from '../shared/utils/graphqlParser';
import { ToggleSwitch } from './ToggleSwitch';
import { TID } from '../shared/testids';

interface Props {
  subTab: 'realtime' | 'contracts' | 'chaos';
  state: HubState;
  networkLogs: CapturedNetworkLog[];
  realtimeEvents: CapturedRealtimeEvent[];
  analyticsEvents: CapturedAnalyticsEvent[];
  inspectedTabId?: number;
  onStateChange: (next: HubState) => void;
  onToast: (msg: string) => void;
}

export const Phase3DevToolsTabs: React.FC<Props> = ({
  subTab,
  state,
  networkLogs,
  realtimeEvents,
  analyticsEvents,
  inspectedTabId,
  onStateChange,
  onToast
}) => {
  const [wsFilter, setWsFilter] = useState('');
  const [wsPayload, setWsPayload] = useState('{"type":"ping","from":"sqa-hub"}');
  const [validationResults, setValidationResults] = useState<OpenApiValidationResult[] | null>(null);

  const graphqlCalls = useMemo(() => {
    return networkLogs
      .map((l) => parseGraphqlOperation(l))
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [networkLogs]);

  const handleSendWsFrame = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wsPayload.trim()) return;
    await sendBgMessage({
      type: 'SEND_WS_FRAME',
      tabId: inspectedTabId,
      urlFilter: wsFilter.trim(),
      payload: wsPayload
    });
    onToast('Dispatched WebSocket test frame');
  };

  const handleValidateOpenApi = () => {
    const spec = parseOpenApiSpec(state.openApiSpecText);
    if (!spec) {
      onToast('Paste a valid OpenAPI JSON specification first.');
      return;
    }
    const results = networkLogs
      .map((l) => validateNetworkLogAgainstOpenApi(l, spec))
      .filter((r) => r.matchedEndpoint !== null);
    setValidationResults(results);
    onToast(`Validated ${results.length} matched API call(s).`);
  };

  if (subTab === 'realtime') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs" data-testid="dt-realtime-panel">
        {/* WebSocket & SSE Stream */}
        <section className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
          <div className="flex items-center gap-1.5 font-semibold text-sm">
            <Radio className="w-4 h-4 text-cyan-400" />
            WebSocket &amp; SSE Inspector ({realtimeEvents.length})
          </div>

          <form onSubmit={(e) => void handleSendWsFrame(e)} className="flex gap-1.5">
            <input
              type="text"
              placeholder="Socket URL filter (optional)"
              value={wsFilter}
              onChange={(e) => setWsFilter(e.target.value)}
              className="w-36 px-2 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
            />
            <input
              type="text"
              data-testid="ws-send-payload-input"
              value={wsPayload}
              onChange={(e) => setWsPayload(e.target.value)}
              className="flex-1 px-2 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
            />
            <button
              type="submit"
              data-testid="ws-send-btn"
              className="px-2.5 py-1.5 rounded bg-cyan-600 hover:bg-cyan-500 text-white flex items-center gap-1 cursor-pointer"
            >
              <Send className="w-3 h-3" />
              Send
            </button>
          </form>

          <div className="space-y-1.5 max-h-[300px] overflow-y-auto" data-testid="ws-events-list">
            {realtimeEvents.length === 0 ? (
              <div className="p-6 text-center text-slate-500 border border-dashed border-slate-800 rounded-lg">
                No WebSocket or SSE events captured yet.
              </div>
            ) : (
              realtimeEvents.map((ev) => (
                <div
                  key={ev.id}
                  data-testid={TID.devtools.realtime.wsEventRow}
                  className="p-2 rounded bg-slate-950 border border-slate-800 font-mono"
                >
                  <div className="flex items-center justify-between text-slate-400">
                    <span>
                      <strong className="text-cyan-300 uppercase">[{ev.protocol}]</strong>{' '}
                      <span className="uppercase">{ev.direction}</span>
                    </span>
                    <span className="truncate max-w-[200px]">{ev.url}</span>
                  </div>
                  <div className="text-slate-100 mt-1 break-all">{ev.payload}</div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* GA4 / DataLayer / Meta Pixel Debugger */}
        <section className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
          <div className="flex items-center gap-1.5 font-semibold text-sm">
            <Sparkles className="w-4 h-4 text-amber-400" />
            GA4 / DataLayer / Pixel Debugger ({analyticsEvents.length})
          </div>
          <div className="space-y-1.5 max-h-[340px] overflow-y-auto" data-testid="analytics-events-list">
            {analyticsEvents.length === 0 ? (
              <div className="p-6 text-center text-slate-500 border border-dashed border-slate-800 rounded-lg">
                No dataLayer, gtag, or fbq events recorded on this tab yet.
              </div>
            ) : (
              analyticsEvents.map((ev) => (
                <div
                  key={ev.id}
                  data-testid={TID.devtools.realtime.analyticsEventRow}
                  className="p-2 rounded bg-slate-950 border border-slate-800 font-mono"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-amber-300 font-semibold">
                      [{ev.provider}] {ev.eventName}
                    </span>
                  </div>
                  <div className="text-slate-300 mt-1 break-all">{ev.payload}</div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    );
  }

  if (subTab === 'contracts') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs" data-testid="dt-contracts-panel">
        {/* OpenAPI Contract Validator */}
        <section className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-semibold text-sm">
              <FileJson className="w-4 h-4 text-blue-400" />
              OpenAPI / Swagger Validator
            </span>
            <button
              type="button"
              data-testid={TID.devtools.contracts.openapiValidateBtn}
              onClick={handleValidateOpenApi}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium cursor-pointer"
            >
              Validate Traffic
            </button>
          </div>
          <textarea
            rows={6}
            data-testid={TID.devtools.contracts.openapiSpecTextarea}
            value={state.openApiSpecText}
            onChange={(e) => {
              const val = e.target.value;
              onStateChange({ ...state, openApiSpecText: val });
              void updateHubState((prev) => ({ ...prev, openApiSpecText: val }));
            }}
            placeholder='Paste OpenAPI JSON spec (with "paths": { "/api/profile": ... })'
            className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
          />

          {validationResults && (
            <div className="space-y-1.5 max-h-[200px] overflow-y-auto" data-testid="openapi-results">
              {validationResults.length === 0 ? (
                <div className="text-slate-400">No captured calls matched spec paths.</div>
              ) : (
                validationResults.map((r) => (
                  <div
                    key={r.logId}
                    data-testid={TID.devtools.contracts.openapiResultRow}
                    className={`p-2 rounded border ${
                      r.valid
                        ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200'
                        : 'bg-rose-950/30 border-rose-500/40 text-rose-200'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-mono font-semibold">
                      {r.valid ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-rose-400" />
                      )}
                      {r.method} {r.matchedEndpoint} ({r.status})
                    </div>
                    {r.issues.map((iss, idx) => (
                      <div key={idx} className="font-mono mt-0.5">
                        {iss.path}: {iss.message}
                      </div>
                    ))}
                  </div>
                ))
              )}
            </div>
          )}
        </section>

        {/* GraphQL Operation Inspector */}
        <section className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
          <div className="font-semibold text-sm">
            GraphQL Operations ({graphqlCalls.length})
          </div>
          <div className="space-y-2 max-h-[340px] overflow-y-auto" data-testid="graphql-list">
            {graphqlCalls.length === 0 ? (
              <div className="p-6 text-center text-slate-500 border border-dashed border-slate-800 rounded-lg">
                No GraphQL calls captured yet.
              </div>
            ) : (
              graphqlCalls.map((g) => (
                <div
                  key={g.logId}
                  data-testid={TID.devtools.contracts.graphqlOpRow}
                  className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 font-mono space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-purple-300 font-bold">
                      [{g.operationType}] {g.operationName}
                    </span>
                    <span className="text-slate-400">
                      {g.status} ({g.durationMs}ms)
                    </span>
                  </div>
                  <div className="text-slate-400 truncate">Vars: {JSON.stringify(g.variables)}</div>
                  {g.errors.length > 0 && (
                    <div className="text-rose-400">
                      Errors: {g.errors.map((e) => e.message).join('; ')}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    );
  }

  // subTab === 'chaos'
  const patchChaos = (patch: Partial<HubState['chaosConfig']>) => {
    onStateChange({ ...state, chaosConfig: { ...state.chaosConfig, ...patch } });
    void updateHubState((prev) => ({
      ...prev,
      chaosConfig: { ...prev.chaosConfig, ...patch }
    }));
  };

  const patchSpoof = (patch: Partial<HubState['spoofConfig']>) => {
    onStateChange({ ...state, spoofConfig: { ...state.spoofConfig, ...patch } });
    void updateHubState((prev) => ({
      ...prev,
      spoofConfig: { ...prev.spoofConfig, ...patch }
    }));
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs" data-testid="dt-chaos-panel">
      {/* Chaos Network Mode */}
      <section className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 font-semibold text-sm">
            <Flame className="w-4 h-4 text-rose-400" />
            Chaos / Flaky Network Mode
          </span>
          <ToggleSwitch
            checked={Boolean(state.modules['chaos-mode']?.enabled)}
            onChange={() => void toggleModuleEnabled('chaos-mode').then(onStateChange)}
            label="Toggle Chaos Mode"
            testId={TID.devtools.moduleToggle('chaos-mode')}
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1">
            <span className="text-slate-400">Failure Rate ({state.chaosConfig.failureRatePct}%)</span>
            <input
              type="range"
              min="0"
              max="100"
              data-testid={TID.devtools.chaos.rateInput}
              value={state.chaosConfig.failureRatePct}
              onChange={(e) => patchChaos({ failureRatePct: Number(e.target.value) })}
              className="w-full"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Injected HTTP Status</span>
            <input
              type="number"
              data-testid={TID.devtools.chaos.statusInput}
              value={state.chaosConfig.errorStatus}
              onChange={(e) => patchChaos({ errorStatus: Number(e.target.value) })}
              className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">URL Filter</span>
            <input
              type="text"
              data-testid="chaos-filter-input"
              value={state.chaosConfig.urlFilter}
              onChange={(e) => patchChaos({ urlFilter: e.target.value })}
              className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono"
            />
          </label>
          <label className="flex items-center gap-2 pt-5 cursor-pointer">
            <input
              type="checkbox"
              data-testid="chaos-offline-checkbox"
              checked={state.chaosConfig.offlineMode}
              onChange={(e) => patchChaos({ offlineMode: e.target.checked })}
            />
            <span>Simulate Full Offline (Network Error)</span>
          </label>
        </div>
      </section>

      {/* Date / Timezone & Geolocation Spoofer */}
      <section className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-sm">Date / Timezone &amp; Geo Spoofer</span>
          <ToggleSwitch
            checked={Boolean(state.modules['env-spoofer']?.enabled)}
            onChange={() => void toggleModuleEnabled('env-spoofer').then(onStateChange)}
            label="Toggle Env Spoofer"
            testId={TID.devtools.moduleToggle('env-spoofer')}
          />
        </div>

        <div className="space-y-2">
          <label className="block space-y-1">
            <span className="text-slate-400">Fixed Date ISO (e.g. 2030-01-15T10:00:00Z)</span>
            <input
              type="text"
              data-testid={TID.devtools.chaos.spoofDateInput}
              value={state.spoofConfig.fixedDateIso}
              onChange={(e) => patchSpoof({ fixedDateIso: e.target.value })}
              placeholder="Leave empty for live clock"
              className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-slate-400">Timezone Override (e.g. Asia/Dhaka)</span>
            <input
              type="text"
              data-testid={TID.devtools.chaos.spoofTzInput}
              value={state.spoofConfig.timezone}
              onChange={(e) => patchSpoof({ timezone: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
            />
          </label>

          <label className="flex items-center gap-2 pt-1 cursor-pointer">
            <input
              type="checkbox"
              data-testid={TID.devtools.chaos.spoofGeoCheckbox}
              checked={state.spoofConfig.geoEnabled}
              onChange={(e) => patchSpoof({ geoEnabled: e.target.checked })}
            />
            <span>Spoof Geolocation (Lat / Lng)</span>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              step="0.0001"
              data-testid="spoof-lat-input"
              value={state.spoofConfig.latitude}
              onChange={(e) => patchSpoof({ latitude: Number(e.target.value) })}
              className="px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono"
            />
            <input
              type="number"
              step="0.0001"
              data-testid="spoof-lng-input"
              value={state.spoofConfig.longitude}
              onChange={(e) => patchSpoof({ longitude: Number(e.target.value) })}
              className="px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono"
            />
          </div>
        </div>
      </section>
    </div>
  );
};
