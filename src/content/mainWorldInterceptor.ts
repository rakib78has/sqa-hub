import type {
  ApiMockRule,
  CapturedAnalyticsEvent,
  CapturedConsoleLog,
  CapturedNetworkLog,
  CapturedRealtimeEvent,
  ChaosConfig,
  SpoofConfig
} from '../shared/types/module';
import { findMatchingMock } from '../shared/utils/mockMatcher';
import { installPageHooks } from './pageHooks';

// First, before the page's own scripts run: the Test-ID Highlighter needs every listener it adds.
installPageHooks();

const MOCK_CACHE_KEY = '__sqaHubMocks';
const PHASE3_CACHE_KEY = '__sqaHubPhase3';
const CHANNEL_SOURCE = 'sqa-hub-main';

interface MockSyncPayload {
  enabled: boolean;
  rules: ApiMockRule[];
}

interface Phase3SyncPayload {
  chaosEnabled: boolean;
  chaosConfig: ChaosConfig;
  spoofEnabled: boolean;
  spoofConfig: SpoofConfig;
}

const DEFAULT_PHASE3_PAYLOAD: Phase3SyncPayload = {
  chaosEnabled: false,
  chaosConfig: {
    failureRatePct: 50,
    errorStatus: 503,
    minDelayMs: 200,
    maxDelayMs: 1200,
    offlineMode: false,
    urlFilter: '/api/'
  },
  spoofEnabled: false,
  spoofConfig: {
    fixedDateIso: '',
    timezone: '',
    geoEnabled: false,
    latitude: 23.8103,
    longitude: 90.4125
  }
};

function readJsonSession<T>(key: string, fallback: T): T {
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

let mockConfig: MockSyncPayload = readJsonSession<MockSyncPayload>(MOCK_CACHE_KEY, {
  enabled: false,
  rules: []
});

let phase3Config: Phase3SyncPayload = readJsonSession<Phase3SyncPayload>(
  PHASE3_CACHE_KEY,
  DEFAULT_PHASE3_PAYLOAD
);

window.addEventListener('sqa-hub:sync-mocks', (ev) => {
  const detail = (ev as CustomEvent<MockSyncPayload>).detail;
  if (detail) {
    mockConfig = detail;
    try {
      window.sessionStorage.setItem(MOCK_CACHE_KEY, JSON.stringify(detail));
    } catch {
      // Ignore storage restrictions
    }
  }
});

window.addEventListener('sqa-hub:sync-phase3', (ev) => {
  const detail = (ev as CustomEvent<Phase3SyncPayload>).detail;
  if (detail) {
    phase3Config = detail;
    try {
      window.sessionStorage.setItem(PHASE3_CACHE_KEY, JSON.stringify(detail));
    } catch {
      // Ignore storage restrictions
    }
  }
});

function emitNetworkLog(log: CapturedNetworkLog): void {
  window.postMessage({ source: CHANNEL_SOURCE, kind: 'network', log }, '*');
}

function emitConsoleLog(log: CapturedConsoleLog): void {
  window.postMessage({ source: CHANNEL_SOURCE, kind: 'console', log }, '*');
}

function emitRealtimeEvent(event: CapturedRealtimeEvent): void {
  window.postMessage({ source: CHANNEL_SOURCE, kind: 'realtime', event }, '*');
}

function emitAnalyticsEvent(event: CapturedAnalyticsEvent): void {
  window.postMessage({ source: CHANNEL_SOURCE, kind: 'analytics', event }, '*');
}

function makeId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function resolveRequestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return new URL(input, window.location.href).href;
  if (input instanceof URL) return input.href;
  return input.url;
}

// --- Phase 3C: Date, Timezone & Geolocation Spoofing ---
const NativeDate = Date;
const nativeDateNow = NativeDate.now.bind(NativeDate);

function getSpoofedTimestamp(): number | null {
  if (!phase3Config.spoofEnabled || !phase3Config.spoofConfig.fixedDateIso) return null;
  const ts = NativeDate.parse(phase3Config.spoofConfig.fixedDateIso);
  return Number.isNaN(ts) ? null : ts;
}

