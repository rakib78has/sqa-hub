import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bot, Copy, Download, RotateCcw, Send, Undo2 } from 'lucide-react';
import type { BugReportContext, TrackerProvider, TrackerPushResult } from '../../shared/types/module';
import { SCREENSHOT_SESSION_KEY } from '../../shared/storage/hubStorage';
import { sendBgMessage } from '../../shared/messaging/bridge';
import { formatBugReportJira, formatBugReportMarkdown } from '../../shared/utils/curlAndJwt';
import { TID, type AnnotatorTool } from '../../shared/testids';

interface DrawAction {
  tool: AnnotatorTool;
  color: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  points?: Array<{ x: number; y: number }>;
  text?: string;
}

const DEFAULT_BUG_CONTEXT: BugReportContext = {
  url: 'Standalone Annotator Preview',
  title: 'SQA Hub Annotator',
  timestampIso: new Date().toISOString(),
  userAgent: navigator.userAgent,
  viewport: { width: 1280, height: 720 },
  consoleErrors: [],
  failedRequests: [],
  slowRequests: [],
  activeMocks: []
};

export const AnnotatorApp: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImageRef = useRef<HTMLImageElement | null>(null);

  const [tool, setTool] = useState<AnnotatorTool>('rect');
  const [color, setColor] = useState('#ef4444');
  const [actions, setActions] = useState<DrawAction[]>([]);
  const [draft, setDraft] = useState<DrawAction | null>(null);
  const [bugContext, setBugContext] = useState<BugReportContext>(DEFAULT_BUG_CONTEXT);
  const [bugTitle, setBugTitle] = useState('Bug observed on QA session');
  const [customDesc, setCustomDesc] = useState<string | null>(null);
  const [trackerProvider, setTrackerProvider] = useState<TrackerProvider>('trello');
  const [pushing, setPushing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const redraw = useCallback(
    (list: DrawAction[], activeDraft: DrawAction | null) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (bgImageRef.current) {
        ctx.drawImage(bgImageRef.current, 0, 0, canvas.width, canvas.height);
      } else {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '16px sans-serif';
        ctx.fillText('SQA Hub Screenshot Annotator Canvas', 32, 48);
      }

      const all = activeDraft ? [...list, activeDraft] : list;
      for (const act of all) {
        ctx.save();
        ctx.strokeStyle = act.color;
        ctx.fillStyle = act.color;
        ctx.lineWidth = 3;

        if (act.tool === 'rect') {
          ctx.strokeRect(
            Math.min(act.x1, act.x2),
            Math.min(act.y1, act.y2),
            Math.abs(act.x2 - act.x1),
            Math.abs(act.y2 - act.y1)
          );
        } else if (act.tool === 'blur') {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
          ctx.fillRect(
            Math.min(act.x1, act.x2),
            Math.min(act.y1, act.y2),
            Math.abs(act.x2 - act.x1),
            Math.abs(act.y2 - act.y1)
          );
        } else if (act.tool === 'arrow') {
          const angle = Math.atan2(act.y2 - act.y1, act.x2 - act.x1);
          const headLen = 14;
          ctx.beginPath();
          ctx.moveTo(act.x1, act.y1);
          ctx.lineTo(act.x2, act.y2);
          ctx.lineTo(
            act.x2 - headLen * Math.cos(angle - Math.PI / 6),
            act.y2 - headLen * Math.sin(angle - Math.PI / 6)
          );
          ctx.moveTo(act.x2, act.y2);
          ctx.lineTo(
            act.x2 - headLen * Math.cos(angle + Math.PI / 6),
            act.y2 - headLen * Math.sin(angle + Math.PI / 6)
          );
          ctx.stroke();
        } else if (act.tool === 'pen' && act.points && act.points.length > 1) {
          ctx.beginPath();
          ctx.moveTo(act.points[0].x, act.points[0].y);
          for (let i = 1; i < act.points.length; i++) {
            ctx.lineTo(act.points[i].x, act.points[i].y);
          }
          ctx.stroke();
        } else if (act.tool === 'text' && act.text) {
          ctx.font = 'bold 16px sans-serif';
          ctx.fillText(act.text, act.x1, act.y1);
        }
        ctx.restore();
      }
    },
    []
  );

  useEffect(() => {
    redraw(actions, draft);
  }, [actions, draft, redraw]);

  useEffect(() => {
    if (typeof chrome !== 'undefined' && chrome.storage?.session) {
      void chrome.storage.session.get(SCREENSHOT_SESSION_KEY).then((res) => {
        const payload = res[SCREENSHOT_SESSION_KEY] as
          | { dataUrl?: string; bugContext?: BugReportContext }
          | undefined;
        // Clean session payload immediately after reading to prevent 10MB quota buildup
        void chrome.storage.session.remove(SCREENSHOT_SESSION_KEY);
        if (payload?.bugContext) {
          setBugContext(payload.bugContext);
        }
        if (payload?.dataUrl) {
          const img = new Image();
          img.onload = () => {
            bgImageRef.current = img;
            if (canvasRef.current) {
              canvasRef.current.width = Math.min(1440, img.naturalWidth || 960);
              canvasRef.current.height = Math.min(900, img.naturalHeight || 540);
            }
            redraw([], null);
          };
          img.src = payload.dataUrl;
        }
      });
    }
  }, [redraw]);

  const toCanvasCoords = (ev: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - rect.left) * (canvas.width / rect.width),
      y: (ev.clientY - rect.top) * (canvas.height / rect.height)
    };
  };

  const handleMouseDown = (ev: React.MouseEvent<HTMLCanvasElement>) => {
    const pt = toCanvasCoords(ev);
    if (tool === 'text') {
      const text = window.prompt('Enter annotation label:');
      if (text?.trim()) {
        setActions((prev) => [
          ...prev,
          { tool: 'text', color, x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y, text: text.trim() }
        ]);
      }
      return;
    }

    setDraft({
      tool,
      color,
      x1: pt.x,
      y1: pt.y,
      x2: pt.x,
      y2: pt.y,
      points: tool === 'pen' ? [pt] : undefined
    });
  };

  const handleMouseMove = (ev: React.MouseEvent<HTMLCanvasElement>) => {
    if (!draft) return;
    const pt = toCanvasCoords(ev);
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            x2: pt.x,
            y2: pt.y,
            points: prev.tool === 'pen' ? [...(prev.points ?? []), pt] : undefined
          }
        : null
    );
  };

  const handleMouseUp = () => {
    if (!draft) return;
    setActions((prev) => [...prev, draft]);
    setDraft(null);
  };

  const handleDownloadPng = () => {
    if (!canvasRef.current) return;
    const link = document.createElement('a');
    link.download = `sqa-hub-bug-${Date.now()}.png`;
    link.href = canvasRef.current.toDataURL('image/png');
    link.click();
    showToast('Downloaded annotated PNG');
  };

  const handleCopyPng = async () => {
    if (!canvasRef.current) return;
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvasRef.current!.toBlob(resolve, 'image/png')
      );
      if (blob && navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        showToast('Copied annotated PNG to clipboard');
      } else {
        handleDownloadPng();
      }
    } catch {
      handleDownloadPng();
    }
  };

  const bugMarkdown = customDesc ?? formatBugReportMarkdown(bugContext);

  const handleAiPolish = async () => {
    try {
      const res = await sendBgMessage<{ text: string }>({
        type: 'AI_POLISH_BUG',
        context: bugContext
      });
      if (res?.text) {
        setCustomDesc(res.text);
        showToast('Polished Bug Report with AI/Heuristic Assistant');
      }
    } catch {
      showToast('Could not polish bug report.');
    }
  };

  const handlePushToTracker = async () => {
    setPushing(true);
    try {
      const screenshotDataUrl = canvasRef.current?.toDataURL('image/png');
      const res = await sendBgMessage<TrackerPushResult>({
        type: 'PUSH_BUG_TO_TRACKER',
        provider: trackerProvider,
        title: bugTitle.trim() || `Bug on ${bugContext.url}`,
        description: bugMarkdown,
        screenshotDataUrl
      });
      if (res?.ok) {
        showToast(
          `Pushed to ${trackerProvider.toUpperCase()}${res.id ? ` (${res.id})` : ''}!`
        );
      } else {
        showToast(res?.error || `Failed pushing to ${trackerProvider}`);
      }
    } finally {
      setPushing(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <header className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-blue-600 text-white text-xs font-bold flex items-center justify-center">
            SQ
          </div>
          <span className="text-sm font-bold">SQA Hub — Screenshot Annotator</span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(['rect', 'arrow', 'pen', 'blur', 'text'] as AnnotatorTool[]).map((t) => (
            <button
              key={t}
              type="button"
              data-testid={TID.annotator.tool(t)}
              onClick={() => setTool(t)}
              className={`px-3 py-1.5 rounded-lg capitalize border cursor-pointer ${
                tool === t
                  ? 'bg-blue-600 border-blue-500 text-white font-medium'
                  : 'bg-slate-800 border-slate-700 text-slate-300'
              }`}
            >
              {t === 'blur' ? 'Blur PII' : t}
            </button>
          ))}
          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            aria-label="Annotation color"
            className="w-8 h-8 rounded border border-slate-700 bg-transparent cursor-pointer"
          />
          <button
            type="button"
            data-testid={TID.annotator.undoBtn}
            onClick={() => setActions((prev) => prev.slice(0, -1))}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 flex items-center gap-1 cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
            Undo
          </button>
          <button
            type="button"
            onClick={() => setActions([])}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Clear
          </button>
          <button
            type="button"
            data-testid="annotator-copy-png-btn"
            onClick={() => void handleCopyPng()}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium flex items-center gap-1 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy PNG
          </button>
          <button
            type="button"
            data-testid="annotator-download-btn"
            onClick={handleDownloadPng}
            className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download
          </button>
        </div>
      </header>

      {toast && (
        <div
          data-testid={TID.annotator.toast}
          className="mx-4 mt-3 px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs"
        >
          {toast}
        </div>
      )}

      <main className="p-4 flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 bg-slate-900 border border-slate-800 rounded-xl p-3 flex items-center justify-center overflow-auto">
          <canvas
            ref={canvasRef}
            width={960}
            height={540}
            data-testid={TID.annotator.canvas}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            className="max-w-full rounded-lg border border-slate-700 cursor-crosshair"
          />
        </div>

        <aside className="lg:col-span-4 bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-3 text-xs">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Auto Bug Context</h2>
              <button
                type="button"
                data-testid={TID.annotator.aiPolishBtn}
                onClick={() => void handleAiPolish()}
                className="px-2.5 py-1 rounded bg-purple-600/20 border border-purple-500/40 text-purple-300 flex items-center gap-1 cursor-pointer"
              >
                <Bot className="w-3.5 h-3.5" />
                AI Polish
              </button>
            </div>
            <pre
              data-testid={TID.annotator.bugMarkdown}
              className="p-3 rounded-lg bg-slate-950 border border-slate-800 font-mono whitespace-pre-wrap break-all max-h-[280px] overflow-y-auto"
            >
              {bugMarkdown}
            </pre>

            {/* 1-Click Tracker Push (Trello / Jira / GitHub / Slack) */}
            <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 space-y-2">
              <div className="font-semibold text-slate-200">1-Click Tracker Push</div>
              <input
                type="text"
                data-testid={TID.annotator.bugTitleInput}
                value={bugTitle}
                onChange={(e) => setBugTitle(e.target.value)}
                placeholder="Ticket / Card Title"
                className="w-full px-2 py-1.5 rounded bg-slate-900 border border-slate-700"
              />
              <div className="flex gap-1.5">
                <select
                  data-testid={TID.annotator.trackerSelect}
                  value={trackerProvider}
                  onChange={(e) => setTrackerProvider(e.target.value as TrackerProvider)}
                  className="px-2 py-1.5 rounded bg-slate-900 border border-slate-700 capitalize"
                >
                  <option value="trello">Trello</option>
                  <option value="jira">Jira</option>
                  <option value="github">GitHub</option>
                  <option value="slack">Slack</option>
                </select>
                <button
                  type="button"
                  data-testid={TID.annotator.pushTrackerBtn}
                  disabled={pushing}
                  onClick={() => void handlePushToTracker()}
                  className="flex-1 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  {pushing ? 'Pushing...' : 'Push Bug'}
                </button>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="annotator-copy-md-btn"
              onClick={() => {
                void navigator.clipboard?.writeText(bugMarkdown);
                showToast('Copied Bug Report Markdown');
              }}
              className="py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium cursor-pointer"
            >
              Copy Markdown
            </button>
            <button
              type="button"
              data-testid="annotator-copy-jira-btn"
              onClick={() => {
                void navigator.clipboard?.writeText(formatBugReportJira(bugContext));
                showToast('Copied Bug Report Jira Markup');
              }}
              className="py-2 rounded-lg bg-slate-800 border border-slate-700 font-medium cursor-pointer"
            >
              Copy Jira
            </button>
          </div>
        </aside>
      </main>
    </div>
  );
};
