import React, { useState } from 'react';
import {
  Activity,
  Check,
  Code2,
  Copy,
  CreditCard,
  Eye,
  FileSpreadsheet,
  KeyRound,
  Layers,
  Mail,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Video,
  Wrench
} from 'lucide-react';
import type {
  BuiltInModuleId,
  ColorBlindnessFilter,
  ConsentAuditReport,
  DeadClickEvent,
  FlightStepEvent,
  HubState,
  LayoutStabilityReport,
  SpaLeakSnapshot,
  SwAndCacheInfo
} from '../shared/types/module';
import { toggleModuleEnabled, updateHubState } from '../shared/storage/hubStorage';
import { sendBgMessage, type TabTelemetryResponse } from '../shared/messaging/bridge';
import { SANDBOX_CARDS } from '../shared/utils/sandboxCards';
import { extractOtpFromMessage, generateDisposableAlias } from '../shared/utils/tempInboxOtp';
import { parseCsvDataset } from '../shared/utils/csvRunner';
import {
  decodeBase64Utf8,
  encodeBase64Utf8,
  epochToReadable,
  formatJsonPretty,
  generateUuidV4,
  runRegexOnText,
  sha256Hex
} from '../shared/utils/qaToolbox';
import { ToggleSwitch } from './ToggleSwitch';
import { TID } from '../shared/testids';

interface Phase4SidePanelTabsProps {
  mode: 'phase4-data-auto' | 'phase4-layout-toolbox';
  state: HubState;
  activeTabId: number | null;
  activeUrl: string;
  onStateChange: (next: HubState) => void;
  onToast: (msg: string) => void;
}

const DEFAULT_CSV_SAMPLE =
  'email,name,phone\nqa.alice@example.com,Alice QA,+8801711000001\nqa.bob@example.com,Bob Tester,+8801711000002';