const PatchedDate = new Proxy(NativeDate, {
  construct(target, args, newTarget) {
    if (args.length === 0) {
      const spoofTs = getSpoofedTimestamp();
      if (spoofTs !== null) {
        return Reflect.construct(target, [spoofTs], newTarget);
      }
    }
    return Reflect.construct(target, args, newTarget);
  },
  apply(target, thisArg, args) {
    if (args.length === 0) {
      const spoofTs = getSpoofedTimestamp();
      if (spoofTs !== null) {
        return new target(spoofTs).toString();
      }
    }
    return Reflect.apply(target, thisArg, args);
  },
  get(target, prop, receiver) {
    if (prop === 'now') {
      return () => {
        const spoofTs = getSpoofedTimestamp();
        return spoofTs !== null ? spoofTs : nativeDateNow();
      };
    }
    return Reflect.get(target, prop, receiver);
  }
});

globalThis.Date = PatchedDate as DateConstructor;

const origResolvedOptions = Intl.DateTimeFormat.prototype.resolvedOptions;
Intl.DateTimeFormat.prototype.resolvedOptions = function () {
  const opts = origResolvedOptions.call(this);
  if (phase3Config.spoofEnabled && phase3Config.spoofConfig.timezone.trim()) {
    return { ...opts, timeZone: phase3Config.spoofConfig.timezone.trim() };
  }
  return opts;
};

if (navigator.geolocation) {
  const origGetCurrentPosition = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
  const origWatchPosition = navigator.geolocation.watchPosition.bind(navigator.geolocation);

  const buildSpoofPosition = (): GeolocationPosition =>
    ({
      coords: {
        latitude: phase3Config.spoofConfig.latitude,
        longitude: phase3Config.spoofConfig.longitude,
        accuracy: 15,
        altitude: null,
        altitudeAccuracy: null,
        heading: null,
        speed: null,
        toJSON() {
          return this;
        }
      },
      timestamp: Date.now(),
      toJSON() {
        return this;
      }
    }) as GeolocationPosition;

  navigator.geolocation.getCurrentPosition = function (success, error, options) {
    if (phase3Config.spoofEnabled && phase3Config.spoofConfig.geoEnabled) {
      queueMicrotask(() => success(buildSpoofPosition()));
      return;
    }
    return origGetCurrentPosition(success, error, options);
  };

  navigator.geolocation.watchPosition = function (success, error, options) {
    if (phase3Config.spoofEnabled && phase3Config.spoofConfig.geoEnabled) {
      queueMicrotask(() => success(buildSpoofPosition()));
      return 99901;
    }
    return origWatchPosition(success, error, options);
  };
}

// --- Phase 3C: Chaos Evaluation ---
function shouldTriggerChaos(url: string): {
  active: boolean;
  delayMs: number;
  offline: boolean;
  failStatus: number | null;
} {
  if (!phase3Config.chaosEnabled) {
    return { active: false, delayMs: 0, offline: false, failStatus: null };
  }
  const c = phase3Config.chaosConfig;
  if (c.urlFilter && !url.includes(c.urlFilter)) {
    return { active: false, delayMs: 0, offline: false, failStatus: null };
  }
  const minD = Math.max(0, c.minDelayMs);
  const maxD = Math.max(minD, c.maxDelayMs);
  const delayMs = Math.round(minD + Math.random() * (maxD - minD));
  if (c.offlineMode) {
    return { active: true, delayMs, offline: true, failStatus: 0 };
  }
  const fail = Math.random() * 100 < c.failureRatePct;
  return {
    active: true,
    delayMs,
    offline: false,
    failStatus: fail ? c.errorStatus || 503 : null
  };
}

