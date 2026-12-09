import React, { useState } from 'react';
import { Copy, Layers, Paintbrush, Play, Trash2 } from 'lucide-react';
import type { DomBoundaryInfo, HubState } from '../shared/types/module';
import { toggleModuleEnabled, updateHubState } from '../shared/storage/hubStorage';
import { sendBgMessage } from '../shared/messaging/bridge';
import {
  formatRecordedCypress,
  formatRecordedPlaywright
} from '../shared/utils/actionRecorder';
import { ToggleSwitch } from './ToggleSwitch';
import { TID } from '../shared/testids';

interface Props {
  state: HubState;
  activeTabId: number | null;
  activeUrl: string;
  onStateChange: (next: HubState) => void;
  onToast: (msg: string) => void;
}

export const Phase2VisualAndAutoPanel: React.FC<Props> = ({
  state,
  activeTabId,
  activeUrl,
  onStateChange,
  onToast
}) => {
  const [boundaries, setBoundaries] = useState<DomBoundaryInfo | null>(null);
  const [exportFormat, setExportFormat] = useState<'playwright' | 'cypress'>('playwright');

  const updateDesign = async (patch: Partial<HubState['designOverlay']>) => {
    const next = await updateHubState((prev) => ({
      ...prev,
      designOverlay: { ...prev.designOverlay, ...patch }
    }));
    onStateChange(next);
  };

  const updatePseudo = async (patch: Partial<HubState['pseudoL10n']>) => {
    const next = await updateHubState((prev) => ({
      ...prev,
      modules: {
        ...prev.modules,
        'pseudo-l10n': { ...prev.modules['pseudo-l10n'], enabled: true }
      },
      pseudoL10n: { ...prev.pseudoL10n, ...patch }
    }));
    onStateChange(next);
  };

  const handleScanBoundaries = async () => {
    try {
      const info = await sendBgMessage<DomBoundaryInfo>({
        type: 'GET_DOM_BOUNDARIES',
        tabId: activeTabId ?? undefined
      });
      if (info && typeof info.iframeCount === 'number') {
        setBoundaries(info);
        onToast(`Found ${info.iframeCount} iframes & ${info.shadowHostCount} shadow hosts.`);
      }
    } catch {
      onToast('Could not inspect boundaries on current tab.');
    }
  };

  const generatedCode =
    exportFormat === 'playwright'
      ? formatRecordedPlaywright(state.recordedActions, activeUrl || 'http://127.0.0.1:4173')
      : formatRecordedCypress(state.recordedActions, activeUrl || 'http://127.0.0.1:4173');

  return (
    <div className="space-y-4 text-xs" data-testid="phase2-visual-auto-panel">
      {/* Font & Color Inspector + Pseudo-L10n */}
      <section className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
        <div className="flex items-center gap-1.5 font-semibold text-slate-100">
          <Paintbrush className="w-3.5 h-3.5 text-purple-400" />
          Style Inspector &amp; Pseudo-L10n / RTL
        </div>

        <div className="flex items-center justify-between">
          <span>Font, Color &amp; Spacing Inspector</span>
          <ToggleSwitch
            checked={Boolean(state.modules['style-inspector']?.enabled)}
            onChange={() => void toggleModuleEnabled('style-inspector').then(onStateChange)}
            label="Style Inspector"
            testId={TID.sidepanel.moduleToggle('style-inspector')}
          />
        </div>

        <div className="flex items-center justify-between">
          <span>Pseudo-L10n &amp; RTL Mode</span>
          <ToggleSwitch
            checked={Boolean(state.modules['pseudo-l10n']?.enabled)}
            onChange={() => void toggleModuleEnabled('pseudo-l10n').then(onStateChange)}
            label="Pseudo-L10n Master"
            testId={TID.sidepanel.moduleToggle('pseudo-l10n')}
          />
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            data-testid={TID.sidepanel.visualAuto.pseudoExpandBtn}
            onClick={() => void updatePseudo({ expandText: !state.pseudoL10n.expandText })}
            className={`py-1.5 rounded-lg border cursor-pointer ${
              state.pseudoL10n.expandText
                ? 'bg-purple-600/20 border-purple-500 text-purple-300'
                : 'bg-slate-950 border-slate-700 text-slate-300'
            }`}
          >
            Text 1.5x: {state.pseudoL10n.expandText ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            data-testid={TID.sidepanel.visualAuto.pseudoRtlBtn}
            onClick={() => void updatePseudo({ rtl: !state.pseudoL10n.rtl })}
            className={`py-1.5 rounded-lg border cursor-pointer ${
              state.pseudoL10n.rtl
                ? 'bg-purple-600/20 border-purple-500 text-purple-300'
                : 'bg-slate-950 border-slate-700 text-slate-300'
            }`}
          >
            RTL (dir=rtl): {state.pseudoL10n.rtl ? 'ON' : 'OFF'}
          </button>
        </div>
      </section>

      {/* Design Overlay (Figma Compare) */}
      <section className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-slate-100">Design Overlay (Figma Compare)</span>
          <ToggleSwitch
            checked={Boolean(state.modules['design-overlay']?.enabled)}
            onChange={() => void toggleModuleEnabled('design-overlay').then(onStateChange)}
            label="Design Overlay"
            testId={TID.sidepanel.moduleToggle('design-overlay')}
          />
        </div>
        <input
          type="file"
          accept="image/*"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
              if (typeof reader.result === 'string') {
                void updateDesign({ imageDataUrl: reader.result });
                onToast('Loaded mockup image');
              }
            };
            reader.readAsDataURL(file);
          }}
          className="block w-full text-slate-400 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:bg-slate-800 file:text-slate-200 cursor-pointer"
        />
        <div className="grid grid-cols-3 gap-2">
          <label className="space-y-1">
            <span className="text-slate-400">Opacity ({Math.round(state.designOverlay.opacity * 100)}%)</span>
            <input
              type="range"
              min="0.1"
              max="1"
              step="0.05"
              value={state.designOverlay.opacity}
              onChange={(e) => void updateDesign({ opacity: Number(e.target.value) })}
              className="w-full"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Offset X</span>
            <input
              type="number"
              value={state.designOverlay.offsetX}
              onChange={(e) => void updateDesign({ offsetX: Number(e.target.value) })}
              className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Offset Y</span>
            <input
              type="number"
              value={state.designOverlay.offsetY}
              onChange={(e) => void updateDesign({ offsetY: Number(e.target.value) })}
              className="w-full px-2 py-1 rounded bg-slate-950 border border-slate-700 font-mono"
            />
          </label>
        </div>
      </section>

      {/* Action Recorder & DOM Boundaries */}
      <section className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-semibold text-slate-100">
            <Play className="w-3.5 h-3.5 text-rose-400" />
            Mini Action Recorder ({state.recordedActions.length})
          </div>
          <ToggleSwitch
            checked={Boolean(state.modules['action-recorder']?.enabled)}
            onChange={() => void toggleModuleEnabled('action-recorder').then(onStateChange)}
            label="Action Recorder"
            testId={TID.sidepanel.moduleToggle('action-recorder')}
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => setExportFormat('playwright')}
              className={`px-2 py-1 rounded cursor-pointer ${
                exportFormat === 'playwright' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300'
              }`}
            >
              Playwright
            </button>
            <button
              type="button"
              onClick={() => setExportFormat('cypress')}
              className={`px-2 py-1 rounded cursor-pointer ${
                exportFormat === 'cypress' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300'
              }`}
            >
              Cypress
            </button>
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              data-testid="recorder-copy-code-btn"
              onClick={() => {
                void navigator.clipboard?.writeText(generatedCode);
                onToast(`Copied ${exportFormat} test snippet`);
              }}
              className="px-2 py-1 rounded bg-slate-800 border border-slate-700 flex items-center gap-1 cursor-pointer"
            >
              <Copy className="w-3 h-3" />
              Copy
            </button>
            <button
              type="button"
              data-testid="recorder-clear-actions-btn"
              onClick={() =>
                void updateHubState((prev) => ({ ...prev, recordedActions: [] })).then(onStateChange)
              }
              className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
              title="Clear recorded steps"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <pre
          data-testid={TID.sidepanel.visualAuto.recordedCodePreview}
          className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 font-mono max-h-[170px] overflow-auto text-slate-200"
        >
          {generatedCode}
        </pre>

        <div className="pt-2 border-t border-slate-800 space-y-2">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-semibold text-slate-100">
              <Layers className="w-3.5 h-3.5 text-cyan-400" />
              Shadow DOM &amp; iFrame Detector
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid={TID.sidepanel.visualAuto.scanBoundariesBtn}
                onClick={() => void handleScanBoundaries()}
                className="px-2 py-1 rounded bg-slate-800 border border-slate-700 cursor-pointer"
              >
                Scan
              </button>
              <ToggleSwitch
                checked={Boolean(state.modules['dom-boundary-detector']?.enabled)}
                onChange={() =>
                  void toggleModuleEnabled('dom-boundary-detector').then(onStateChange)
                }
                label="Shadow & iFrame Overlay"
                testId={TID.sidepanel.moduleToggle('dom-boundary-detector')}
              />
            </div>
          </div>
          {boundaries && (
            <div
              data-testid={TID.sidepanel.visualAuto.boundaryScanResult}
              className="p-2 rounded bg-slate-950 border border-slate-800 font-mono"
            >
              iframes: {boundaries.iframeCount} | shadowRoots: {boundaries.shadowHostCount}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
