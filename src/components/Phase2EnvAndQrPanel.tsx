import React, { useEffect, useState } from 'react';
import { Globe, Plus, QrCode, RotateCcw } from 'lucide-react';
import type { EnvTarget, HubState } from '../shared/types/module';
import { switchEnvironmentUrl } from '../shared/utils/envSwitcher';
import { generateQrSvg } from '../shared/utils/qrGenerator';
import { sendBgMessage } from '../shared/messaging/bridge';
import { updateHubState } from '../shared/storage/hubStorage';
import { TID } from '../shared/testids';

interface Props {
  state: HubState;
  activeTabId: number | null;
  activeUrl: string;
  onStateChange: (next: HubState) => void;
  onToast: (msg: string) => void;
}

export const Phase2EnvAndQrPanel: React.FC<Props> = ({
  state,
  activeTabId,
  activeUrl,
  onStateChange,
  onToast
}) => {
  const [qrInputUrl, setQrInputUrl] = useState(activeUrl || 'https://example.com');
  const [qrSvg, setQrSvg] = useState<string>('');
  const [newLabel, setNewLabel] = useState('');
  const [newBaseUrl, setNewBaseUrl] = useState('');
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    if (activeUrl) setQrInputUrl(activeUrl);
  }, [activeUrl]);

  useEffect(() => {
    if (!qrInputUrl.trim()) return;
    void generateQrSvg(qrInputUrl)
      .then(setQrSvg)
      .catch(() => setQrSvg(''));
  }, [qrInputUrl]);

  const group = state.envGroups[0];

  const handleSwitchEnv = async (target: EnvTarget) => {
    const nextUrl = switchEnvironmentUrl(activeUrl || target.baseUrl, target.baseUrl);
    if (!nextUrl) {
      onToast('Invalid target environment URL.');
      return;
    }
    await sendBgMessage({
      type: 'SWITCH_TAB_URL',
      tabId: activeTabId ?? undefined,
      url: nextUrl
    });
    onToast(`Switched to ${target.label}: ${nextUrl}`);
  };

  const handleAddTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim() || !newBaseUrl.trim() || !group) return;
    const next = await updateHubState((prev) => ({
      ...prev,
      envGroups: prev.envGroups.map((g, i) =>
        i === 0
          ? {
              ...g,
              targets: [
                ...g.targets,
                { id: `env-${Date.now()}`, label: newLabel.trim(), baseUrl: newBaseUrl.trim() }
              ]
            }
          : g
      )
    }));
    onStateChange(next);
    setNewLabel('');
    setNewBaseUrl('');
    onToast('Added environment target');
  };

  const handleResetSite = async () => {
    setResetting(true);
    try {
      const res = await sendBgMessage<{ ok: boolean; origin?: string; error?: string }>({
        type: 'RESET_SITE_ORIGIN',
        tabId: activeTabId ?? undefined
      });
      if (res?.ok) {
        onToast(`Reset origin & reloaded: ${res.origin}`);
      } else {
        onToast(res?.error || 'Could not reset site origin.');
      }
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-4 text-xs" data-testid="phase2-env-qr-panel">
      {/* Environment Switcher */}
      <section className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
        <div className="flex items-center gap-1.5 font-semibold text-slate-100">
          <Globe className="w-3.5 h-3.5 text-blue-400" />
          Environment Switcher
        </div>
        <p className="text-slate-400">
          Preserves current path, query, and hash when jumping between environments.
        </p>

        <div className="grid grid-cols-2 gap-1.5">
          {group?.targets.map((t) => (
            <button
              key={t.id}
              type="button"
              data-testid={TID.sidepanel.env.switchBtn(t.label)}
              onClick={() => void handleSwitchEnv(t)}
              className="p-2 rounded-lg bg-slate-950 border border-slate-800 hover:border-blue-500 text-left cursor-pointer"
            >
              <div className="font-semibold text-slate-100">{t.label}</div>
              <div className="font-mono text-slate-400 truncate">{t.baseUrl}</div>
            </button>
          ))}
        </div>

        <form onSubmit={(e) => void handleAddTarget(e)} className="grid grid-cols-5 gap-1.5 pt-1">
          <input
            type="text"
            data-testid={TID.sidepanel.env.labelInput}
            placeholder="UAT"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            className="col-span-2 px-2 py-1.5 rounded bg-slate-950 border border-slate-700"
          />
          <input
            type="text"
            data-testid={TID.sidepanel.env.urlInput}
            placeholder="https://uat.app.com"
            value={newBaseUrl}
            onChange={(e) => setNewBaseUrl(e.target.value)}
            className="col-span-2 px-2 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
          />
          <button
            type="submit"
            data-testid={TID.sidepanel.env.addBtn}
            className="px-2 py-1.5 rounded bg-blue-600 text-white flex items-center justify-center cursor-pointer"
            title="Add Environment"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </form>
      </section>

      {/* One-Click Site Reset */}
      <section className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-slate-100">One-Click Site Reset</span>
          <button
            type="button"
            data-testid={TID.sidepanel.env.siteResetBtn}
            disabled={resetting}
            onClick={() => void handleResetSite()}
            className="px-3 py-1.5 rounded-lg bg-rose-600/20 border border-rose-500/40 text-rose-300 hover:bg-rose-600/30 font-medium flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {resetting ? 'Resetting...' : 'Clear Site & Reload'}
          </button>
        </div>
        <p className="text-slate-400">
          Clears Cookies, localStorage, sessionStorage, Cache &amp; IndexedDB for this origin only.
        </p>
      </section>

      {/* Mobile Testing QR Code */}
      <section className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
        <div className="flex items-center gap-1.5 font-semibold text-slate-100">
          <QrCode className="w-3.5 h-3.5 text-emerald-400" />
          Mobile Testing QR Code (Offline)
        </div>
        <input
          type="text"
          data-testid="qr-url-input"
          value={qrInputUrl}
          onChange={(e) => setQrInputUrl(e.target.value)}
          className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700 font-mono"
        />
        {qrSvg && (
          <div
            data-testid={TID.sidepanel.env.qrContainer}
            className="bg-white p-2 rounded-lg w-fit mx-auto"
            dangerouslySetInnerHTML={{ __html: qrSvg }}
          />
        )}
      </section>
    </div>
  );
};
