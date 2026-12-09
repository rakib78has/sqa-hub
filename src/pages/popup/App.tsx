import React, { useEffect, useState } from 'react';
import {
  Camera,
  ClipboardCopy,
  Command,
  PanelRightOpen,
  RotateCcw,
  ShieldAlert,
  Video
} from 'lucide-react';
import { DEFAULT_HUB_STATE } from '../../shared/registry/builtInModules';
import type { BugReportContext, BuiltInModuleId, HubState } from '../../shared/types/module';
import {
  applyPresetById,
  getHubState,
  subscribeHubState,
  toggleModuleEnabled
} from '../../shared/storage/hubStorage';
import { sendBgMessage, type ActiveTabInfoResponse } from '../../shared/messaging/bridge';
import { formatBugReportJira, formatBugReportMarkdown } from '../../shared/utils/curlAndJwt';
import { ModuleList } from '../../components/ModuleList';
import { ExternalExtensionsPanel } from '../../components/ExternalExtensionsPanel';
import { CommandPaletteModal } from '../../components/CommandPaletteModal';
import { TID } from '../../shared/testids';

export const App: React.FC = () => {
  const [state, setState] = useState<HubState>(DEFAULT_HUB_STATE);
  const [activeTab, setActiveTab] = useState<ActiveTabInfoResponse>({
    tabId: null,
    url: '',
    title: '',
    restricted: false
  });
  const [tab, setTab] = useState<'modules' | 'extensions'>('modules');
  const [toast, setToast] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  useEffect(() => {
    void getHubState().then(setState);
    const unsub = subscribeHubState(setState);
    if (typeof chrome !== 'undefined' && typeof chrome.runtime?.sendMessage === 'function') {
      void sendBgMessage<ActiveTabInfoResponse>({ type: 'GET_ACTIVE_TAB_INFO' })
        .then((info) => {
          if (info) setActiveTab(info);
        })
        .catch(() => {});
    }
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
    };
  }, []);

  const enabledCount = Object.values(state.modules).filter((m) => m.enabled).length;

  let hostname = '';
  try {
    hostname = activeTab.url ? new URL(activeTab.url).hostname : '';
  } catch {
    hostname = '';
  }

  const handleToggleModule = async (id: BuiltInModuleId) => {
    const next = await toggleModuleEnabled(id);
    setState(next);
  };

  const handleApplyPreset = async (presetId: string | null) => {
    const next = await applyPresetById(presetId);
    setState(next);
    showToast(presetId ? `Applied preset: ${presetId}` : 'All modules turned OFF');
  };

  const handleOpenSidePanel = async () => {
    try {
      await sendBgMessage({ type: 'OPEN_SIDE_PANEL' });
      window.close();
    } catch {
      showToast('Open Side Panel from Chrome toolbar menu.');
    }
  };

  const handleCapture = async () => {
    try {
      const res = await sendBgMessage<{ ok: boolean; error?: string }>({
        type: 'CAPTURE_AND_ANNOTATE',
        tabId: activeTab.tabId ?? undefined
      });
      if (!res?.ok) {
        showToast(res?.error || 'Unable to capture tab.');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Capture failed');
    }
  };

  const handleCopyBug = async (format: 'md' | 'jira') => {
    try {
      const ctx = await sendBgMessage<BugReportContext>({
        type: 'GET_BUG_CONTEXT',
        tabId: activeTab.tabId ?? undefined
      });
      const text =
        format === 'jira' ? formatBugReportJira(ctx) : formatBugReportMarkdown(ctx);
      await navigator.clipboard.writeText(text);
      showToast(`Copied Bug Report (${format.toUpperCase()})!`);
    } catch {
      showToast('Failed to copy bug report.');
    }
  };

  return (
    <div className="min-h-[520px] bg-slate-950 text-slate-100 flex flex-col">
      {/* Header */}
      <header className="px-3.5 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-blue-600 text-white font-bold text-xs flex items-center justify-center">
            SQ
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-bold leading-none">SQA Hub</h1>
              <span
                data-testid={TID.popup.activeModulesBadge}
                className="text-xs px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-mono"
              >
                {enabledCount} ON
              </span>
            </div>
            <div className="text-xs text-slate-400 truncate max-w-[180px] mt-0.5">
              {hostname || 'No active web page'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="popup-cmd-palette-btn"
            onClick={() => setPaletteOpen(true)}
            title="Command Palette (Ctrl+Shift+K)"
            className="px-2 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 border border-slate-700 flex items-center gap-1 cursor-pointer"
          >
            <Command className="w-3.5 h-3.5 text-sky-400" />
            Cmd+K
          </button>
          <button
            type="button"
            data-testid="open-sidepanel-btn"
            onClick={() => void handleOpenSidePanel()}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 border border-slate-700 flex items-center gap-1 cursor-pointer"
          >
            <PanelRightOpen className="w-3.5 h-3.5" />
            Workspace
          </button>
        </div>
      </header>

      {/* Restricted URL warning */}
      {activeTab.restricted && activeTab.url && (
        <div
          data-testid="restricted-url-banner"
          className="mx-3 mt-2.5 px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-center gap-1.5"
        >
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
          <span>Browser internal page — page overlays are disabled here.</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="px-3.5 pt-2 border-b border-slate-800 flex gap-4 text-xs font-medium">
        <button
          type="button"
          data-testid={TID.popup.tab('modules')}
          onClick={() => setTab('modules')}
          className={`pb-2 border-b-2 cursor-pointer ${
            tab === 'modules'
              ? 'border-blue-500 text-white'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          QA Modules
        </button>
        <button
          type="button"
          data-testid={TID.popup.tab('extensions')}
          onClick={() => setTab('extensions')}
          className={`pb-2 border-b-2 cursor-pointer ${
            tab === 'extensions'
              ? 'border-blue-500 text-white'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Extensions
        </button>
      </div>

      {/* Main Content */}
      <main className="p-3.5 flex-1">
        {tab === 'modules' ? (
          <ModuleList
            state={state}
            currentHostname={hostname}
            onToggleModule={(id) => void handleToggleModule(id)}
            onApplyPreset={(pid) => void handleApplyPreset(pid)}
            compact
          />
        ) : (
          <ExternalExtensionsPanel onStatusToast={showToast} />
        )}
      </main>

      {/* Toast */}
      {toast && (
        <div
          data-testid="popup-toast"
          className="mx-3.5 mb-2 px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs"
        >
          {toast}
        </div>
      )}

      {/* Quick Actions Footer */}
      <footer className="px-3.5 py-2.5 bg-slate-900 border-t border-slate-800 space-y-1.5">
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            data-testid={TID.popup.captureBtn}
            onClick={() => void handleCapture()}
            className="px-2 py-1.5 rounded-lg text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center gap-1 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
            Annotate
          </button>
          <button
            type="button"
            data-testid={TID.popup.copyBugMdBtn}
            onClick={() => void handleCopyBug('md')}
            className="px-2 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 border border-slate-700 flex items-center justify-center gap-1 cursor-pointer"
          >
            <ClipboardCopy className="w-3.5 h-3.5" />
            Bug MD
          </button>
          <button
            type="button"
            data-testid="popup-copy-bug-jira-btn"
            onClick={() => void handleCopyBug('jira')}
            className="px-2 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 border border-slate-700 flex items-center justify-center gap-1 cursor-pointer"
          >
            <ClipboardCopy className="w-3.5 h-3.5" />
            Jira
          </button>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            data-testid="popup-record-video-btn"
            onClick={() => void sendBgMessage({ type: 'OPEN_TAB_RECORDER', tabId: activeTab.tabId ?? undefined })}
            className="px-2 py-1 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 border border-slate-700 flex items-center justify-center gap-1 cursor-pointer"
          >
            <Video className="w-3.5 h-3.5 text-rose-400" />
            Record Tab
          </button>
          <button
            type="button"
            data-testid="popup-reset-site-btn"
            onClick={() =>
              void sendBgMessage<{ ok: boolean; origin?: string }>({
                type: 'RESET_SITE_ORIGIN',
                tabId: activeTab.tabId ?? undefined
              }).then((r) => showToast(r?.ok ? `Reset ${r.origin}` : 'Reset unavailable'))
            }
            className="px-2 py-1 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 border border-slate-700 flex items-center justify-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
            Reset Site
          </button>
        </div>
      </footer>

      <CommandPaletteModal
        open={paletteOpen}
        state={state}
        onClose={() => setPaletteOpen(false)}
        onToggleModule={(id) => handleToggleModule(id)}
        quickActions={[
          {
            id: 'open-sidepanel',
            label: 'Open Workspace Side Panel',
            hint: 'Alt+Shift+Q',
            onRun: () => void handleOpenSidePanel()
          },
          {
            id: 'capture-annotate',
            label: 'Capture & Annotate Visible Tab',
            hint: 'Alt+Shift+S',
            onRun: () => void handleCapture()
          },
          {
            id: 'copy-bug-md',
            label: 'Copy Bug Report (Markdown)',
            hint: 'Includes console, network & flight steps',
            onRun: () => void handleCopyBug('md')
          }
        ]}
      />
    </div>
  );
};