// --- Fetch Interception ---
const nativeFetch = window.fetch.bind(window);
window.fetch = async function sqaPatchedFetch(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  const url = resolveRequestUrl(input);
  const method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
  const started = performance.now();

  const mockRule = mockConfig.enabled ? findMatchingMock(mockConfig.rules, url, method) : undefined;
  if (mockRule) {
    if (mockRule.delayMs > 0) {
      await sleep(mockRule.delayMs);
    }
    const headers = new Headers({
      'Content-Type': 'application/json',
      ...mockRule.responseHeaders
    });
    const response = new Response(mockRule.responseBody, {
      status: mockRule.statusCode,
      headers
    });
    emitNetworkLog({
      id: makeId(),
      url,
      method,
      status: mockRule.statusCode,
      durationMs: Math.round(performance.now() - started),
      mocked: true,
      timestamp: nativeDateNow(),
      requestBodySnippet: typeof init?.body === 'string' ? init.body.slice(0, 500) : undefined,
      responseSnippet: mockRule.responseBody.slice(0, 500)
    });
    return response;
  }

  const chaos = shouldTriggerChaos(url);
  if (chaos.active) {
    if (chaos.delayMs > 0) await sleep(chaos.delayMs);
    if (chaos.offline) {
      const offlineErr = new TypeError('Failed to fetch (SQA Hub Chaos Offline)');
      emitNetworkLog({
        id: makeId(),
        url,
        method,
        status: 0,
        durationMs: Math.round(performance.now() - started),
        mocked: true,
        timestamp: nativeDateNow(),
        errorText: offlineErr.message
      });
      throw offlineErr;
    }
    if (chaos.failStatus !== null) {
      const chaosBody = JSON.stringify({ error: 'SQA Hub Chaos Injection', status: chaos.failStatus });
      emitNetworkLog({
        id: makeId(),
        url,
        method,
        status: chaos.failStatus,
        durationMs: Math.round(performance.now() - started),
        mocked: true,
        timestamp: nativeDateNow(),
        responseSnippet: chaosBody
      });
      return new Response(chaosBody, {
        status: chaos.failStatus,
        headers: { 'Content-Type': 'application/json' }
      });
    }
  }

  try {
    const response = await nativeFetch(input, init);
    let snippet = '';
    try {
      const cloned = response.clone();
      snippet = (await cloned.text()).slice(0, 2000);
    } catch {
      // Opaque or unreadable response body
    }
    emitNetworkLog({
      id: makeId(),
      url,
      method,
      status: response.status,
      durationMs: Math.round(performance.now() - started),
      mocked: false,
      timestamp: nativeDateNow(),
      requestBodySnippet: typeof init?.body === 'string' ? init.body.slice(0, 2000) : undefined,
      responseSnippet: snippet
    });
    return response;
  } catch (err) {
    emitNetworkLog({
      id: makeId(),
      url,
      method,
      status: 0,
      durationMs: Math.round(performance.now() - started),
      mocked: false,
      timestamp: nativeDateNow(),
      errorText: err instanceof Error ? err.message : 'Network error'
    });
    throw err;
  }
};

// --- XMLHttpRequest interception ---
interface TrackedXhr extends XMLHttpRequest {
  __sqaMeta?: {
    method: string;
    url: string;
    headers: Record<string, string>;
    started: number;
  };
}

const origOpen = XMLHttpRequest.prototype.open;
const origSetHeader = XMLHttpRequest.prototype.setRequestHeader;
const origSend = XMLHttpRequest.prototype.send;

XMLHttpRequest.prototype.open = function (
  method: string,
  url: string | URL,
  async: boolean = true,
  username?: string | null,
  password?: string | null
) {
  const self = this as TrackedXhr;
  self.__sqaMeta = {
    method: method.toUpperCase(),
    url: new URL(String(url), window.location.href).href,
    headers: {},
    started: 0
  };
  return (origOpen as (
    method: string,
    url: string | URL,
    async: boolean,
    username?: string | null,
    password?: string | null
  ) => void).call(this, method, url, async, username ?? null, password ?? null);
};

XMLHttpRequest.prototype.setRequestHeader = function (name: string, value: string) {
  const self = this as TrackedXhr;
  if (self.__sqaMeta) {
    self.__sqaMeta.headers[name] = value;
  }
  return origSetHeader.call(this, name, value);
};

