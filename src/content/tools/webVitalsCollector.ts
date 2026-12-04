import type { WebVitalsMetrics } from '../../shared/types/module';

let latestLcpMs: number | null = null;
let totalCls = 0;
let maxInpMs: number | null = null;
let observerStarted = false;

export function startWebVitalsObserver(): void {
  if (observerStarted || typeof PerformanceObserver === 'undefined') return;
  observerStarted = true;

  try {
    const lcpObs = new PerformanceObserver((list) => {
      const entries = list.getEntries();
      const last = entries[entries.length - 1];
      if (last) latestLcpMs = Math.round(last.startTime);
    });
    lcpObs.observe({ type: 'largest-contentful-paint', buffered: true });
  } catch {
    // Unsupported entry type
  }

  try {
    const clsObs = new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as Array<
        PerformanceEntry & { hadRecentInput?: boolean; value?: number }
      >) {
        if (!entry.hadRecentInput && typeof entry.value === 'number') {
          totalCls = Number((totalCls + entry.value).toFixed(4));
        }
      }
    });
    clsObs.observe({ type: 'layout-shift', buffered: true });
  } catch {
    // Unsupported entry type
  }

  try {
    const inpObs = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const dur = Math.round(entry.duration);
        if (maxInpMs === null || dur > maxInpMs) {
          maxInpMs = dur;
        }
      }
    });
    inpObs.observe({ type: 'event', buffered: true });
  } catch {
    // Unsupported entry type
  }
}

export function collectWebVitals(): WebVitalsMetrics {
  const nav = performance.getEntriesByType('navigation')[0] as
    | PerformanceNavigationTiming
    | undefined;
  const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];

  let totalBytes = 0;
  for (const r of resources) {
    totalBytes += r.transferSize || r.encodedBodySize || 0;
  }

  return {
    lcpMs: latestLcpMs,
    cls: totalCls,
    inpMs: maxInpMs,
    ttfbMs: nav ? Math.round(nav.responseStart - nav.requestStart) : null,
    domNodes: document.querySelectorAll('*').length,
    resourceCount: resources.length,
    totalTransferKb: Math.round(totalBytes / 1024)
  };
}