export const Phase4SidePanelTabs: React.FC<Phase4SidePanelTabsProps> = ({
  mode,
  state,
  activeTabId,
  onStateChange,
  onToast
}) => {
  // 4A Sandbox Card & OTP state
  const [selectedCardId, setSelectedCardId] = useState(SANDBOX_CARDS[0].id);
  const [otpMessage, setOtpMessage] = useState(
    'Your SQA Hub verification OTP is 849201. Valid for 5 minutes.'
  );
  const [extractedOtp, setExtractedOtp] = useState('849201');

  // 4B POM Generator state
  const [pomFramework, setPomFramework] = useState<'playwright' | 'cypress' | 'selenium'>(
    'playwright'
  );
  const [pomCode, setPomCode] = useState('');
  const [pomWarnings, setPomWarnings] = useState<string[]>([]);
  const [pomElementCount, setPomElementCount] = useState(0);

  // 4B CSV Bulk Runner state
  const [csvText, setCsvText] = useState(DEFAULT_CSV_SAMPLE);
  const [csvSubmit, setCsvSubmit] = useState(false);
  const [csvCursor, setCsvCursor] = useState(0);
  const [csvStatus, setCsvStatus] = useState('');

  // 4B/4C Flight Steps & Dead Clicks
  const [flightSteps, setFlightSteps] = useState<FlightStepEvent[]>([]);
  const [deadClicks, setDeadClicks] = useState<DeadClickEvent[]>([]);

  // 4C Layout, SPA Leak, SW Buster, DNR Blocker state
  const [layoutReport, setLayoutReport] = useState<LayoutStabilityReport | null>(null);
  const [newBlockerPattern, setNewBlockerPattern] = useState('');
  const [leakHistory, setLeakHistory] = useState<SpaLeakSnapshot[]>([]);
  const [swInfo, setSwInfo] = useState<SwAndCacheInfo | null>(null);
  const [swBustSummary, setSwBustSummary] = useState<string>('');

  // 4D Consent Audit & Micro-Toolbox state
  const [consentReport, setConsentReport] = useState<ConsentAuditReport | null>(null);
  const [toolboxTab, setToolboxTab] = useState<'json' | 'epoch' | 'base64' | 'uuid' | 'regex'>(
    'json'
  );
  const [jsonInput, setJsonInput] = useState('{"service":"sqa-hub","ok":true,"phase":4}');
  const [jsonOutput, setJsonOutput] = useState('');
  const [epochInput, setEpochInput] = useState('1733100000');
  const [b64Input, setB64Input] = useState('SQA Hub QA Pass');
  const [b64Output, setB64Output] = useState('');
  const [uuidOutput, setUuidOutput] = useState('');
  const [shaInput, setShaInput] = useState('sqa-hub-secret');
  const [shaOutput, setShaOutput] = useState('');
  const [regexPattern, setRegexPattern] = useState('[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}');
  const [regexFlags, setRegexFlags] = useState('gi');
  const [regexMatches, setRegexMatches] = useState<string[]>([]);
  const [regexError, setRegexError] = useState<string | null>(null);

  const tabId = activeTabId ?? undefined;

  const handleToggleModule = async (id: BuiltInModuleId) => {
    const next = await toggleModuleEnabled(id);
    onStateChange(next);
  };

  const selectedCard =
    SANDBOX_CARDS.find((c) => c.id === selectedCardId) ?? SANDBOX_CARDS[0];

  const handleAutofillCard = async () => {
    const res = await sendBgMessage<{ ok?: boolean; filledCount?: number; error?: string }>({
      type: 'FILL_SANDBOX_CARD',
      tabId,
      cardNumber: selectedCard.number,
      exp: selectedCard.exp,
      cvv: selectedCard.cvv
    });
    if (res?.error) {
      onToast(res.error);
      return;
    }
    onToast(`Filled ${res?.filledCount ?? 0} card field(s) (${selectedCard.provider})`);
  };

  const handleGenerateAlias = async () => {
    const alias = generateDisposableAlias();
    const next: HubState = { ...state, tempEmailAlias: alias };
    onStateChange(next);
    await updateHubState((prev) => ({ ...prev, tempEmailAlias: alias }));
    onToast(`Generated ${alias}`);
  };

  const handleExtractAndPasteOtp = async () => {
    const code = extractOtpFromMessage(otpMessage) || extractedOtp.trim();
    if (!code) {
      onToast('No 4-8 digit OTP found.');
      return;
    }
    setExtractedOtp(code);
    const res = await sendBgMessage<{ ok?: boolean; pastedCount?: number; error?: string }>({
      type: 'PASTE_OTP_ON_PAGE',
      tabId,
      otp: code
    });
    if (res?.error) {
      onToast(res.error);
      return;
    }
    onToast(`Pasted OTP ${code} into ${res?.pastedCount ?? 0} field(s)`);
  };

  const handleGeneratePom = async (fw = pomFramework) => {
    setPomFramework(fw);
    const res = await sendBgMessage<{
      code?: string;
      flakyWarnings?: string[];
      elementCount?: number;
      error?: string;
    }>({
      type: 'GENERATE_POM_FOR_PAGE',
      tabId,
      framework: fw
    });
    if (res?.error) {
      onToast(res.error);
      return;
    }
    setPomCode(res?.code || '');
    setPomWarnings(res?.flakyWarnings || []);
    setPomElementCount(res?.elementCount || 0);
    onToast(`Generated ${fw} POM (${res?.elementCount ?? 0} elements)`);
  };

  const handleRunCsvNext = async () => {
    const { rows } = parseCsvDataset(csvText);
    if (rows.length === 0) {
      onToast('Add at least 1 CSV data row.');
      return;
    }
    const idx = csvCursor % rows.length;
    const res = await sendBgMessage<{ filled?: number; submitted?: boolean; error?: string }>({
      type: 'RUN_CSV_ROW_ON_PAGE',
      tabId,
      row: rows[idx],
      submitAfterFill: csvSubmit
    });
    if (res?.error) {
      onToast(res.error);
      return;
    }
    setCsvCursor((idx + 1) % rows.length);
    const msg = `Row ${idx + 1}/${rows.length}: filled ${res?.filled ?? 0} field(s)${
      res?.submitted ? ' & submitted' : ''
    }`;
    setCsvStatus(msg);
    onToast(msg);
  };

  const handleRunCsvAll = async () => {
    const { rows } = parseCsvDataset(csvText);
    if (rows.length === 0) {
      onToast('Add at least 1 CSV data row.');
      return;
    }
    let totalFilled = 0;
    for (let i = 0; i < rows.length; i++) {
      const res = await sendBgMessage<{ filled?: number; submitted?: boolean }>({
        type: 'RUN_CSV_ROW_ON_PAGE',
        tabId,
        row: rows[i],
        submitAfterFill: csvSubmit
      });
      totalFilled += res?.filled ?? 0;
    }
    const msg = `Completed ${rows.length} CSV rows (${totalFilled} total fills)`;
    setCsvStatus(msg);
    setCsvCursor(0);
    onToast(msg);
  };

  const handleRefreshTelemetry = async () => {
    try {
      const resp = await sendBgMessage<TabTelemetryResponse>({
        type: 'GET_TAB_TELEMETRY',
        tabId
      });
      if (resp) {
        setFlightSteps(resp.flightSteps ?? []);
        setDeadClicks(resp.deadClicks ?? []);
      }
    } catch {
      onToast('Telemetry unavailable.');
    }
  };

  const handleScanLayout = async () => {
    const res = await sendBgMessage<LayoutStabilityReport & { error?: string }>({
      type: 'SCAN_LAYOUT_STABILITY',
      tabId
    });
    if (res?.error) {
      onToast(res.error);
      return;
    }
    setLayoutReport(res);
    onToast(
      `Overflow: ${res.horizontalOverflowElements.length}, Touch <44px: ${res.smallTouchTargets.length}`
    );
  };

  const handleUpdateVisualConfig = async (
    patch: Partial<HubState['visualEmulation']>,
    autoEnable = true
  ) => {
    const nextVisual = { ...state.visualEmulation, ...patch };
    const nextModules =
      autoEnable && !state.modules['visual-emulation']?.enabled
        ? {
            ...state.modules,
            'visual-emulation': {
              ...state.modules['visual-emulation'],
              enabled: true
            }
          }
        : state.modules;
    const next: HubState = { ...state, visualEmulation: nextVisual, modules: nextModules };
    onStateChange(next);
    await updateHubState((prev) => ({
      ...prev,
      visualEmulation: { ...prev.visualEmulation, ...patch },
      modules:
        autoEnable && !prev.modules['visual-emulation']?.enabled
          ? {
              ...prev.modules,
              'visual-emulation': {
                ...prev.modules['visual-emulation'],
                enabled: true
              }
            }
          : prev.modules
    }));
  };

  const handleAddBlockerPattern = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newBlockerPattern.trim();
    if (!cleaned) return;
    if (state.thirdPartyBlockPatterns.includes(cleaned)) {
      setNewBlockerPattern('');
      return;
    }
    const nextPatterns = [...state.thirdPartyBlockPatterns, cleaned];
    const next: HubState = { ...state, thirdPartyBlockPatterns: nextPatterns };
    onStateChange(next);
    setNewBlockerPattern('');
    await updateHubState((prev) => ({
      ...prev,
      thirdPartyBlockPatterns: prev.thirdPartyBlockPatterns.includes(cleaned)
        ? prev.thirdPartyBlockPatterns
        : [...prev.thirdPartyBlockPatterns, cleaned]
    }));
    onToast(`Added block rule: ${cleaned}`);
  };

  const handleRemoveBlockerPattern = async (pattern: string) => {
    const nextPatterns = state.thirdPartyBlockPatterns.filter((p) => p !== pattern);
    onStateChange({ ...state, thirdPartyBlockPatterns: nextPatterns });
    await updateHubState((prev) => ({
      ...prev,
      thirdPartyBlockPatterns: prev.thirdPartyBlockPatterns.filter((p) => p !== pattern)
    }));
  };

  const handleTakeLeakSnapshot = async () => {
    const snap = await sendBgMessage<SpaLeakSnapshot & { error?: string }>({
      type: 'GET_SPA_LEAK_SNAPSHOT',
      tabId
    });
    if (snap?.error) {
      onToast(snap.error);
      return;
    }
    setLeakHistory((prev) => [...prev, snap].slice(-8));
    onToast(`DOM Nodes: ${snap.domNodes}`);
  };

  const handleInspectSw = async () => {
    const info = await sendBgMessage<SwAndCacheInfo & { error?: string }>({
      type: 'INSPECT_SW_AND_CACHES',
      tabId
    });
    if (info?.error) {
      onToast(info.error);
      return;
    }
    setSwInfo(info);
    onToast(`SW: ${info.swCount}, Caches: ${info.cacheNames.length}`);
  };

  const handleBustSw = async () => {
    const res = await sendBgMessage<{
      unregistered?: number;
      clearedCaches?: number;
      error?: string;
    }>({
      type: 'BUST_SW_AND_CACHES',
      tabId
    });
    if (res?.error) {
      onToast(res.error);
      return;
    }
    setSwBustSummary(
      `Unregistered ${res?.unregistered ?? 0} SW, cleared ${res?.clearedCaches ?? 0} caches`
    );
    await handleInspectSw();
  };

  const handleConsentAudit = async () => {
    const report = await sendBgMessage<ConsentAuditReport & { error?: string }>({
      type: 'RUN_COOKIE_CONSENT_AUDIT',
      tabId
    });
    if (report?.error) {
      onToast(report.error);
      return;
    }
    setConsentReport(report);
    onToast(
      report.compliant
        ? 'GDPR Check Passed (0 tracking leaks)'
        : `GDPR Warning: ${report.trackingCookiesFound.length} tracker cookie(s)`
    );
  };

  const handleTestRegexOnPage = async () => {
    setRegexError(null);
    let pageText = '';
    try {
      const resp = await sendBgMessage<{ text?: string }>({
        type: 'GET_PAGE_TEXT_FOR_REGEX',
        tabId
      });
      pageText = resp?.text || '';
    } catch {
      pageText = '';
    }
    const result = runRegexOnText(regexPattern, regexFlags, pageText);
    if (!result.ok) {
      setRegexError(result.error || 'Invalid regex');
      setRegexMatches([]);
      return;
    }
    setRegexMatches(result.matches);
    onToast(`Found ${result.matches.length} regex match(es)`);
  };

  if (mode === 'phase4-data-auto') {
    return (
      <div className="space-y-4 text-xs">
        {/* Sandbox Payment Test Cards */}
        <section className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <CreditCard className="w-4 h-4 text-emerald-400" />
            <span>Sandbox Payment Test Cards</span>
          </div>
          <select
            data-testid={TID.sidepanel.phase4Data.sandboxCardSelect}
            value={selectedCard.id}
            onChange={(e) => setSelectedCardId(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700"
          >
            {SANDBOX_CARDS.map((card) => (
              <option key={card.id} value={card.id}>
                [{card.provider}] {card.scenario} ({card.number.slice(-4)})
              </option>
            ))}
          </select>
          <div className="p-2 rounded bg-slate-950 border border-slate-800 font-mono flex items-center justify-between gap-2">
            <div>
              <div className="text-slate-100">{selectedCard.number}</div>
              <div className="text-slate-400">
                EXP {selectedCard.exp} • CVV {selectedCard.cvv} • Outcome:{' '}
                <span className="uppercase font-bold text-emerald-400">{selectedCard.outcome}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(selectedCard.number);
                onToast('Copied card number');
              }}
              className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 cursor-pointer"
              title="Copy Card Number"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            type="button"
            data-testid={TID.sidepanel.phase4Data.sandboxAutofillBtn}
            onClick={() => void handleAutofillCard()}
            className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
          >
            Autofill Selected Card on Active Page
          </button>
        </section>

        {/* Temp Email & OTP Extractor */}
        <section className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Mail className="w-4 h-4 text-sky-400" />
            <span>Disposable Email & OTP Extractor</span>
          </div>
          <div className="flex gap-1.5">
            <input
              type="text"
              data-testid={TID.sidepanel.phase4Data.tempEmailAliasInput}
              value={state.tempEmailAlias}
              onChange={(e) => {
                const alias = e.target.value;
                onStateChange({ ...state, tempEmailAlias: alias });
                void updateHubState((prev) => ({ ...prev, tempEmailAlias: alias }));
              }}
              placeholder="Click Generate for QA alias..."
              className="flex-1 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
            />
            <button
              type="button"
              data-testid={TID.sidepanel.phase4Data.tempEmailGenerateBtn}
              onClick={() => void handleGenerateAlias()}
              className="px-2.5 py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-white font-medium cursor-pointer shrink-0"
            >
              Generate
            </button>
          </div>
          <textarea
            rows={2}
            data-testid={TID.sidepanel.phase4Data.otpMessageInput}
            value={otpMessage}
            onChange={(e) => {
              const txt = e.target.value;
              setOtpMessage(txt);
              const found = extractOtpFromMessage(txt);
              if (found) setExtractedOtp(found);
            }}
            placeholder="Paste SMS / email body containing OTP..."
            className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700"
          />
          <div className="flex gap-2">
            <input
              type="text"
              data-testid="otp-extracted-input"
              value={extractedOtp}
              onChange={(e) => setExtractedOtp(e.target.value)}
              placeholder="Extracted OTP"
              className="w-28 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono font-bold text-center text-emerald-300"
            />
            <button
              type="button"
              data-testid={TID.sidepanel.phase4Data.otpPasteBtn}
              onClick={() => void handleExtractAndPasteOtp()}
              className="flex-1 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Extract & Paste OTP
            </button>
          </div>
        </section>

        {/* POM Class Generator & Flaky Selector Checker */}
        <section className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <Code2 className="w-4 h-4 text-violet-400" />
              <span>POM Class Generator</span>
            </div>
            <div className="flex gap-1">
              {(['playwright', 'cypress', 'selenium'] as const).map((fw) => (
                <button
                  key={fw}
                  type="button"
                  data-testid={TID.sidepanel.phase4Data.pomFramework(fw)}
                  onClick={() => setPomFramework(fw)}
                  className={`px-2 py-1 rounded capitalize cursor-pointer ${
                    pomFramework === fw
                      ? 'bg-violet-600 text-white'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {fw}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            data-testid={TID.sidepanel.phase4Data.pomGenerateBtn}
            onClick={() => void handleGeneratePom()}
            className="w-full py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white font-semibold cursor-pointer"
          >
            Generate {pomFramework} POM ({pomElementCount} elements last scan)
          </button>

          {pomWarnings.length > 0 && (
            <div
              data-testid="pom-flaky-warnings"
              className="p-2.5 rounded bg-amber-950/30 border border-amber-500/40 text-amber-200 space-y-1 max-h-28 overflow-y-auto"
            >
              <div className="font-semibold">Flaky Selector Warnings ({pomWarnings.length}):</div>
              {pomWarnings.map((w, i) => (
                <div key={i} className="truncate font-mono text-[11px]">
                  • {w}
                </div>
              ))}
            </div>
          )}

          {pomCode && (
            <div className="space-y-1">
              <pre
                data-testid={TID.sidepanel.phase4Data.pomCodeOutput}
                className="p-2.5 rounded bg-slate-950 border border-slate-800 font-mono text-[11px] max-h-44 overflow-auto whitespace-pre"
              >
                {pomCode}
              </pre>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(pomCode);
                  onToast('Copied POM class to clipboard');
                }}
                className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                Copy POM Code
              </button>
            </div>
          )}
        </section>

        {/* CSV Bulk Form Runner */}
        <section className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <FileSpreadsheet className="w-4 h-4 text-amber-400" />
            <span>CSV Data-Driven Form Runner</span>
          </div>
          <textarea
            rows={4}
            data-testid={TID.sidepanel.phase4Data.csvDatasetInput}
            value={csvText}
            onChange={(e) => {
              setCsvText(e.target.value);
              setCsvCursor(0);
            }}
            className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
          />
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              data-testid="csv-submit-checkbox"
              checked={csvSubmit}
              onChange={(e) => setCsvSubmit(e.target.checked)}
            />
            <span>Auto-submit form after filling row</span>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid={TID.sidepanel.phase4Data.csvRunNextBtn}
              onClick={() => void handleRunCsvNext()}
              className="py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold flex items-center justify-center gap-1 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              Run Next Row
            </button>
            <button
              type="button"
              data-testid="csv-run-all-btn"
              onClick={() => void handleRunCsvAll()}
              className="py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 font-semibold cursor-pointer"
            >
              Run All Rows
            </button>
          </div>
          {csvStatus && (
            <div
              data-testid="csv-run-status"
              className="p-2 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300"
            >
              {csvStatus}
            </div>
          )}
        </section>

        {/* Bug Flight Recorder */}
        <section className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <Activity className="w-4 h-4 text-rose-400" />
              <span>Bug Flight Recorder ({flightSteps.length})</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid={TID.sidepanel.phase4Data.flightRefreshBtn}
                onClick={() => void handleRefreshTelemetry()}
                className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 cursor-pointer"
                title="Refresh Steps"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
              <ToggleSwitch
                checked={Boolean(state.modules['flight-recorder']?.enabled)}
                onChange={() => void handleToggleModule('flight-recorder')}
                label="Toggle Bug Flight Recorder"
                testId={TID.sidepanel.phase4Toggle('flight-recorder')}
              />
            </div>
          </div>
          <div className="space-y-1 max-h-36 overflow-y-auto">
            {flightSteps.length === 0 ? (
              <div className="text-slate-500 py-2">
                Click Refresh after interacting with the page (auto-embedded in Bug MD reports).
              </div>
            ) : (
              flightSteps.slice(0, 12).map((s) => (
                <div
                  key={s.id}
                  data-testid={TID.sidepanel.phase4Data.flightStepItem}
                  className="p-1.5 rounded bg-slate-950 border border-slate-800 font-mono text-[11px] truncate"
                >
                  [{s.action}] {s.target} {s.detail ? `— ${s.detail}` : ''}
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    );
  }

  // mode === 'phase4-layout-toolbox'
  const epochPreview = epochToReadable(epochInput);
  const firstLeak = leakHistory[0];
  const lastLeak = leakHistory[leakHistory.length - 1];

  return (
    <div className="space-y-4 text-xs">
      {/* Overflow-X, Z-Index & Touch Targets */}
      <section className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Layers className="w-4 h-4 text-rose-400" />
            <span>Overflow-X & Touch Target Audit</span>
          </div>
          <ToggleSwitch
            checked={Boolean(state.modules['overflow-zindex-finder']?.enabled)}
            onChange={() => void handleToggleModule('overflow-zindex-finder')}
            label="Toggle Overflow Highlight Overlay"
            testId={TID.sidepanel.phase4Toggle('overflow-zindex-finder')}
          />
        </div>
        <button
          type="button"
          data-testid={TID.sidepanel.phase4Layout.layoutScanBtn}
          onClick={() => void handleScanLayout()}
          className="w-full py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer"
        >
          Scan Layout Overflow, Z-Index & &lt;44px Targets
        </button>

        {layoutReport && (
          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-1.5 text-center">
              <div
                data-testid={TID.sidepanel.phase4Layout.overflowCountBadge}
                className="p-2 rounded bg-slate-950 border border-slate-800"
              >
                <div className="font-bold text-sm text-rose-400">
                  {layoutReport.horizontalOverflowElements.length}
                </div>
                <div className="text-[11px] text-slate-400">Overflow-X</div>
              </div>
              <div
                data-testid="zindex-count-badge"
                className="p-2 rounded bg-slate-950 border border-slate-800"
              >
                <div className="font-bold text-sm text-amber-400">
                  {layoutReport.highZIndexElements.length}
                </div>
                <div className="text-[11px] text-slate-400">High Z-Index</div>
              </div>
              <div
                data-testid="touch-target-count-badge"
                className="p-2 rounded bg-slate-950 border border-slate-800"
              >
                <div className="font-bold text-sm text-sky-400">
                  {layoutReport.smallTouchTargets.length}
                </div>
                <div className="text-[11px] text-slate-400">&lt;44px Targets</div>
              </div>
            </div>
            {layoutReport.horizontalOverflowElements.length > 0 && (
              <div className="p-2 rounded bg-slate-950 border border-rose-500/30 font-mono text-[11px] max-h-24 overflow-y-auto space-y-0.5">
                {layoutReport.horizontalOverflowElements.map((el, i) => (
                  <div key={i} className="truncate text-rose-300">
                    {el.selector} (+{el.overflowPx}px)
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Visual & Color-Blindness Emulation */}
      <section className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Eye className="w-4 h-4 text-indigo-400" />
            <span>Visual & Color-Blindness Emulator</span>
          </div>
          <ToggleSwitch
            checked={Boolean(state.modules['visual-emulation']?.enabled)}
            onChange={() => void handleToggleModule('visual-emulation')}
            label="Toggle Visual Emulation"
            testId={TID.sidepanel.phase4Toggle('visual-emulation')}
          />
        </div>
        <div>
          <label className="block text-slate-400 mb-1">Color-Blindness SVG Filter</label>
          <select
            data-testid={TID.sidepanel.phase4Layout.colorblindSelect}
            value={state.visualEmulation.colorBlindness}
            onChange={(e) =>
              void handleUpdateVisualConfig({
                colorBlindness: e.target.value as ColorBlindnessFilter
              })
            }
            className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700"
          >
            <option value="none">None (Normal Vision)</option>
            <option value="protanopia">Protanopia (Red-blind)</option>
            <option value="deuteranopia">Deuteranopia (Green-blind)</option>
            <option value="tritanopia">Tritanopia (Blue-blind)</option>
          </select>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              data-testid={TID.sidepanel.phase4Layout.reduceMotionCheckbox}
              checked={state.visualEmulation.reduceMotion}
              onChange={(e) => void handleUpdateVisualConfig({ reduceMotion: e.target.checked })}
            />
            <span>Reduce Motion</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              data-testid="visual-print-preview"
              checked={state.visualEmulation.printPreview}
              onChange={(e) => void handleUpdateVisualConfig({ printPreview: e.target.checked })}
            />
            <span>Print View</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              data-testid="visual-dark-invert"
              checked={state.visualEmulation.darkInvert}
              onChange={(e) => void handleUpdateVisualConfig({ darkInvert: e.target.checked })}
            />
            <span>Dark Invert</span>
          </label>
        </div>
      </section>

      {/* Media Mock, 3rd-Party Blocker & Dead-Click Detector */}
      <section className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold">
            <Video className="w-4 h-4 text-cyan-400" />
            <span>Fake Webcam / Mic Stream Mock</span>
          </div>
          <ToggleSwitch
            checked={Boolean(state.modules['media-mocker']?.enabled)}
            onChange={() => void handleToggleModule('media-mocker')}
            label="Toggle Media Stream Mocker"
            testId={TID.sidepanel.phase4Toggle('media-mocker')}
          />
        </div>
        <div className="flex items-center justify-between pt-1 border-t border-slate-800">
          <div className="flex items-center gap-2 font-semibold">
            <ShieldAlert className="w-4 h-4 text-amber-400" />
            <span>Dead & Rage Click Detector ({deadClicks.length})</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid={TID.sidepanel.phase4Layout.deadClickRefreshBtn}
              onClick={() => void handleRefreshTelemetry()}
              className="p-1 rounded bg-slate-800 hover:bg-slate-700 cursor-pointer"
              title="Refresh Dead Clicks"
            >
              <RefreshCw className="w-3 h-3" />
            </button>
            <ToggleSwitch
              checked={Boolean(state.modules['dead-click-detector']?.enabled)}
              onChange={() => void handleToggleModule('dead-click-detector')}
              label="Toggle Dead Click Detector"
              testId={TID.sidepanel.phase4Toggle('dead-click-detector')}
            />
          </div>
        </div>
        {deadClicks.length > 0 && (
          <div className="p-2 rounded bg-amber-950/20 border border-amber-500/30 font-mono text-[11px] max-h-24 overflow-y-auto space-y-0.5">
            {deadClicks.slice(0, 6).map((dc) => (
              <div key={dc.id} data-testid={TID.sidepanel.phase4Layout.deadClickItem} className="truncate text-amber-200">
                [{dc.kind}] {dc.selector} {dc.text ? `("${dc.text}")` : ''}
              </div>
            ))}
          </div>
        )}

        <div className="pt-2 border-t border-slate-800 space-y-2">
          <div className="flex items-center justify-between font-semibold">
            <span>3rd-Party Blocker (DNR)</span>
            <ToggleSwitch
              checked={Boolean(state.modules['third-party-blocker']?.enabled)}
              onChange={() => void handleToggleModule('third-party-blocker')}
              label="Toggle 3rd-Party Blocker"
              testId={TID.sidepanel.phase4Toggle('third-party-blocker')}
            />
          </div>
          <form onSubmit={(e) => void handleAddBlockerPattern(e)} className="flex gap-1.5">
            <input
              type="text"
              data-testid={TID.sidepanel.phase4Layout.blockerPatternInput}
              value={newBlockerPattern}
              onChange={(e) => setNewBlockerPattern(e.target.value)}
              placeholder="e.g. doubleclick.net or *://cdn.example/*"
              className="flex-1 px-2.5 py-1 rounded bg-slate-950 border border-slate-700 font-mono"
            />
            <button
              type="submit"
              data-testid={TID.sidepanel.phase4Layout.blockerAddBtn}
              className="px-2.5 py-1 rounded bg-blue-600 text-white font-medium cursor-pointer"
            >
              Add
            </button>
          </form>
          <div className="flex flex-wrap gap-1.5">
            {state.thirdPartyBlockPatterns.map((pat) => (
              <span
                key={pat}
                className="px-2 py-0.5 rounded bg-slate-950 border border-slate-700 font-mono inline-flex items-center gap-1"
              >
                {pat}
                <button
                  type="button"
                  onClick={() => void handleRemoveBlockerPattern(pat)}
                  className="text-slate-400 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* SPA Leak Watcher, SW Cache Buster & GDPR Cookie Audit */}
      <section className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
        <div className="font-semibold text-sm">SPA Leak, Cache Buster & GDPR Consent</div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid={TID.sidepanel.phase4Layout.spaSnapshotBtn}
            onClick={() => void handleTakeLeakSnapshot()}
            className="py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 font-medium cursor-pointer"
          >
            Heap/DOM Snapshot ({leakHistory.length})
          </button>
          <button
            type="button"
            data-testid={TID.sidepanel.phase4Layout.swInspectBtn}
            onClick={() => void handleInspectSw()}
            className="py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 font-medium cursor-pointer"
          >
            Inspect SW & Caches
          </button>
          <button
            type="button"
            data-testid="sw-bust-btn"
            onClick={() => void handleBustSw()}
            className="py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white font-medium cursor-pointer"
          >
            Bust SW & Caches
          </button>
          <button
            type="button"
            data-testid={TID.sidepanel.phase4Layout.consentAuditBtn}
            onClick={() => void handleConsentAudit()}
            className="py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium cursor-pointer"
          >
            Audit Cookie Consent
          </button>
        </div>

        {lastLeak && (
          <div
            data-testid={TID.sidepanel.phase4Layout.spaLeakOutput}
            className="p-2 rounded bg-slate-950 border border-slate-800 font-mono text-[11px]"
          >
            Latest: {lastLeak.domNodes} DOM nodes
            {lastLeak.usedHeapMb !== null ? ` • ${lastLeak.usedHeapMb} MB JS heap` : ''}
            {firstLeak && leakHistory.length > 1 && (
              <span className="text-amber-300 ml-2">
                (Δ {lastLeak.domNodes - firstLeak.domNodes >= 0 ? '+' : ''}
                {lastLeak.domNodes - firstLeak.domNodes} nodes)
              </span>
            )}
          </div>
        )}

        {(swInfo || swBustSummary) && (
          <div
            data-testid={TID.sidepanel.phase4Layout.swCacheStatus}
            className="p-2 rounded bg-slate-950 border border-slate-800 font-mono text-[11px]"
          >
            {swInfo && (
              <div>
                SW Registrations: {swInfo.swCount} • CacheStorage buckets: {swInfo.cacheNames.length}{' '}
                {swInfo.cacheNames.length > 0 ? `(${swInfo.cacheNames.join(', ')})` : ''}
              </div>
            )}
            {swBustSummary && <div className="text-emerald-300">{swBustSummary}</div>}
          </div>
        )}

        {consentReport && (
          <div
            data-testid={TID.sidepanel.phase4Layout.consentAuditResult}
            className={`p-2 rounded border space-y-1 ${
              consentReport.compliant
                ? 'bg-emerald-950/20 border-emerald-500/40 text-emerald-200'
                : 'bg-rose-950/20 border-rose-500/40 text-rose-200'
            }`}
          >
            <div className="flex items-center justify-between font-semibold">
              <span className="flex items-center gap-1">
                {consentReport.compliant ? (
                  <ShieldCheck className="w-3.5 h-3.5" />
                ) : (
                  <ShieldAlert className="w-3.5 h-3.5" />
                )}
                GDPR Pre-Consent Audit
              </span>
              <span data-testid={TID.sidepanel.phase4Layout.consentAuditBadge} className="uppercase font-mono">
                {consentReport.compliant ? 'PASS' : 'VIOLATION'}
              </span>
            </div>
            <div className="text-[11px]">
              Total Cookies: {consentReport.totalCookies} • Tracker Cookies:{' '}
              {consentReport.trackingCookiesFound.length} • Analytics Events:{' '}
              {consentReport.trackingEventsDetected}
            </div>
            {consentReport.trackingCookiesFound.map((c, idx) => (
              <div key={idx} className="font-mono text-[11px]">
                • {c.name} ({c.matchedRule})
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Built-in QA Micro-Toolbox */}
      <section className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
        <div className="flex items-center gap-2 font-semibold text-sm">
          <Wrench className="w-4 h-4 text-blue-400" />
          <span>Built-in QA Micro-Toolbox</span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['json', 'JSON'],
              ['epoch', 'Epoch'],
              ['base64', 'Base64'],
              ['uuid', 'UUID / SHA'],
              ['regex', 'Live Regex']
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              data-testid={TID.sidepanel.phase4Layout.toolboxTab(id)}
              onClick={() => setToolboxTab(id)}
              className={`px-2 py-1 rounded cursor-pointer ${
                toolboxTab === id ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {toolboxTab === 'json' && (
          <div className="space-y-2">
            <textarea
              rows={3}
              data-testid={TID.sidepanel.phase4Layout.toolboxJsonInput}
              value={jsonInput}
              onChange={(e) => setJsonInput(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
            />
            <button
              type="button"
              data-testid={TID.sidepanel.phase4Layout.toolboxJsonBtn}
              onClick={() => {
                const res = formatJsonPretty(jsonInput);
                setJsonOutput(res.ok ? res.output : `Error: ${res.error}`);
              }}
              className="px-3 py-1.5 rounded bg-blue-600 text-white font-medium cursor-pointer"
            >
              Format & Validate JSON
            </button>
            {jsonOutput && (
              <pre
                data-testid={TID.sidepanel.phase4Layout.toolboxJsonOutput}
                className="p-2 rounded bg-slate-950 border border-slate-800 font-mono text-[11px] max-h-32 overflow-auto"
              >
                {jsonOutput}
              </pre>
            )}
          </div>
        )}

        {toolboxTab === 'epoch' && (
          <div className="space-y-2">
            <div className="flex gap-1.5">
              <input
                type="text"
                data-testid={TID.sidepanel.phase4Layout.toolboxEpochInput}
                value={epochInput}
                onChange={(e) => setEpochInput(e.target.value)}
                placeholder="Unix seconds or ms..."
                className="flex-1 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
              />
              <button
                type="button"
                onClick={() => setEpochInput(String(Math.floor(Date.now() / 1000)))}
                className="px-2.5 py-1.5 rounded bg-slate-800 border border-slate-700 cursor-pointer"
              >
                Now
              </button>
            </div>
            <div
              data-testid={TID.sidepanel.phase4Layout.toolboxEpochOutput}
              className="p-2 rounded bg-slate-950 border border-slate-800 font-mono text-[11px] space-y-0.5"
            >
              {epochPreview ? (
                <>
                  <div>BDT: {epochPreview.bdt}</div>
                  <div>UTC: {epochPreview.utc}</div>
                  <div>ISO: {epochPreview.iso}</div>
                </>
              ) : (
                <div className="text-rose-400">Invalid timestamp</div>
              )}
            </div>
          </div>
        )}

        {toolboxTab === 'base64' && (
          <div className="space-y-2">
            <textarea
              rows={2}
              data-testid={TID.sidepanel.phase4Layout.toolboxB64Input}
              value={b64Input}
              onChange={(e) => setB64Input(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
            />
            <div className="flex gap-2">
              <button
                type="button"
                data-testid={TID.sidepanel.phase4Layout.toolboxB64EncodeBtn}
                onClick={() => setB64Output(encodeBase64Utf8(b64Input))}
                className="px-3 py-1 rounded bg-blue-600 text-white cursor-pointer"
              >
                Encode
              </button>
              <button
                type="button"
                data-testid="toolbox-b64-decode-btn"
                onClick={() => {
                  try {
                    setB64Output(decodeBase64Utf8(b64Input));
                  } catch {
                    setB64Output('Invalid Base64 string');
                  }
                }}
                className="px-3 py-1 rounded bg-slate-800 border border-slate-700 cursor-pointer"
              >
                Decode
              </button>
            </div>
            {b64Output && (
              <pre
                data-testid={TID.sidepanel.phase4Layout.toolboxB64Output}
                className="p-2 rounded bg-slate-950 border border-slate-800 font-mono text-[11px] break-all whitespace-pre-wrap"
              >
                {b64Output}
              </pre>
            )}
          </div>
        )}

        {toolboxTab === 'uuid' && (
          <div className="space-y-2">
            <div className="flex gap-2">
              <button
                type="button"
                data-testid={TID.sidepanel.phase4Layout.toolboxUuidBtn}
                onClick={() => setUuidOutput(generateUuidV4())}
                className="px-3 py-1.5 rounded bg-indigo-600 text-white cursor-pointer"
              >
                Generate UUID v4
              </button>
              {uuidOutput && (
                <span
                  data-testid={TID.sidepanel.phase4Layout.toolboxUuidOutput}
                  className="px-2 py-1.5 rounded bg-slate-950 border border-slate-800 font-mono flex-1 truncate"
                >
                  {uuidOutput}
                </span>
              )}
            </div>
            <div className="flex gap-1.5">
              <input
                type="text"
                data-testid={TID.sidepanel.phase4Layout.toolboxShaInput}
                value={shaInput}
                onChange={(e) => setShaInput(e.target.value)}
                className="flex-1 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
              />
              <button
                type="button"
                data-testid={TID.sidepanel.phase4Layout.toolboxShaBtn}
                onClick={() => void sha256Hex(shaInput).then(setShaOutput)}
                className="px-2.5 py-1.5 rounded bg-emerald-600 text-white cursor-pointer"
              >
                SHA-256
              </button>
            </div>
            {shaOutput && (
              <pre
                data-testid={TID.sidepanel.phase4Layout.toolboxShaOutput}
                className="p-2 rounded bg-slate-950 border border-slate-800 font-mono text-[11px] break-all"
              >
                {shaOutput}
              </pre>
            )}
          </div>
        )}

        {toolboxTab === 'regex' && (
          <div className="space-y-2">
            <div className="flex gap-1.5">
              <input
                type="text"
                data-testid="toolbox-regex-pattern"
                value={regexPattern}
                onChange={(e) => setRegexPattern(e.target.value)}
                className="flex-1 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
              />
              <input
                type="text"
                value={regexFlags}
                onChange={(e) => setRegexFlags(e.target.value)}
                className="w-14 px-2 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono text-center"
              />
            </div>
            <button
              type="button"
              data-testid={TID.sidepanel.phase4Layout.toolboxRegexBtn}
              onClick={() => void handleTestRegexOnPage()}
              className="w-full py-1.5 rounded bg-blue-600 text-white font-medium flex items-center justify-center gap-1 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              Test Regex Against Active Page Text
            </button>
            {regexError && <div className="text-rose-400">{regexError}</div>}
            <div
              data-testid={TID.sidepanel.phase4Layout.toolboxRegexOutput}
              className="p-2 rounded bg-slate-950 border border-slate-800 font-mono text-[11px] max-h-24 overflow-y-auto"
            >
              Matches ({regexMatches.length}):{' '}
              {regexMatches.length > 0 ? regexMatches.slice(0, 15).join(', ') : 'None yet'}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