XMLHttpRequest.prototype.send = function (body?: Document | XMLHttpRequestBodyInit | null) {
  const self = this as TrackedXhr;
  const meta = self.__sqaMeta;
  if (!meta) return origSend.call(this, body);

  meta.started = performance.now();
  const mockRule = mockConfig.enabled
    ? findMatchingMock(mockConfig.rules, meta.url, meta.method)
    : undefined;

  const deliverSyntheticXhr = (statusCode: number, respBody: string) => {
    Object.defineProperty(self, 'readyState', { configurable: true, value: 4 });
    Object.defineProperty(self, 'status', { configurable: true, value: statusCode });
    Object.defineProperty(self, 'statusText', { configurable: true, value: String(statusCode) });
    Object.defineProperty(self, 'responseText', { configurable: true, value: respBody });
    Object.defineProperty(self, 'response', { configurable: true, value: respBody });

    emitNetworkLog({
      id: makeId(),
      url: meta.url,
      method: meta.method,
      status: statusCode,
      durationMs: Math.round(performance.now() - meta.started),
      mocked: true,
      timestamp: nativeDateNow(),
      requestHeaders: meta.headers,
      requestBodySnippet: typeof body === 'string' ? body.slice(0, 2000) : undefined,
      responseSnippet: respBody.slice(0, 2000)
    });

    self.dispatchEvent(new Event('readystatechange'));
    self.dispatchEvent(new ProgressEvent('load'));
    self.dispatchEvent(new ProgressEvent('loadend'));
  };

  if (mockRule) {
    if (mockRule.delayMs > 0) {
      setTimeout(() => deliverSyntheticXhr(mockRule.statusCode, mockRule.responseBody), mockRule.delayMs);
    } else {
      queueMicrotask(() => deliverSyntheticXhr(mockRule.statusCode, mockRule.responseBody));
    }
    return;
  }

  const chaos = shouldTriggerChaos(meta.url);
  if (chaos.active && (chaos.offline || chaos.failStatus !== null)) {
    setTimeout(() => {
      if (chaos.offline) {
        self.dispatchEvent(new ProgressEvent('error'));
        self.dispatchEvent(new ProgressEvent('loadend'));
      } else {
        deliverSyntheticXhr(
          chaos.failStatus!,
          JSON.stringify({ error: 'SQA Hub Chaos Injection', status: chaos.failStatus })
        );
      }
    }, chaos.delayMs);
    return;
  }

  self.addEventListener('loadend', () => {
    emitNetworkLog({
      id: makeId(),
      url: meta.url,
      method: meta.method,
      status: self.status,
      durationMs: Math.round(performance.now() - meta.started),
      mocked: false,
      timestamp: nativeDateNow(),
      requestHeaders: meta.headers,
      requestBodySnippet: typeof body === 'string' ? body.slice(0, 2000) : undefined,
      responseSnippet:
        typeof self.responseText === 'string' ? self.responseText.slice(0, 2000) : undefined
    });
  });

  return origSend.call(this, body);
};

// --- Phase 3B & 5C: WebSocket & SSE Inspector + Auto-Responder Mock ---
interface WsMockRuleLite {
  id: string;
  enabled: boolean;
  urlPattern: string;
  triggerOnSendContains: string;
  responsePayload: string;
  delayMs: number;
}

interface Phase5SyncPayload {
  wsMockEnabled: boolean;
  wsMocks: WsMockRuleLite[];
}

const PHASE5_CACHE_KEY = '__sqaHubPhase5';
let phase5Config: Phase5SyncPayload = (() => {
  try {
    const raw = window.sessionStorage.getItem(PHASE5_CACHE_KEY);
    if (raw) return JSON.parse(raw) as Phase5SyncPayload;
  } catch {
    // Ignore storage restriction
  }
  return { wsMockEnabled: false, wsMocks: [] };
})();

window.addEventListener('sqa-hub:sync-phase5', (ev) => {
  const detail = (ev as CustomEvent<Phase5SyncPayload>).detail;
  if (detail) {
    phase5Config = detail;
    try {
      window.sessionStorage.setItem(PHASE5_CACHE_KEY, JSON.stringify(detail));
    } catch {
      // Ignore storage restriction
    }
  }
});

interface VirtualSocketLike {
  url: string;
  readyState: number;
  dispatchEvent(ev: Event): boolean;
  send(data: string | ArrayBufferLike | Blob | ArrayBufferView): void;
  close(code?: number, reason?: string): void;
}

const activeSockets = new Set<VirtualSocketLike>();
const activeEventSources = new Set<EventSource>();

function dispatchToSocketOrEs(target: EventTarget, handlerProp: string, ev: Event): void {
  target.dispatchEvent(ev);
  const fn = (target as unknown as Record<string, ((e: Event) => void) | null>)[handlerProp];
  if (typeof fn === 'function') {
    try {
      fn.call(target, ev);
    } catch {
      // Ignore handler errors
    }
  }
}

