import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Command,
  Download,
  FileCode2,
  Plus,
  ScanSearch,
  Sparkles,
  Trash2,
  Upload
} from 'lucide-react';
import { DEFAULT_HUB_STATE, isModuleActiveForHost } from '../../shared/registry/builtInModules';
import { MAX_LINKS_PER_SCAN } from '../../shared/utils/linkScan';
import type {
  BuiltInModuleId,
  CustomToolRule,
  FormFillMode,
  HubState,
  PageAuditReport
} from '../../shared/types/module';
import {
  applyPresetById,
  getHubState,
  saveHubState,
  subscribeHubState,
  toggleModuleEnabled,
  updateHubState
} from '../../shared/storage/hubStorage';
import {
  sendBgMessage,
  type ActiveTabInfoResponse,
  type UserScriptsStatusResponse
} from '../../shared/messaging/bridge';
import { exportHubBundle, parseAndValidateHubBundle } from '../../shared/utils/importExport';
import { DEFAULT_TEST_ID_ATTRIBUTE, parseTestIdAttribute } from '../../shared/utils/testIdAttribute';
import { ModuleList } from '../../components/ModuleList';
import { ExternalExtensionsPanel } from '../../components/ExternalExtensionsPanel';
import { ToggleSwitch } from '../../components/ToggleSwitch';
import { Phase2EnvAndQrPanel } from '../../components/Phase2EnvAndQrPanel';
import { Phase2VisualAndAutoPanel } from '../../components/Phase2VisualAndAutoPanel';
import { Phase2SecurityPerfNotesPanel } from '../../components/Phase2SecurityPerfNotesPanel';
import { Phase3SidePanelTabs } from '../../components/Phase3SidePanelTabs';
import { Phase4SidePanelTabs } from '../../components/Phase4SidePanelTabs';
import { Phase5SidePanelTabs } from '../../components/Phase5SidePanelTabs';
import { CommandPaletteModal } from '../../components/CommandPaletteModal';
import { TID, type SideTab } from '../../shared/testids';

