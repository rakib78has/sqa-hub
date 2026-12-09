import React, { useState } from 'react';
import {
  Activity,
  CheckSquare,
  Download,
  FilePlus2,
  Plus,
  ShieldCheck,
  Trash2,
  Video
} from 'lucide-react';
import type {
  HubState,
  SecurityAuditReport,
  WebVitalsMetrics
} from '../shared/types/module';
import { sendBgMessage } from '../shared/messaging/bridge';
import { buildDummyFileSpec, type DummyFileKind } from '../shared/utils/dummyFiles';
import { updateHubState } from '../shared/storage/hubStorage';
import { TID } from '../shared/testids';

interface Props {
  state: HubState;
  activeTabId: number | null;
  hostname: string;
  onStateChange: (next: HubState) => void;
  onToast: (msg: string) => void;
}

const DUMMY_KINDS: Array<{ kind: DummyFileKind; label: string }> = [
  { kind: 'png-1kb', label: '1KB PNG' },
  { kind: 'pdf-1kb', label: '1KB PDF' },
  { kind: 'csv-1kb', label: '1KB CSV' },
  { kind: 'txt-1mb', label: '1MB TXT' },
  { kind: 'bin-5mb', label: '5MB BIN' },
  { kind: 'fake-jpg-exe', label: 'Fake .jpg' }
];