function createVirtualWebSocket(wsUrl: string): VirtualSocketLike {
  const bus = new EventTarget();
  const vws: VirtualSocketLike & Record<string, unknown> = {
    url: wsUrl,
    readyState: 0,
    bufferedAmount: 0,
    extensions: '',
    protocol: '',
    binaryType: 'blob',
    CONNECTING: 0,
    OPEN: 1,
    CLOSING: 2,
    CLOSED: 3,
    onopen: null,
    onmessage: null,
    onerror: null,
    onclose: null,
    addEventListener: bus.addEventListener.bind(bus),
    removeEventListener: bus.removeEventListener.bind(bus),
    dispatchEvent: (ev: Event) => bus.dispatchEvent(ev),
    send: (data: string | ArrayBufferLike | Blob | ArrayBufferView) => {
      const payloadStr = typeof data === 'string' ? data : '[Binary payload]';
      emitRealtimeEvent({
        id: makeId(),
        protocol: 'ws',
        direction: 'sent',
        url: wsUrl,
        payload: payloadStr.slice(0, 1500),
        timestamp: NativeDate.now()
      });

      const match = phase5Config.wsMocks.find(
        (r) =>
          r.enabled &&
          (!r.urlPattern || wsUrl.includes(r.urlPattern)) &&
          (!r.triggerOnSendContains || payloadStr.includes(r.triggerOnSendContains))
      );
      if (match) {
        window.setTimeout(() => {
          if (vws.readyState !== 1) return;
          emitRealtimeEvent({
            id: makeId(),
            protocol: 'ws',
            direction: 'received',
            url: wsUrl,
            payload: match.responsePayload.slice(0, 1500),
            timestamp: NativeDate.now()
          });
          dispatchToSocketOrEs(
            vws as unknown as EventTarget,
            'onmessage',
            new MessageEvent('message', { data: match.responsePayload })
          );
        }, Math.max(0, match.delayMs || 0));
      }
    },
    close: (code = 1000, reason = '') => {
      vws.readyState = 3;
      activeSockets.delete(vws);
      emitRealtimeEvent({
        id: makeId(),
        protocol: 'ws',
        direction: 'close',
        url: wsUrl,
        payload: `Closed (${code})`,
        timestamp: NativeDate.now()
      });
      dispatchToSocketOrEs(
        vws as unknown as EventTarget,
        'onclose',
        new CloseEvent('close', { code, reason, wasClean: true })
      );
    }
  };

  activeSockets.add(vws);
  window.setTimeout(() => {
    vws.readyState = 1;
    emitRealtimeEvent({
      id: makeId(),
      protocol: 'ws',
      direction: 'open',
      url: wsUrl,
      payload: 'Virtual WebSocket connected (SQA Hub WS Mocker)',
      timestamp: NativeDate.now()
    });
    dispatchToSocketOrEs(vws as unknown as EventTarget, 'onopen', new Event('open'));
  }, 10);

  return vws;
}

const NativeWebSocket = window.WebSocket;
if (NativeWebSocket) {
  const PatchedWebSocket = function (url: string | URL, protocols?: string | string[]) {
    const wsUrl = String(url);
    if (
      phase5Config.wsMockEnabled &&
      phase5Config.wsMocks.some((r) => r.enabled && (!r.urlPattern || wsUrl.includes(r.urlPattern)))
    ) {
      return createVirtualWebSocket(wsUrl) as unknown as WebSocket;
    }

    const ws = protocols ? new NativeWebSocket(url, protocols) : new NativeWebSocket(url);
    activeSockets.add(ws);

    ws.addEventListener('open', () => {
      emitRealtimeEvent({
        id: makeId(),
        protocol: 'ws',
        direction: 'open',
        url: wsUrl,
        payload: 'WebSocket connected',
        timestamp: NativeDate.now()
      });
    });

    ws.addEventListener('message', (ev) => {
      emitRealtimeEvent({
        id: makeId(),
        protocol: 'ws',
        direction: 'received',
        url: wsUrl,
        payload: typeof ev.data === 'string' ? ev.data.slice(0, 1500) : '[Binary frame]',
        timestamp: NativeDate.now()
      });
    });

    ws.addEventListener('close', (ev) => {
      activeSockets.delete(ws);
      emitRealtimeEvent({
        id: makeId(),
        protocol: 'ws',
        direction: 'close',
        url: wsUrl,
        payload: `Closed (${ev.code})`,
        timestamp: NativeDate.now()
      });
    });

    const origWsSend = ws.send.bind(ws);
    ws.send = (data: string | ArrayBufferLike | Blob | ArrayBufferView) => {
      const payloadStr = typeof data === 'string' ? data : '[Binary payload]';
      emitRealtimeEvent({
        id: makeId(),
        protocol: 'ws',
        direction: 'sent',
        url: wsUrl,
        payload: payloadStr.slice(0, 1500),
        timestamp: NativeDate.now()
      });
      if (phase5Config.wsMockEnabled) {
        const match = phase5Config.wsMocks.find(
          (r) =>
            r.enabled &&
            (!r.urlPattern || wsUrl.includes(r.urlPattern)) &&
            (!r.triggerOnSendContains || payloadStr.includes(r.triggerOnSendContains))
        );
        if (match) {
          window.setTimeout(() => {
            emitRealtimeEvent({
              id: makeId(),
              protocol: 'ws',
              direction: 'received',
              url: wsUrl,
              payload: match.responsePayload.slice(0, 1500),
              timestamp: NativeDate.now()
            });
            dispatchToSocketOrEs(
              ws,
              'onmessage',
              new MessageEvent('message', { data: match.responsePayload })
            );
          }, Math.max(0, match.delayMs || 0));
        }
      }
      return origWsSend(data);
    };

    return ws;
  } as unknown as typeof WebSocket;

  PatchedWebSocket.prototype = NativeWebSocket.prototype;
  Object.assign(PatchedWebSocket, {
    CONNECTING: NativeWebSocket.CONNECTING,
    OPEN: NativeWebSocket.OPEN,
    CLOSING: NativeWebSocket.CLOSING,
    CLOSED: NativeWebSocket.CLOSED
  });
  window.WebSocket = PatchedWebSocket;
}

