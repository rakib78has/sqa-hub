import React, { useEffect, useRef, useState } from 'react';
import { Download, Square, Video } from 'lucide-react';
import type { BugReportContext } from '../../shared/types/module';
import { sendBgMessage } from '../../shared/messaging/bridge';
import { formatBugReportMarkdown } from '../../shared/utils/curlAndJwt';
import { TID } from '../../shared/testids';

export const RecorderApp: React.FC = () => {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [bugContextMd, setBugContextMd] = useState<string>('');

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    if (typeof chrome !== 'undefined' && typeof chrome.runtime?.sendMessage === 'function') {
      void sendBgMessage<BugReportContext>({ type: 'GET_BUG_CONTEXT' })
        .then((ctx) => ctx && setBugContextMd(formatBugReportMarkdown(ctx)))
        .catch(() => {});
    }
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => {
    if (!recording) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [recording]);

  const startRecording = async () => {
    setError(null);
    setVideoUrl(null);
    chunksRef.current = [];

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false
      });
      streamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const mr = new MediaRecorder(stream, { mimeType });
      recorderRef.current = mr;

      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'video/webm' });
        setVideoUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
      };

      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (mr.state !== 'inactive') mr.stop();
      });

      mr.start(500);
      setSeconds(0);
      setRecording(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Screen/tab capture permission was cancelled or unavailable.'
      );
    }
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const downloadVideo = () => {
    if (!videoUrl) return;
    const a = document.createElement('a');
    a.href = videoUrl;
    a.download = `sqa-hub-repro-${Date.now()}.webm`;
    a.click();
  };

  const formattedTime = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(
    seconds % 60
  ).padStart(2, '0')}`;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <header className="px-4 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-blue-600 text-white text-xs font-bold flex items-center justify-center">
            SQ
          </div>
          <span className="text-sm font-bold">SQA Hub — Tab Video Recorder</span>
          {recording && (
            <span
              data-testid="recorder-timer"
              className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 font-mono text-xs"
            >
              REC {formattedTime}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs">
          {!recording ? (
            <button
              type="button"
              data-testid={TID.recorder.startBtn}
              onClick={() => void startRecording()}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Video className="w-3.5 h-3.5" />
              Start Tab Capture
            </button>
          ) : (
            <button
              type="button"
              data-testid="recorder-stop-btn"
              onClick={stopRecording}
              className="px-3 py-1.5 rounded-lg bg-slate-800 border border-rose-500 text-rose-300 font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5" />
              Stop Recording
            </button>
          )}
          {videoUrl && (
            <button
              type="button"
              data-testid="recorder-download-btn"
              onClick={downloadVideo}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download .webm
            </button>
          )}
        </div>
      </header>

      <main className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 text-xs">
        <div className="lg:col-span-8 bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col items-center justify-center">
          {error && (
            <div
              data-testid="recorder-error-banner"
              className="mb-3 w-full p-2.5 rounded bg-rose-950/40 border border-rose-500/40 text-rose-300"
            >
              {error}
            </div>
          )}
          {videoUrl ? (
            <video
              src={videoUrl}
              controls
              data-testid="recorder-video-preview"
              className="w-full max-h-[480px] rounded-lg border border-slate-700 bg-black"
            />
          ) : (
            <div className="py-16 text-center text-slate-400 space-y-2">
              <Video className="w-10 h-10 mx-auto text-slate-600" />
              <div className="text-sm font-medium text-slate-300">
                Click &ldquo;Start Tab Capture&rdquo; and select the QA tab to record (.webm)
              </div>
              <p className="text-slate-500">
                Captures reproduction steps locally with zero external uploads.
              </p>
            </div>
          )}
        </div>

        <aside className="lg:col-span-4 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2.5">
          <div className="font-semibold text-sm">Session Bug Context</div>
          <pre
            data-testid="recorder-bug-context"
            className="p-3 rounded-lg bg-slate-950 border border-slate-800 font-mono whitespace-pre-wrap break-all max-h-[420px] overflow-y-auto"
          >
            {bugContextMd || 'No recent errors captured yet.'}
          </pre>
        </aside>
      </main>
    </div>
  );
};