export const App: React.FC = () => {
  const [state, setState] = useState<HubState>(DEFAULT_HUB_STATE);
  const [tab, setTab] = useState<SideTab>('tools');
  const [activeTab, setActiveTab] = useState<ActiveTabInfoResponse>({
    tabId: null,
    url: '',
    title: '',
    restricted: false
  });
  const [toast, setToast] = useState<string | null>(null);
  const [auditReport, setAuditReport] = useState<PageAuditReport | null>(null);
  const [scanning, setScanning] = useState(false);

  // Custom Rule Form
  const [ruleName, setRuleName] = useState('');
  const [ruleType, setRuleType] = useState<'css' | 'js'>('css');
  const [ruleMatches, setRuleMatches] = useState('*://*/*');
  const [ruleRunAt, setRuleRunAt] = useState<'document_start' | 'document_idle'>('document_idle');
  const [ruleCode, setRuleCode] = useState('');
  const [userScriptsStatus, setUserScriptsStatus] = useState<UserScriptsStatusResponse>({
    available: false
  });

  // Import/Export state
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);

  // Test id attribute: the field keeps what is typed; only a usable name is saved.
  const [testIdAttrDraft, setTestIdAttrDraft] = useState(DEFAULT_TEST_ID_ATTRIBUTE);
  const testIdAttrInvalid = testIdAttrDraft.trim() !== '' && !parseTestIdAttribute(testIdAttrDraft);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  useEffect(() => {
    void getHubState().then(setState);
    const unsub = subscribeHubState(setState);
    const refreshActiveTab = () => {
      void sendBgMessage<ActiveTabInfoResponse>({ type: 'GET_ACTIVE_TAB_INFO' })
        .then((info) => info && setActiveTab(info))
        .catch(() => {});
    };
    refreshActiveTab();
    // The panel stays open across tabs: follow the tab the tools act on, so per-site
    // switches (domain scope) and the target tab id match the page in front.
    const onTabActivated = () => refreshActiveTab();
    const onTabUpdated = (_tabId: number, change: { url?: string }, tab: chrome.tabs.Tab) => {
      if (tab.active && change.url) refreshActiveTab();
    };
    const onWindowFocus = (windowId: number) => {
      if (windowId !== chrome.windows.WINDOW_ID_NONE) refreshActiveTab();
    };
    chrome.tabs?.onActivated?.addListener(onTabActivated);
    chrome.tabs?.onUpdated?.addListener(onTabUpdated);
    chrome.windows?.onFocusChanged?.addListener(onWindowFocus);
    void sendBgMessage<UserScriptsStatusResponse>({ type: 'GET_USER_SCRIPTS_STATUS' })
      .then((st) => st && setUserScriptsStatus(st))
      .catch(() => {});
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      unsub();
      window.removeEventListener('keydown', onKeyDown);
      chrome.tabs?.onActivated?.removeListener(onTabActivated);
      chrome.tabs?.onUpdated?.removeListener(onTabUpdated);
      chrome.windows?.onFocusChanged?.removeListener(onWindowFocus);
    };
  }, []);

  // Follow the stored value (first load, another tab, an import) unless the field already says the same.
  useEffect(() => {
    setTestIdAttrDraft((draft) =>
      (parseTestIdAttribute(draft) ?? DEFAULT_TEST_ID_ATTRIBUTE) === state.testIdAttribute ? draft : state.testIdAttribute
    );
  }, [state.testIdAttribute]);

  const handleTestIdAttrChange = (value: string) => {
    setTestIdAttrDraft(value);
    // Empty means the default; an unusable name is not saved (the field shows an error instead).
    const next = value.trim() === '' ? DEFAULT_TEST_ID_ATTRIBUTE : parseTestIdAttribute(value);
    if (!next || next === state.testIdAttribute) return;
    void updateHubState((prev) => ({ ...prev, testIdAttribute: next })).then(setState);
  };

  let hostname = '';
  try {
    hostname = activeTab.url ? new URL(activeTab.url).hostname : '';
  } catch {
    hostname = '';
  }

  // The content script enforces these too; here they only grey out the buttons.
  const autofillOn = isModuleActiveForHost(state.modules['form-autofill'], hostname);
  const assetScanOn = isModuleActiveForHost(state.modules['broken-scanner'], hostname);
  const siteLabel = hostname || 'this site';
  /** Why a module is not running on the tab's site: switched off, or scoped to other domains. */
  const offReason = (id: BuiltInModuleId) =>
    state.modules[id]?.enabled
      ? `Not on for ${siteLabel}: it is limited to other domains. Add this site in Modules.`
      : 'Off: turn it on above.';

  const handleToggleModule = async (id: BuiltInModuleId) => {
    setState(await toggleModuleEnabled(id));
  };

  const handleToggleScope = async (id: BuiltInModuleId, host: string) => {
    const next = await updateHubState((prev) => {
      const cfg = prev.modules[id];
      const nextScope = cfg.scope === 'global' ? 'domain' : 'global';
      return {
        ...prev,
        modules: {
          ...prev.modules,
          [id]: {
            ...cfg,
            scope: nextScope,
            allowedDomains: nextScope === 'domain' && host ? [host] : []
          }
        }
      };
    });
    setState(next);
  };

  const handleAutofill = async (mode: FormFillMode) => {
    try {
      const res = await sendBgMessage<{ ok: boolean; filledCount?: number; error?: string }>({
        type: 'RUN_FORM_AUTOFILL',
        tabId: activeTab.tabId ?? undefined,
        mode
      });
      if (res?.ok) {
        showToast(`Autofilled ${res.filledCount ?? 0} controls (${mode} mode).`);
      } else {
        showToast(res?.error || 'Could not autofill page.');
      }
    } catch {
      showToast('Refresh target tab and retry autofill.');
    }
  };

  const handleRunAudit = async () => {
    setScanning(true);
    setTab('tools');
    try {
      const freshTab = await sendBgMessage<ActiveTabInfoResponse>({
        type: 'GET_ACTIVE_TAB_INFO'
      });
      if (freshTab) {
        setActiveTab(freshTab);
      }
      if (!freshTab?.tabId || freshTab.restricted) {
        showToast('Open a regular website tab, then run the scan.');
        return;
      }

      const report = await sendBgMessage<PageAuditReport | { ok: false; error?: string }>({
        type: 'RUN_PAGE_AUDIT',
        tabId: freshTab.tabId
      });
      if (report && 'brokenItems' in report && Array.isArray(report.brokenItems)) {
        setAuditReport(report);
        showToast(
          report.assetScanEnabled
            ? `Scan done: ${report.brokenItems.length} broken, ${report.a11yIssues.length} a11y issues.`
            : `Scan done: links and images not checked (scanner off), ${report.a11yIssues.length} a11y issues.`
        );
      } else {
        showToast(
          (report && 'error' in report && report.error) || 'Unable to run scan on current tab.'
        );
      }
    } catch {
      showToast('Unable to run scan on current tab.');
    } finally {
      setScanning(false);
    }
  };

  const handleAddCustomRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleName.trim() || !ruleCode.trim()) {
      showToast('Rule name and code are required.');
      return;
    }
    const newRule: CustomToolRule = {
      id: `rule-${Date.now()}`,
      name: ruleName.trim(),
      type: ruleType,
      enabled: true,
      matches: ruleMatches
        .split(',')
        .map((m) => m.trim())
        .filter(Boolean),
      runAt: ruleRunAt,
      code: ruleCode
    };
    const next = await updateHubState((prev) => ({
      ...prev,
      customRules: [newRule, ...prev.customRules]
    }));
    setState(next);
    setRuleName('');
    setRuleCode('');
    showToast(`Added custom ${newRule.type.toUpperCase()} rule.`);
  };

  const handleToggleCustomRule = async (ruleId: string) => {
    const next = await updateHubState((prev) => ({
      ...prev,
      customRules: prev.customRules.map((r) =>
        r.id === ruleId ? { ...r, enabled: !r.enabled } : r
      )
    }));
    setState(next);
  };

  const handleDeleteCustomRule = async (ruleId: string) => {
    const next = await updateHubState((prev) => ({
      ...prev,
      customRules: prev.customRules.filter((r) => r.id !== ruleId)
    }));
    setState(next);
  };

  const handleExportDownload = () => {
    const bundle = exportHubBundle(state);
    const json = JSON.stringify(bundle, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sqa-hub-config-${new Date().toISOString().slice(0, 10)}.sqahub.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported .sqahub.json file');
  };

  const handleCopyExport = async () => {
    const bundle = exportHubBundle(state);
    await navigator.clipboard.writeText(JSON.stringify(bundle, null, 2));
    showToast('Copied config bundle JSON to clipboard');
  };

  const handleApplyImport = async () => {
    setImportError(null);
    const parsed = parseAndValidateHubBundle(importText);
    if (!parsed.ok || !parsed.bundle) {
      setImportError(parsed.error || 'Invalid configuration bundle.');
      return;
    }
    const next: HubState = {
      ...state,
      ...parsed.bundle.state,
      activePresetId: null
    };
    await saveHubState(next);
    setState(next);
    setImportText('');
    showToast(
      `Imported ${next.apiMocks.length} mocks, ${next.customRules.length} custom rules!`
    );
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Header */}
      <header className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-blue-600 text-white font-bold text-xs flex items-center justify-center">
            SQ
          </div>
          <div>
            <h1 className="text-sm font-bold leading-none">SQA Hub Workspace</h1>
            <p className="text-xs text-slate-400 truncate max-w-[210px] mt-0.5">
              {activeTab.url || 'Ready'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid={TID.sidepanel.headerScanBtn}
            onClick={() => void handleRunAudit()}
            disabled={scanning}
            title="Run broken asset and accessibility scan"
            className="px-2.5 py-1 rounded-lg text-xs font-medium bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white border border-purple-500/50 flex items-center gap-1 cursor-pointer"
          >
            <ScanSearch className="w-3.5 h-3.5" />
            {scanning ? 'Scanning...' : 'Scan'}
          </button>
          <button
            type="button"
            data-testid="sidepanel-cmd-palette-btn"
            onClick={() => setPaletteOpen(true)}
            title="Command Palette (Ctrl+Shift+K)"
            className="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 border border-slate-700 flex items-center gap-1 cursor-pointer"
          >
            <Command className="w-3.5 h-3.5 text-sky-400" />
            Cmd+K
          </button>
        </div>
      </header>

      {/* Navigation Tabs */}
      <nav className="px-3 pt-2 bg-slate-900/50 border-b border-slate-800 flex flex-wrap gap-3 text-xs font-medium">
        {(
          [
            ['tools', 'Tools'],
            ['env', 'Env & QR'],
            ['visual-auto', 'Visual & Auto'],
            ['security-qa', 'Security & QA'],
            ['phase3-qa', 'SEO / Roles / Diff'],
            ['phase4-data-auto', 'Data & Auto+'],
            ['phase4-layout-toolbox', 'Layout & Toolbox'],
            ['phase5-qa', 'Pixel Diff / Security'],
            ['integrations', 'Trackers & AI'],
            ['modules', 'All Modules'],
            ['custom', 'Add Custom'],
            ['extensions', 'Extensions'],
            ['sync', 'Import/Export']
          ] as Array<[SideTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            data-testid={TID.sidepanel.tab(id)}
            onClick={() => setTab(id)}
            className={`pb-2 border-b-2 cursor-pointer ${
              tab === id
                ? 'border-blue-500 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {toast && (
        <div
          data-testid="sidepanel-toast"
          className="mx-4 mt-3 px-3 py-2 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs"
        >
          {toast}
        </div>
      )}

      <main className="p-4 flex-1 space-y-4">
        {tab === 'tools' && (
          <div className="space-y-4">
            {/* Page Overlay Toggles */}
            <section className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
              <div className="text-xs font-semibold text-slate-200">Quick Page Overlays</div>
              {(
                [
                  ['locator-inspector', 'Smart Locator Inspector'],
                  ['testid-highlighter', 'Test-ID Highlighter'],
                  ['ruler-grid', 'Ruler & Grid Overlay'],
                  ['a11y-audit', 'Accessibility & Tab-Order Overlay']
                ] as Array<[BuiltInModuleId, string]>
              ).map(([id, label]) => (
                <div key={id} className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">{label}</span>
                  <ToggleSwitch
                    checked={Boolean(state.modules[id]?.enabled)}
                    onChange={() => void handleToggleModule(id)}
                    label={label}
                    testId={TID.sidepanel.moduleToggle(id)}
                  />
                </div>
              ))}
              <div className="pt-2 border-t border-slate-800 space-y-1">
                <label className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-300">Test ID attribute</span>
                  <input
                    type="text"
                    spellCheck={false}
                    data-testid={TID.sidepanel.tools.testIdAttributeInput}
                    value={testIdAttrDraft}
                    placeholder={DEFAULT_TEST_ID_ATTRIBUTE}
                    aria-invalid={testIdAttrInvalid}
                    aria-describedby="testid-attribute-help"
                    onChange={(e) => handleTestIdAttrChange(e.target.value)}
                    className={`w-40 px-2 py-1 rounded-md bg-slate-950 border font-mono text-xs text-slate-100 focus:outline-none ${
                      testIdAttrInvalid ? 'border-red-500' : 'border-slate-700 focus:border-blue-500'
                    }`}
                  />
                </label>
                <p id="testid-attribute-help" className="text-[11px] text-slate-500">
                  Same as <code>testIdAttribute</code> in playwright.config. Used by getByTestId, the Test-ID
                  Highlighter and the POM generator.
                </p>
                {testIdAttrInvalid && (
                  <p data-testid={TID.sidepanel.tools.testIdAttributeError} className="text-[11px] text-red-400">
                    Use letters, digits, - and _ only, starting with a letter or _ (e.g. data-qa). Not saved.
                  </p>
                )}
              </div>
            </section>

            {/* Form & Edge-Case Autofill */}
            <section className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <Sparkles className="w-3.5 h-3.5 text-blue-400" />
                  Form & Edge-Case Auto-Filler
                </div>
                <ToggleSwitch
                  checked={Boolean(state.modules['form-autofill']?.enabled)}
                  onChange={() => void handleToggleModule('form-autofill')}
                  label="Form & Edge-Case Autofill"
                  testId={TID.sidepanel.moduleToggle('form-autofill')}
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  data-testid={TID.sidepanel.tools.autofillBtn('valid')}
                  disabled={!autofillOn}
                  onClick={() => void handleAutofill('valid')}
                  className="px-2 py-2 rounded-lg text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Valid Data
                </button>
                <button
                  type="button"
                  data-testid={TID.sidepanel.tools.autofillBtn('bd')}
                  disabled={!autofillOn}
                  onClick={() => void handleAutofill('bd')}
                  className="px-2 py-2 rounded-lg text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  BD Locale
                </button>
                <button
                  type="button"
                  data-testid={TID.sidepanel.tools.autofillBtn('edge')}
                  disabled={!autofillOn}
                  onClick={() => void handleAutofill('edge')}
                  className="px-2 py-2 rounded-lg text-xs font-medium bg-amber-600/20 border border-amber-500/50 text-amber-300 hover:bg-amber-600/30 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Edge / XSS
                </button>
              </div>
              {!autofillOn && (
                <p data-testid={TID.sidepanel.tools.autofillOffNote} className="text-[11px] text-slate-500">
                  {offReason('form-autofill')}
                </p>
              )}
            </section>

            {/* Broken Link & Accessibility Scan */}
            <section className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <ScanSearch className="w-3.5 h-3.5 text-purple-400" />
                  Broken Asset & a11y Audit
                </div>
                <button
                  type="button"
                  data-testid="run-page-audit-btn"
                  disabled={scanning}
                  onClick={() => void handleRunAudit()}
                  className="px-3 py-1 rounded-lg text-xs font-medium bg-purple-600 hover:bg-purple-500 text-white disabled:opacity-50 cursor-pointer"
                >
                  {scanning ? 'Scanning...' : 'Run Full Scan'}
                </button>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">Check links & images (Broken Link & Image Scanner)</span>
                <ToggleSwitch
                  checked={Boolean(state.modules['broken-scanner']?.enabled)}
                  onChange={() => void handleToggleModule('broken-scanner')}
                  label="Broken Link & Image Scanner"
                  testId={TID.sidepanel.moduleToggle('broken-scanner')}
                />
              </div>
              {!assetScanOn && (
                <p data-testid={TID.sidepanel.tools.assetScanOffNote} className="text-[11px] text-slate-500">
                  {offReason('broken-scanner')} The scan checks accessibility only and requests no links.
                </p>
              )}

              {auditReport && (
                <div data-testid={TID.sidepanel.tools.auditResultsBox} className="space-y-2 text-xs pt-1">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="p-2 rounded bg-slate-950 border border-slate-800">
                      <div className="font-bold text-rose-400" data-testid={TID.sidepanel.tools.auditBrokenCount}>
                        {auditReport.assetScanEnabled ? auditReport.brokenItems.length : 'Off'}
                      </div>
                      <div className="text-slate-400">Broken</div>
                    </div>
                    <div className="p-2 rounded bg-slate-950 border border-slate-800">
                      <div className="font-bold text-amber-400" data-testid={TID.sidepanel.tools.auditA11yCount}>
                        {auditReport.a11yIssues.length}
                      </div>
                      <div className="text-slate-400">a11y Issues</div>
                    </div>
                    <div className="p-2 rounded bg-slate-950 border border-slate-800">
                      <div className="font-bold text-blue-400">{auditReport.focusableCount}</div>
                      <div className="text-slate-400">Tab Stops</div>
                    </div>
                  </div>

                  {auditReport.assetScanEnabled && (
                    <div data-testid={TID.sidepanel.tools.auditLinkCoverage} className="text-slate-400">
                      Checked {auditReport.linksChecked} of {auditReport.linksFound} links.
                      {auditReport.linksFound > auditReport.linksChecked && (
                        <span className="text-amber-300">
                          {' '}
                          Only the first {MAX_LINKS_PER_SCAN} are checked:{' '}
                          {auditReport.linksFound - auditReport.linksChecked} not checked.
                        </span>
                      )}
                    </div>
                  )}

                  {auditReport.brokenItems.map((b, i) => (
                    <div
                      key={`${b.url}-${i}`}
                      data-testid="audit-broken-item"
                      className="p-2 rounded bg-rose-950/30 border border-rose-500/30 text-rose-200 break-all"
                    >
                      [{b.kind.toUpperCase()} {b.status}] {b.url}
                    </div>
                  ))}

                  {auditReport.a11yIssues.slice(0, 12).map((issue, i) => (
                    <div
                      key={`${issue.kind}-${i}`}
                      data-testid="audit-a11y-item"
                      className="p-2 rounded bg-amber-950/30 border border-amber-500/30 text-amber-200"
                    >
                      <div className="font-medium">{issue.message}</div>
                      <div className="font-mono text-slate-400 truncate">{issue.selector}</div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {tab === 'env' && (
          <Phase2EnvAndQrPanel
            state={state}
            activeTabId={activeTab.tabId}
            activeUrl={activeTab.url}
            onStateChange={setState}
            onToast={showToast}
          />
        )}

        {tab === 'visual-auto' && (
          <Phase2VisualAndAutoPanel
            state={state}
            activeTabId={activeTab.tabId}
            activeUrl={activeTab.url}
            onStateChange={setState}
            onToast={showToast}
          />
        )}

        {tab === 'security-qa' && (
          <Phase2SecurityPerfNotesPanel
            state={state}
            activeTabId={activeTab.tabId}
            hostname={hostname}
            onStateChange={setState}
            onToast={showToast}
          />
        )}

        {(tab === 'phase3-qa' || tab === 'integrations') && (
          <Phase3SidePanelTabs
            mode={tab}
            state={state}
            activeTabId={activeTab.tabId}
            activeUrl={activeTab.url}
            onStateChange={setState}
            onToast={showToast}
          />
        )}

        {(tab === 'phase4-data-auto' || tab === 'phase4-layout-toolbox') && (
          <Phase4SidePanelTabs
            mode={tab}
            state={state}
            activeTabId={activeTab.tabId}
            activeUrl={activeTab.url}
            onStateChange={setState}
            onToast={showToast}
          />
        )}

        {tab === 'phase5-qa' && (
          <Phase5SidePanelTabs
            state={state}
            activeTabId={activeTab.tabId}
            activeUrl={activeTab.url}
            onStateChange={setState}
            onToast={showToast}
          />
        )}

        {tab === 'modules' && (
          <ModuleList
            state={state}
            currentHostname={hostname}
            onToggleModule={(id) => void handleToggleModule(id)}
            onToggleScope={(id, host) => void handleToggleScope(id, host)}
            onApplyPreset={(pid) => void applyPresetById(pid).then(setState)}
          />
        )}

        {tab === 'custom' && (
          <div className="space-y-4">
            {/* Chrome userScripts status card */}
            <div
              data-testid="userscripts-status-banner"
              className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                userScriptsStatus.available
                  ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-300'
                  : 'bg-amber-950/30 border-amber-500/40 text-amber-300'
              }`}
            >
              {userScriptsStatus.available ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="font-semibold">
                  User Scripts API: {userScriptsStatus.available ? 'Enabled' : 'Setup Needed for JS'}
                </div>
                <p className="text-slate-300 mt-0.5">
                  {userScriptsStatus.available
                    ? 'Custom JS and CSS rules can execute directly on matching pages.'
                    : userScriptsStatus.reason ||
                      'Custom CSS works immediately. For Custom JS, enable "Allow User Scripts" in chrome://extensions -> SQA Hub -> Details.'}
                </p>
              </div>
            </div>

            {/* Add Rule Form */}
            <form
              onSubmit={(e) => void handleAddCustomRule(e)}
              className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5 text-xs"
            >
              <div className="flex items-center gap-1.5 font-semibold text-slate-100">
                <FileCode2 className="w-3.5 h-3.5 text-blue-400" />
                Add Custom CSS or JS Tool
              </div>
              <input
                type="text"
                data-testid={TID.sidepanel.custom.nameInput}
                placeholder="Rule name (e.g. Highlight Staging Outline)"
                value={ruleName}
                onChange={(e) => setRuleName(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  data-testid={TID.sidepanel.custom.typeSelect}
                  value={ruleType}
                  onChange={(e) => setRuleType(e.target.value as 'css' | 'js')}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100"
                >
                  <option value="css">Custom CSS Rule</option>
                  <option value="js">Custom JS Script</option>
                </select>
                <select
                  value={ruleRunAt}
                  onChange={(e) =>
                    setRuleRunAt(e.target.value as 'document_start' | 'document_idle')
                  }
                  className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100"
                >
                  <option value="document_idle">Run at idle</option>
                  <option value="document_start">Run at start</option>
                </select>
              </div>
              <input
                type="text"
                data-testid={TID.sidepanel.custom.matchesInput}
                placeholder="Match URL glob (*://*/*)"
                value={ruleMatches}
                onChange={(e) => setRuleMatches(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 font-mono text-slate-100"
              />
              <textarea
                rows={4}
                data-testid={TID.sidepanel.custom.codeInput}
                placeholder={
                  ruleType === 'css'
                    ? 'body { outline: 4px solid #f59e0b !important; }'
                    : 'console.log("Custom SQA Hub script active");'
                }
                value={ruleCode}
                onChange={(e) => setRuleCode(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 font-mono text-slate-100"
              />
              <button
                type="submit"
                data-testid={TID.sidepanel.custom.saveBtn}
                className="w-full py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Save & Activate Rule
              </button>
            </form>

            {/* Existing Rules */}
            <div className="space-y-2" data-testid="custom-rules-list">
              {state.customRules.map((rule) => (
                <div
                  key={rule.id}
                  data-testid={TID.sidepanel.custom.row(rule.name)}
                  className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="px-1.5 py-0.5 rounded bg-slate-800 font-mono uppercase text-blue-300">
                        {rule.type}
                      </span>
                      <span className="font-medium truncate">{rule.name}</span>
                    </div>
                    <div className="font-mono text-slate-400 truncate mt-0.5">
                      {rule.matches.join(', ')}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <ToggleSwitch
                      checked={rule.enabled}
                      onChange={() => void handleToggleCustomRule(rule.id)}
                      label={`Toggle ${rule.name}`}
                      testId={TID.sidepanel.custom.toggle(rule.name)}
                    />
                    <button
                      type="button"
                      onClick={() => void handleDeleteCustomRule(rule.id)}
                      className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                      title="Delete rule"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'extensions' && <ExternalExtensionsPanel onStatusToast={showToast} />}

        {tab === 'sync' && (
          <div className="space-y-4 text-xs">
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
              <div className="font-semibold text-slate-100">Export SQA Hub Bundle</div>
              <p className="text-slate-400">
                Export your modules, presets, API mocks, header rules, and custom scripts as a portable{' '}
                <code className="font-mono text-blue-300">.sqahub.json</code> file.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="export-download-btn"
                  onClick={handleExportDownload}
                  className="py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download JSON
                </button>
                <button
                  type="button"
                  data-testid={TID.sidepanel.sync.exportCopyBtn}
                  onClick={() => void handleCopyExport()}
                  className="py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 font-medium cursor-pointer"
                >
                  Copy JSON
                </button>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
              <div className="font-semibold text-slate-100">Import SQA Hub Bundle</div>
              <input
                type="file"
                accept=".json,.sqahub.json"
                data-testid="import-file-input"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  void file.text().then(setImportText);
                }}
                className="block w-full text-xs text-slate-400 file:mr-3 file:py-1 file:px-2.5 file:rounded file:border-0 file:bg-slate-800 file:text-slate-200 cursor-pointer"
              />
              <textarea
                rows={6}
                data-testid={TID.sidepanel.sync.importTextarea}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder="Paste .sqahub.json content here..."
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 font-mono text-slate-100"
              />
              {importError && (
                <div
                  data-testid="import-error-banner"
                  className="p-2 rounded bg-rose-950/40 border border-rose-500/40 text-rose-300"
                >
                  {importError}
                </div>
              )}
              <button
                type="button"
                data-testid={TID.sidepanel.sync.importApplyBtn}
                onClick={() => void handleApplyImport()}
                className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Validate & Import Bundle
              </button>
            </div>
          </div>
        )}
      </main>

      <CommandPaletteModal
        open={paletteOpen}
        state={state}
        onClose={() => setPaletteOpen(false)}
        onToggleModule={(id) => handleToggleModule(id)}
        quickActions={[
          {
            id: 'tab-phase4-data',
            label: 'Go to Data & Auto+ (Cards, OTP, POM, CSV)',
            hint: 'Phase 4A & 4B',
            onRun: () => setTab('phase4-data-auto')
          },
          {
            id: 'tab-phase4-layout',
            label: 'Go to Layout, Perf & QA Micro-Toolbox',
            hint: 'Phase 4C & 4D',
            onRun: () => setTab('phase4-layout-toolbox')
          },
          {
            id: 'tab-tools',
            label: 'Go to Quick Tools (Audit & Autofill)',
            hint: 'Main Workspace',
            onRun: () => setTab('tools')
          }
        ]}
      />
    </div>
  );
};
