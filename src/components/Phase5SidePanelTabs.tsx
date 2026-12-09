import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Copy,
  Database,
  Globe2,
  Keyboard,
  ShieldCheck,
  Table2
} from 'lucide-react';
import type {
  HubState,
  I18nAuditReport,
  IdbAndBloatReport,
  KeyboardA11yReport,
  SecurityHeaderGradeReport,
  TestMatrixReport
} from '../shared/types/module';
import { sendBgMessage } from '../shared/messaging/bridge';
import { diffRgbaPixels } from '../shared/utils/phase5UiAndData';
import { TID } from '../shared/testids';

interface Phase5SidePanelTabsProps {
  state: HubState;
  activeTabId: number | null;
  activeUrl: string;
  onStateChange: (next: HubState) => void;
  onToast: (msg: string) => void;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

export const Phase5SidePanelTabs: React.FC<Phase5SidePanelTabsProps> = ({
  activeTabId,
  activeUrl,
  onToast
}) => {
  const tabId = activeTabId ?? undefined;

  // Visual Baseline Pixel-Diff
  const [baselineDataUrl, setBaselineDataUrl] = useState<string>('');
  const [afterDataUrl, setAfterDataUrl] = useState<string>('');
  const [diffStats, setDiffStats] = useState<{
    changedPixels: number;
    totalPixels: number;
    mismatchPct: number;
  } | null>(null);
  const diffCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Reports
  const [matrixReport, setMatrixReport] = useState<TestMatrixReport | null>(null);
  const [i18nReport, setI18nReport] = useState<I18nAuditReport | null>(null);
  const [kbReport, setKbReport] = useState<KeyboardA11yReport | null>(null);
  const [secReport, setSecReport] = useState<SecurityHeaderGradeReport | null>(null);
  const [idbReport, setIdbReport] = useState<IdbAndBloatReport | null>(null);

  const handleCaptureBaseline = async () => {
    const res = await sendBgMessage<{ ok: boolean; dataUrl?: string; error?: string }>({
      type: 'CAPTURE_TAB_SCREENSHOT_DATAURL',
      tabId
    });
    if (!res?.ok || !res.dataUrl) {
      onToast(res?.error || 'Could not capture tab baseline.');
      return;
    }
    setBaselineDataUrl(res.dataUrl);
    setDiffStats(null);
    onToast('Captured Visual Baseline screenshot!');
  };

  const handleCompareAfter = async () => {
    if (!baselineDataUrl) {
      onToast('Capture a Baseline screenshot first.');
      return;
    }
    const res = await sendBgMessage<{ ok: boolean; dataUrl?: string; error?: string }>({
      type: 'CAPTURE_TAB_SCREENSHOT_DATAURL',
      tabId
    });
    if (!res?.ok || !res.dataUrl) {
      onToast(res?.error || 'Could not capture After screenshot.');
      return;
    }
    setAfterDataUrl(res.dataUrl);

    try {
      const [imgA, imgB] = await Promise.all([
        loadImageElement(baselineDataUrl),
        loadImageElement(res.dataUrl)
      ]);
      const w = Math.min(imgA.width, imgB.width, 640);
      const h = Math.min(imgA.height, imgB.height, 400);
      const cA = document.createElement('canvas');
      cA.width = w;
      cA.height = h;
      const ctxA = cA.getContext('2d');
      const cB = document.createElement('canvas');
      cB.width = w;
      cB.height = h;
      const ctxB = cB.getContext('2d');
      if (!ctxA || !ctxB) return;

      ctxA.drawImage(imgA, 0, 0, w, h);
      ctxB.drawImage(imgB, 0, 0, w, h);
      const dataA = ctxA.getImageData(0, 0, w, h).data;
      const dataB = ctxB.getImageData(0, 0, w, h).data;
      const diff = diffRgbaPixels(dataA, dataB, w, h);

      setDiffStats({
        changedPixels: diff.changedPixels,
        totalPixels: diff.totalPixels,
        mismatchPct: diff.mismatchPct
      });

      const canvas = diffCanvasRef.current;
      if (canvas) {
        canvas.width = w;
        canvas.height = h;
        const ctxOut = canvas.getContext('2d');
        if (ctxOut) {
          const outImg = ctxOut.createImageData(w, h);
          outImg.data.set(diff.diffMask);
          ctxOut.putImageData(outImg, 0, 0);
        }
      }
      onToast(`Pixel-Diff: ${diff.mismatchPct}% changed (${diff.changedPixels} px)`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Pixel diff comparison failed');
    }
  };

  const handleGenerateMatrix = async () => {
    const res = await sendBgMessage<TestMatrixReport & { error?: string }>({
      type: 'GENERATE_TEST_MATRIX',
      tabId
    });
    if (res?.error) {
      onToast(res.error);
      return;
    }
    setMatrixReport(res);
    onToast(`Generated ${res.cases.length} test cases`);
  };

  const handleRunI18n = async () => {
    const res = await sendBgMessage<I18nAuditReport & { error?: string }>({
      type: 'RUN_I18N_AUDIT',
      tabId
    });
    if (res?.error) {
      onToast(res.error);
      return;
    }
    setI18nReport(res);
    onToast(`i18n Audit: ${res.issueCount} issue(s)`);
  };

  const handleRunKeyboard = async () => {
    const res = await sendBgMessage<KeyboardA11yReport & { error?: string }>({
      type: 'RUN_KEYBOARD_A11Y_AUDIT',
      tabId
    });
    if (res?.error) {
      onToast(res.error);
      return;
    }
    setKbReport(res);
    onToast(`Keyboard Audit: ${res.issues.length} issue(s) across ${res.tabbableCount} tabbables`);
  };

  const handleRunSecGrade = async () => {
    const res = await sendBgMessage<SecurityHeaderGradeReport & { error?: string }>({
      type: 'RUN_SECURITY_HEADER_GRADE',
      url: activeUrl || undefined,
      tabId
    });
    if (res?.error) {
      onToast(res.error);
      return;
    }
    setSecReport(res);
    onToast(`Security Grade: ${res.grade} (${res.score}/100)`);
  };

  const handleRunIdbAudit = async () => {
    const res = await sendBgMessage<IdbAndBloatReport & { error?: string }>({
      type: 'RUN_IDB_BLOAT_AUDIT',
      tabId
    });
    if (res?.error) {
      onToast(res.error);
      return;
    }
    setIdbReport(res);
    onToast(`Cookie header footprint: ${res.totalCookieHeaderBytes} bytes`);
  };

  return (
    <div className="space-y-4 text-xs">
      {/* 5B: Visual Baseline Pixel-Diff */}
      <section className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
        <div className="flex items-center gap-2 font-semibold text-sm">
          <Camera className="w-4 h-4 text-rose-400" />
          <span>Visual Baseline Pixel-Diff Checker</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid={TID.sidepanel.phase5.pixeldiffBaselineBtn}
            onClick={() => void handleCaptureBaseline()}
            className="py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 font-medium cursor-pointer"
          >
            {baselineDataUrl ? 'Re-Capture Baseline' : '1. Capture Baseline'}
          </button>
          <button
            type="button"
            data-testid={TID.sidepanel.phase5.pixeldiffCompareBtn}
            onClick={() => void handleCompareAfter()}
            disabled={!baselineDataUrl}
            className="py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white font-semibold cursor-pointer"
          >
            2. Compare Current
          </button>
        </div>

        {(baselineDataUrl || afterDataUrl) && (
          <div className="grid grid-cols-2 gap-2">
            {baselineDataUrl && (
              <div>
                <div className="text-[10px] text-slate-400 mb-0.5">Baseline</div>
                <img
                  src={baselineDataUrl}
                  alt="Baseline"
                  data-testid={TID.sidepanel.phase5.pixeldiffBaselineImg}
                  className="w-full rounded border border-slate-700"
                />
              </div>
            )}
            {afterDataUrl && (
              <div>
                <div className="text-[10px] text-slate-400 mb-0.5">Current</div>
                <img
                  src={afterDataUrl}
                  alt="After"
                  data-testid="pixeldiff-after-img"
                  className="w-full rounded border border-slate-700"
                />
              </div>
            )}
          </div>
        )}

        {diffStats && (
          <div className="space-y-1.5">
            <div
              data-testid={TID.sidepanel.phase5.pixeldiffSummary}
              className="p-2 rounded bg-slate-950 border border-slate-800 font-mono flex items-center justify-between"
            >
              <span>Mismatch: {diffStats.mismatchPct}%</span>
              <span className="text-rose-400">
                {diffStats.changedPixels} / {diffStats.totalPixels} px
              </span>
            </div>
            <canvas
              ref={diffCanvasRef}
              data-testid={TID.sidepanel.phase5.pixeldiffCanvas}
              className="w-full rounded border border-rose-500/40"
            />
          </div>
        )}
      </section>

      {/* 5B: Auto Test Matrix & expect() Generator */}
      <section className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Table2 className="w-4 h-4 text-emerald-400" />
            <span>Auto Test Matrix & expect() Gen</span>
          </div>
          {matrixReport && (
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(matrixReport.playwrightSnippet);
                onToast('Copied Playwright test snippet');
              }}
              className="px-2 py-1 rounded bg-slate-800 border border-slate-700 flex items-center gap-1 cursor-pointer"
            >
              <Copy className="w-3 h-3" />
              Copy Spec
            </button>
          )}
        </div>
        <button
          type="button"
          data-testid={TID.sidepanel.phase5.matrixGenerateBtn}
          onClick={() => void handleGenerateMatrix()}
          className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
        >
          Generate Form Test Matrix + Playwright expect()
        </button>

        {matrixReport && (
          <div className="space-y-2">
            <div className="max-h-36 overflow-y-auto border border-slate-800 rounded bg-slate-950 divide-y divide-slate-800/70">
              {matrixReport.cases.map((tc) => (
                <div key={tc.id} data-testid={TID.sidepanel.phase5.matrixCaseRow} className="p-1.5 text-[11px]">
                  <span
                    className={`uppercase font-mono font-bold mr-1.5 ${
                      tc.caseType === 'positive'
                        ? 'text-emerald-400'
                        : tc.caseType === 'boundary'
                          ? 'text-amber-400'
                          : 'text-rose-400'
                    }`}
                  >
                    [{tc.caseType}]
                  </span>
                  <span className="text-slate-200">{tc.title}</span>
                </div>
              ))}
            </div>
            <pre
              data-testid={TID.sidepanel.phase5.matrixPlaywrightOutput}
              className="p-2 rounded bg-slate-950 border border-slate-800 font-mono text-[11px] max-h-32 overflow-auto whitespace-pre"
            >
              {matrixReport.playwrightSnippet}
            </pre>
          </div>
        )}
      </section>

      {/* 5B & 5C: i18n Locale Auditor + Keyboard Focus-Trap Runner */}
      <section className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
        <div className="font-semibold text-sm flex items-center gap-2">
          <Globe2 className="w-4 h-4 text-sky-400" />
          <span>i18n Key & Keyboard Focus-Trap Audits</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid={TID.sidepanel.phase5.i18nScanBtn}
            onClick={() => void handleRunI18n()}
            className="py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold cursor-pointer"
          >
            Scan i18n / NaN
          </button>
          <button
            type="button"
            data-testid={TID.sidepanel.phase5.kbAuditBtn}
            onClick={() => void handleRunKeyboard()}
            className="py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold flex items-center justify-center gap-1 cursor-pointer"
          >
            <Keyboard className="w-3.5 h-3.5" />
            Keyboard Audit
          </button>
        </div>

        {i18nReport && (
          <div className="space-y-1">
            <div data-testid="i18n-issue-count" className="font-semibold text-sky-300">
              i18n & Locale Findings: {i18nReport.issueCount}
            </div>
            <div className="max-h-28 overflow-y-auto space-y-1">
              {i18nReport.issues.map((iss, i) => (
                <div
                  key={i}
                  data-testid={TID.sidepanel.phase5.i18nIssueItem}
                  className="p-1.5 rounded bg-slate-950 border border-sky-500/30 font-mono text-[11px] truncate"
                >
                  [{iss.kind}] {iss.snippet}
                </div>
              ))}
            </div>
          </div>
        )}

        {kbReport && (
          <div className="space-y-1 pt-1 border-t border-slate-800">
            <div className="font-semibold text-indigo-300">
              Tabbables: {kbReport.tabbableCount} • Keyboard Issues: {kbReport.issues.length}
            </div>
            <div className="max-h-28 overflow-y-auto space-y-1">
              {kbReport.issues.map((iss, i) => (
                <div
                  key={i}
                  data-testid={TID.sidepanel.phase5.kbIssueItem}
                  className="p-1.5 rounded bg-slate-950 border border-indigo-500/30 font-mono text-[11px] truncate"
                >
                  [{iss.kind}] {iss.selector} — {iss.detail}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 5A & 5C: Security Header A-F Grader & IndexedDB / Cookie Bloat */}
      <section className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
        <div className="font-semibold text-sm flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-amber-400" />
          <span>Security Header Grade & Cookie Bloat</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid={TID.sidepanel.phase5.secGradeBtn}
            onClick={() => void handleRunSecGrade()}
            className="py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold cursor-pointer"
          >
            Grade Headers (A–F)
          </button>
          <button
            type="button"
            data-testid={TID.sidepanel.phase5.idbAuditBtn}
            onClick={() => void handleRunIdbAudit()}
            className="py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 font-semibold flex items-center justify-center gap-1 cursor-pointer"
          >
            <Database className="w-3.5 h-3.5" />
            IDB & Cookie Bloat
          </button>
        </div>

        {secReport && (
          <div className="p-2 rounded bg-slate-950 border border-slate-800 space-y-1">
            <div className="flex items-center justify-between font-semibold">
              <span>Security Posture</span>
              <span
                data-testid={TID.sidepanel.phase5.secGradeBadge}
                className={`px-2 py-0.5 rounded font-mono ${
                  secReport.score >= 70
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-rose-500/20 text-rose-300'
                }`}
              >
                Grade {secReport.grade} ({secReport.score}/100)
              </span>
            </div>
            <div className="max-h-28 overflow-y-auto space-y-0.5 text-[11px] font-mono">
              {secReport.findings.map((f, i) => (
                <div
                  key={i}
                  className={
                    f.status === 'pass'
                      ? 'text-emerald-300'
                      : f.status === 'warn'
                        ? 'text-amber-300'
                        : 'text-rose-300'
                  }
                >
                  [{f.status.toUpperCase()}] {f.header}: {f.present ? f.value : 'Missing'}
                </div>
              ))}
            </div>
          </div>
        )}

        {idbReport && (
          <div
            data-testid={TID.sidepanel.phase5.idbBloatResult}
            className="p-2 rounded bg-slate-950 border border-slate-800 font-mono text-[11px] space-y-1"
          >
            <div className="flex items-center justify-between">
              <span data-testid="idb-cookie-bytes">
                Cookie Header Size: {idbReport.totalCookieHeaderBytes} B
              </span>
              {idbReport.exceeds4KbLimit && (
                <span className="text-rose-400 font-bold flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  &gt;4KB (HTTP 431 Risk)
                </span>
              )}
            </div>
            <div>
              IndexedDB Stores: {idbReport.databases.length}{' '}
              {idbReport.usageMb !== null ? `• Storage Usage: ${idbReport.usageMb} MB` : ''}
            </div>
            {idbReport.bloatedCookies.map((c, idx) => (
              <div key={idx} className="text-amber-300">
                • Bloated Cookie: {c.name} ({c.bytes} bytes)
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