export const Phase2SecurityPerfNotesPanel: React.FC<Props> = ({
  state,
  activeTabId,
  hostname,
  onStateChange,
  onToast
}) => {
  const [secReport, setSecReport] = useState<SecurityAuditReport | null>(null);
  const [vitals, setVitals] = useState<WebVitalsMetrics | null>(null);
  const [newCheckText, setNewCheckText] = useState('');

  const domainKey = hostname || 'global';
  const domainData = state.qaNotesByDomain[domainKey] ?? {
    checklist: [],
    notes: '',
    updatedAt: Date.now()
  };

  const handleSecurityAudit = async () => {
    try {
      const report = await sendBgMessage<SecurityAuditReport>({
        type: 'RUN_SECURITY_AUDIT',
        tabId: activeTabId ?? undefined
      });
      if (report && Array.isArray(report.secrets)) {
        setSecReport(report);
        onToast(
          `Security scan: ${report.secrets.length} secrets/PII, ${report.cookieIssues.length} cookie flags`
        );
      }
    } catch {
      onToast('Could not run security scan on current tab.');
    }
  };

  const handleGetVitals = async () => {
    try {
      const res = await sendBgMessage<WebVitalsMetrics>({
        type: 'GET_WEB_VITALS',
        tabId: activeTabId ?? undefined
      });
      if (res && typeof res.domNodes === 'number') {
        setVitals(res);
      }
    } catch {
      onToast('Unable to read Web Vitals on current tab.');
    }
  };

  const handleDownloadDummy = (kind: DummyFileKind) => {
    const spec = buildDummyFileSpec(kind);
    const buffer = new ArrayBuffer(spec.bytes.byteLength);
    new Uint8Array(buffer).set(spec.bytes);
    const blob = new Blob([buffer], { type: spec.mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = spec.filename;
    a.click();
    URL.revokeObjectURL(url);
    onToast(`Downloaded ${spec.filename}`);
  };

  const saveDomainNotes = async (
    patch: Partial<typeof domainData>
  ) => {
    const next = await updateHubState((prev) => ({
      ...prev,
      qaNotesByDomain: {
        ...prev.qaNotesByDomain,
        [domainKey]: {
          ...domainData,
          ...patch,
          updatedAt: Date.now()
        }
      }
    }));
    onStateChange(next);
  };

  const handleAddChecklist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCheckText.trim()) return;
    await saveDomainNotes({
      checklist: [
        ...domainData.checklist,
        { id: `chk-${Date.now()}`, text: newCheckText.trim(), done: false }
      ]
    });
    setNewCheckText('');
  };

  const handleExportNotesMd = async () => {
    const lines = [
      `## Exploratory QA Notes (${domainKey})`,
      ``,
      `### Checklist`,
      ...domainData.checklist.map((c) => `- [${c.done ? 'x' : ' '}] ${c.text}`),
      ``,
      `### Notes`,
      domainData.notes || '_No notes._'
    ];
    await navigator.clipboard?.writeText(lines.join('\n'));
    onToast('Copied QA Notes as Markdown');
  };

  return (
    <div className="space-y-4 text-xs" data-testid="phase2-sec-perf-panel">
      {/* Secret & Cookie Security Audit */}
      <section className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 font-semibold text-slate-100">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            Secret, Cookie &amp; Mixed Content Audit
          </span>
          <button
            type="button"
            data-testid={TID.sidepanel.securityQa.runSecurityAuditBtn}
            onClick={() => void handleSecurityAudit()}
            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium cursor-pointer"
          >
            Scan Now
          </button>
        </div>

        {secReport && (
          <div data-testid={TID.sidepanel.securityQa.securityAuditResults} className="space-y-2">
            <div className="grid grid-cols-3 gap-1.5 text-center">
              <div className="p-2 rounded bg-slate-950 border border-slate-800">
                <div className="font-bold text-rose-400" data-testid={TID.sidepanel.securityQa.secretsCount}>
                  {secReport.secrets.length}
                </div>
                <div className="text-slate-400">Secrets/PII</div>
              </div>
              <div className="p-2 rounded bg-slate-950 border border-slate-800">
                <div className="font-bold text-amber-400">{secReport.cookieIssues.length}</div>
                <div className="text-slate-400">Cookie Flags</div>
              </div>
              <div className="p-2 rounded bg-slate-950 border border-slate-800">
                <div className="font-bold text-blue-400">{secReport.mixedContentUrls.length}</div>
                <div className="text-slate-400">Mixed HTTP</div>
              </div>
            </div>
            {secReport.secrets.slice(0, 6).map((s) => (
              <div
                key={s.id}
                data-testid="sec-secret-item"
                className="p-2 rounded bg-rose-950/30 border border-rose-500/30 font-mono text-rose-200"
              >
                [{s.kind}] {s.source}: {s.maskedMatch}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Core Web Vitals Meter */}
      <section className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 font-semibold text-slate-100">
            <Activity className="w-3.5 h-3.5 text-blue-400" />
            Core Web Vitals Meter
          </span>
          <button
            type="button"
            data-testid={TID.sidepanel.securityQa.measureVitalsBtn}
            onClick={() => void handleGetVitals()}
            className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium cursor-pointer"
          >
            Measure
          </button>
        </div>

        {vitals && (
          <div data-testid={TID.sidepanel.securityQa.webVitalsResults} className="grid grid-cols-3 gap-1.5 text-center font-mono">
            <div className="p-2 rounded bg-slate-950 border border-slate-800">
              <div className="font-bold text-slate-100">{vitals.lcpMs ?? '—'} ms</div>
              <div className="text-slate-400">LCP</div>
            </div>
            <div className="p-2 rounded bg-slate-950 border border-slate-800">
              <div className="font-bold text-slate-100">{vitals.cls}</div>
              <div className="text-slate-400">CLS</div>
            </div>
            <div className="p-2 rounded bg-slate-950 border border-slate-800">
              <div className="font-bold text-slate-100">{vitals.ttfbMs ?? '—'} ms</div>
              <div className="text-slate-400">TTFB</div>
            </div>
            <div className="p-2 rounded bg-slate-950 border border-slate-800">
              <div className="font-bold text-slate-100">{vitals.domNodes}</div>
              <div className="text-slate-400">DOM Nodes</div>
            </div>
            <div className="p-2 rounded bg-slate-950 border border-slate-800">
              <div className="font-bold text-slate-100">{vitals.resourceCount}</div>
              <div className="text-slate-400">Assets</div>
            </div>
            <div className="p-2 rounded bg-slate-950 border border-slate-800">
              <div className="font-bold text-slate-100">{vitals.totalTransferKb} KB</div>
              <div className="text-slate-400">Transfer</div>
            </div>
          </div>
        )}
      </section>

      {/* Tab Recorder & Dummy Upload File Generator */}
      <section className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 font-semibold text-slate-100">
            <FilePlus2 className="w-3.5 h-3.5 text-amber-400" />
            Dummy Upload Files &amp; Video Recorder
          </span>
          <button
            type="button"
            data-testid="open-video-recorder-btn"
            onClick={() => void sendBgMessage({ type: 'OPEN_TAB_RECORDER' })}
            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-medium flex items-center gap-1 cursor-pointer"
          >
            <Video className="w-3.5 h-3.5" />
            Record Tab
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {DUMMY_KINDS.map((item) => (
            <button
              key={item.kind}
              type="button"
              data-testid={TID.sidepanel.securityQa.dummyFile(item.kind)}
              onClick={() => handleDownloadDummy(item.kind)}
              className="py-1.5 px-2 rounded bg-slate-950 border border-slate-700 hover:border-blue-500 flex items-center justify-center gap-1 cursor-pointer"
            >
              <Download className="w-3 h-3" />
              {item.label}
            </button>
          ))}
        </div>
      </section>

      {/* Exploratory QA Checklist & Notes */}
      <section className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 font-semibold text-slate-100">
            <CheckSquare className="w-3.5 h-3.5 text-blue-400" />
            QA Notes ({domainKey})
          </span>
          <button
            type="button"
            data-testid={TID.sidepanel.securityQa.notesExportBtn}
            onClick={() => void handleExportNotesMd()}
            className="px-2 py-1 rounded bg-slate-800 border border-slate-700 cursor-pointer"
          >
            Copy MD
          </button>
        </div>

        <form onSubmit={(e) => void handleAddChecklist(e)} className="flex gap-1.5">
          <input
            type="text"
            data-testid={TID.sidepanel.securityQa.checklistInput}
            placeholder="Add exploratory test check..."
            value={newCheckText}
            onChange={(e) => setNewCheckText(e.target.value)}
            className="flex-1 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700"
          />
          <button
            type="submit"
            data-testid={TID.sidepanel.securityQa.checklistAddBtn}
            className="px-2.5 py-1.5 rounded bg-blue-600 text-white cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </form>

        <div className="space-y-1">
          {domainData.checklist.map((item) => (
            <div
              key={item.id}
              data-testid={TID.sidepanel.securityQa.checklistItem}
              className="flex items-center justify-between gap-2 p-1.5 rounded bg-slate-950 border border-slate-800"
            >
              <label className="flex items-center gap-2 flex-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={item.done}
                  onChange={() =>
                    void saveDomainNotes({
                      checklist: domainData.checklist.map((c) =>
                        c.id === item.id ? { ...c, done: !c.done } : c
                      )
                    })
                  }
                />
                <span className={item.done ? 'line-through text-slate-500' : ''}>{item.text}</span>
              </label>
              <button
                type="button"
                onClick={() =>
                  void saveDomainNotes({
                    checklist: domainData.checklist.filter((c) => c.id !== item.id)
                  })
                }
                className="text-slate-500 hover:text-rose-400 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>

        <textarea
          rows={3}
          data-testid={TID.sidepanel.securityQa.notesTextarea}
          value={domainData.notes}
          onChange={(e) => void saveDomainNotes({ notes: e.target.value })}
          placeholder="Exploratory session notes..."
          className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-700"
        />
      </section>
    </div>
  );
};