window.addEventListener('sqa-hub:send-ws', (ev) => {
  const detail = (ev as CustomEvent<{ urlFilter: string; payload: string }>).detail;
  if (!detail?.payload) return;
  for (const ws of activeSockets) {
    if (ws.readyState === 1 && (!detail.urlFilter || ws.url.includes(detail.urlFilter))) {
      ws.send(detail.payload);
    }
  }
});

window.addEventListener('sqa-hub:push-fake-ws', (ev) => {
  const detail = (ev as CustomEvent<{ urlFilter: string; payload: string; protocol: 'ws' | 'sse' }>)
    .detail;
  if (!detail?.payload) return;
  if (detail.protocol === 'sse') {
    for (const es of activeEventSources) {
      if (!detail.urlFilter || es.url.includes(detail.urlFilter)) {
        emitRealtimeEvent({
          id: makeId(),
          protocol: 'sse',
          direction: 'received',
          url: es.url,
          payload: detail.payload.slice(0, 1500),
          timestamp: NativeDate.now()
        });
        dispatchToSocketOrEs(
          es,
          'onmessage',
          new MessageEvent('message', { data: detail.payload })
        );
      }
    }
    return;
  }

  for (const ws of activeSockets) {
    if (ws.readyState === 1 && (!detail.urlFilter || ws.url.includes(detail.urlFilter))) {
      emitRealtimeEvent({
        id: makeId(),
        protocol: 'ws',
        direction: 'received',
        url: ws.url,
        payload: detail.payload.slice(0, 1500),
        timestamp: NativeDate.now()
      });
      dispatchToSocketOrEs(
        ws as unknown as EventTarget,
        'onmessage',
        new MessageEvent('message', { data: detail.payload })
      );
    }
  }
});

const NativeEventSource = window.EventSource;
if (NativeEventSource) {
  const PatchedEventSource = function (url: string | URL, init?: EventSourceInit) {
    const es = new NativeEventSource(url, init);
    const esUrl = String(url);
    activeEventSources.add(es);
    es.addEventListener('open', () => {
      emitRealtimeEvent({
        id: makeId(),
        protocol: 'sse',
        direction: 'open',
        url: esUrl,
        payload: 'SSE stream opened',
        timestamp: NativeDate.now()
      });
    });
    es.addEventListener('message', (ev) => {
      emitRealtimeEvent({
        id: makeId(),
        protocol: 'sse',
        direction: 'received',
        url: esUrl,
        payload: String(ev.data).slice(0, 1500),
        timestamp: NativeDate.now()
      });
    });
    return es;
  } as unknown as typeof EventSource;
  PatchedEventSource.prototype = NativeEventSource.prototype;
  window.EventSource = PatchedEventSource;
}

// --- Phase 3D: GA4 / DataLayer / Meta Pixel Debugger ---
function patchDataLayerArray(arr: unknown[]) {
  const marker = '__sqaPatched';
  if ((arr as unknown as Record<string, boolean>)[marker]) return;
  (arr as unknown as Record<string, boolean>)[marker] = true;
  const origPush = arr.push.bind(arr);
  arr.push = (...items: unknown[]) => {
    for (const item of items) {
      let evName = 'dataLayer.push';
      if (item && typeof item === 'object' && 'event' in (item as Record<string, unknown>)) {
        evName = String((item as Record<string, unknown>).event);
      }
      let payload = '';
      try {
        payload = JSON.stringify(item).slice(0, 1500);
      } catch {
        payload = String(item);
      }
      emitAnalyticsEvent({
        id: makeId(),
        provider: 'dataLayer',
        eventName: evName,
        payload,
        timestamp: NativeDate.now()
      });
    }
    return origPush(...items);
  };
}

const winAny = window as unknown as Record<string, unknown>;
let internalDataLayer: unknown[] | undefined = Array.isArray(winAny.dataLayer)
  ? (winAny.dataLayer as unknown[])
  : undefined;
if (internalDataLayer) {
  patchDataLayerArray(internalDataLayer);
}
try {
  Object.defineProperty(winAny, 'dataLayer', {
    configurable: true,
    get() {
      return internalDataLayer;
    },
    set(val: unknown) {
      if (Array.isArray(val)) {
        patchDataLayerArray(val);
        internalDataLayer = val;
      } else {
        internalDataLayer = val as unknown[] | undefined;
      }
    }
  });
} catch {
  // Ignore non-configurable window property
}

function wrapAnalyticsFn(
  propName: 'gtag' | 'fbq',
  provider: CapturedAnalyticsEvent['provider']
) {
  let current = typeof winAny[propName] === 'function' ? (winAny[propName] as (...a: unknown[]) => unknown) : undefined;
  const createWrapper = (target: (...a: unknown[]) => unknown) =>
    function (...args: unknown[]) {
      const eventName = args.length >= 2 ? String(args[1]) : String(args[0] ?? propName);
      let payload = '';
      try {
        payload = JSON.stringify(args).slice(0, 1500);
      } catch {
        payload = String(args);
      }
      emitAnalyticsEvent({
        id: makeId(),
        provider,
        eventName,
        payload,
        timestamp: NativeDate.now()
      });
      return target(...args);
    };

  if (current) {
    winAny[propName] = createWrapper(current);
    return;
  }
  try {
    Object.defineProperty(winAny, propName, {
      configurable: true,
      get() {
        return current;
      },
      set(fn: unknown) {
        current = typeof fn === 'function' ? createWrapper(fn as (...a: unknown[]) => unknown) : undefined;
      }
    });
  } catch {
    // Ignore non-configurable property
  }
}

wrapAnalyticsFn('gtag', 'ga4');
wrapAnalyticsFn('fbq', 'meta-pixel');

// --- Console & Error hooks ---
const origConsoleError = console.error.bind(console);
const origConsoleWarn = console.warn.bind(console);

function formatArgs(args: unknown[]): string {
  return args
    .map((a) => {
      if (a instanceof Error) return a.message;
      if (typeof a === 'object' && a !== null) {
        try {
          return JSON.stringify(a);
        } catch {
          return String(a);
        }
      }
      return String(a);
    })
    .join(' ')
    .slice(0, 600);
}

console.error = (...args: unknown[]) => {
  emitConsoleLog({
    id: makeId(),
    level: 'error',
    message: formatArgs(args),
    timestamp: NativeDate.now()
  });
  origConsoleError(...args);
};

console.warn = (...args: unknown[]) => {
  emitConsoleLog({
    id: makeId(),
    level: 'warn',
    message: formatArgs(args),
    timestamp: NativeDate.now()
  });
  origConsoleWarn(...args);
};

window.addEventListener('error', (ev) => {
  emitConsoleLog({
    id: makeId(),
    level: 'error',
    message: ev.message || 'Uncaught window error',
    source: ev.filename ? `${ev.filename}:${ev.lineno}` : undefined,
    timestamp: NativeDate.now()
  });
});

window.addEventListener('unhandledrejection', (ev) => {
  const msg = ev.reason instanceof Error ? ev.reason.message : String(ev.reason);
  emitConsoleLog({
    id: makeId(),
    level: 'unhandledrejection',
    message: msg.slice(0, 600),
    timestamp: NativeDate.now()
  });
});

// Phase 4: Media Mock (synthetic webcam canvas stream + silent mic)
const PHASE4_CACHE_KEY = '__sqaHubPhase4';

interface Phase4SyncPayload {
  mediaMockEnabled: boolean;
}

let phase4Config: Phase4SyncPayload = (() => {
  try {
    const raw = window.sessionStorage.getItem(PHASE4_CACHE_KEY);
    if (raw) {
      return JSON.parse(raw) as Phase4SyncPayload;
    }
  } catch {
    // Ignore storage restrictions
  }
  return { mediaMockEnabled: false };
})();

window.addEventListener('sqa-hub:sync-phase4', (ev) => {
  const detail = (ev as CustomEvent<Phase4SyncPayload>).detail;
  if (detail) {
    phase4Config = detail;
    try {
      window.sessionStorage.setItem(PHASE4_CACHE_KEY, JSON.stringify(detail));
    } catch {
      // Ignore storage restrictions
    }
  }
});

function createSyntheticMediaStream(constraints?: MediaStreamConstraints): MediaStream {
  const stream = new MediaStream();
  const wantVideo = constraints?.video !== false;

  if (wantVideo) {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 360;
    const ctx = canvas.getContext('2d');
    let frame = 0;

    const drawFrame = () => {
      if (!ctx) return;
      frame += 1;
      const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(1, '#1e3a8a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 4;
      ctx.strokeRect(16, 16, canvas.width - 32, canvas.height - 32);

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.fillText('SQA HUB VIRTUAL WEBCAM', 44, 78);

      ctx.fillStyle = '#38bdf8';
      ctx.font = '18px monospace';
      ctx.fillText(`Frame #${frame}  |  640x360 @ 15fps`, 44, 120);
      ctx.fillText(new NativeDate().toISOString(), 44, 154);

      const x = 44 + ((frame * 12) % 480);
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(x, 250, 22, 0, Math.PI * 2);
      ctx.fill();
    };

    drawFrame();
    const timer = window.setInterval(drawFrame, 200);
    const captured = canvas.captureStream(15);
    for (const track of captured.getVideoTracks()) {
      const origStop = track.stop.bind(track);
      track.stop = () => {
        window.clearInterval(timer);
        origStop();
      };
      stream.addTrack(track);
    }
  }

  if (constraints?.audio) {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const audioCtx = new AudioCtx();
        const oscillator = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        gain.gain.value = 0;
        const dest = audioCtx.createMediaStreamDestination();
        oscillator.connect(gain);
        gain.connect(dest);
        oscillator.start();
        for (const track of dest.stream.getAudioTracks()) {
          const origStop = track.stop.bind(track);
          track.stop = () => {
            try {
              oscillator.stop();
              void audioCtx.close();
            } catch {
              // Ignore
            }
            origStop();
          };
          stream.addTrack(track);
        }
      }
    } catch {
      // Ignore AudioContext restriction
    }
  }

  return stream;
}

if (typeof navigator !== 'undefined' && navigator.mediaDevices) {
  const md = navigator.mediaDevices;
  const origGetUserMedia =
    typeof md.getUserMedia === 'function' ? md.getUserMedia.bind(md) : null;
  const origEnumerateDevices =
    typeof md.enumerateDevices === 'function' ? md.enumerateDevices.bind(md) : null;

  try {
    Object.defineProperty(md, 'getUserMedia', {
      configurable: true,
      writable: true,
      value: async (constraints?: MediaStreamConstraints): Promise<MediaStream> => {
        if (phase4Config.mediaMockEnabled) {
          return createSyntheticMediaStream(constraints);
        }
        if (origGetUserMedia) {
          return origGetUserMedia(constraints);
        }
        throw new DOMException('MediaDevices.getUserMedia is not available', 'NotFoundError');
      }
    });

    if (origEnumerateDevices) {
      Object.defineProperty(md, 'enumerateDevices', {
        configurable: true,
        writable: true,
        value: async (): Promise<MediaDeviceInfo[]> => {
          if (phase4Config.mediaMockEnabled) {
            return [
              {
                deviceId: 'sqa-hub-virtual-cam',
                groupId: 'sqa-hub-media',
                kind: 'videoinput',
                label: 'SQA Hub Virtual Webcam (640x360)',
                toJSON() {
                  return this;
                }
              } as MediaDeviceInfo,
              {
                deviceId: 'sqa-hub-virtual-mic',
                groupId: 'sqa-hub-media',
                kind: 'audioinput',
                label: 'SQA Hub Silent Mic',
                toJSON() {
                  return this;
                }
              } as MediaDeviceInfo
            ];
          }
          return origEnumerateDevices();
        }
      });
    }
  } catch {
    // Fallback if Navigator.mediaDevices properties are non-configurable
  }
}
