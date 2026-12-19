import type {
  ApiBurstResult,
  ApiFuzzCaseResult,
  ApiFuzzReport,
  BrokenItem,
  BugReportContext,
  CapturedAnalyticsEvent,
  CapturedConsoleLog,
  CapturedNetworkLog,
  CapturedRealtimeEvent,
  ConsentAuditReport,
  DeadClickEvent,
  ExternalExtensionInfo,
  FlightStepEvent,
  HeaderRule,
  HubState,
  IdbAndBloatReport,
  RoleSnapshot,
  SecretFinding,
  SecurityAuditReport,
  SecurityHeaderGradeReport
} from '../shared/types/module';
import type {
  ActiveTabInfoResponse,
  ExternalExtensionsResponse,
  PageStorageResponse,
  ReplayResponse,
  SqaHubMessage,
  TabTelemetryResponse,
  UserScriptsStatusResponse
} from '../shared/messaging/bridge';
import {
  getHubState,
  HUB_STORAGE_KEY,
  SCREENSHOT_SESSION_KEY,
  updateHubState
} from '../shared/storage/hubStorage';
import { isRestrictedUrl, matchesUrlGlob } from '../shared/utils/mockMatcher';
import { pickLinksToCheck } from '../shared/utils/linkScan';
import { scanTextForSecrets } from '../shared/utils/secretScanner';
import {
  auditCookiesSecurity,
  evaluateSecurityHeaders,
  findMixedContentUrls
} from '../shared/utils/securityAudit';
import { pushToIssueTracker } from '../shared/utils/trackerPush';
import {
  generateAiText,
  polishBugReportLocally,
  suggestBddEdgeCasesLocally
} from '../shared/utils/aiAssistant';
import { auditConsentCompliance } from '../shared/utils/cookieConsentAudit';
import { buildFuzzPayloads, gradeSecurityHeaders } from '../shared/utils/phase5ApiSecurity';

interface TabTelemetryBucket {
  url: string;
  networkLogs: CapturedNetworkLog[];
  consoleLogs: CapturedConsoleLog[];
  realtimeEvents: CapturedRealtimeEvent[];
  analyticsEvents: CapturedAnalyticsEvent[];
  flightSteps: FlightStepEvent[];
  deadClicks: DeadClickEvent[];
}

const MAX_LOGS_PER_TAB = 200;
const DNR_RULE_BASE_ID = 1000;
const DNR_BLOCKER_BASE_ID = 3000;
const tabTelemetry = new Map<number, TabTelemetryBucket>();
const appliedCssByTab = new Map<number, string[]>();

function getOrCreateBucket(tabId: number, url = ''): TabTelemetryBucket {
  let bucket = tabTelemetry.get(tabId);
  if (!bucket) {
    bucket = {
      url,
      networkLogs: [],
      consoleLogs: [],
      realtimeEvents: [],
      analyticsEvents: [],
      flightSteps: [],
      deadClicks: []
    };
    tabTelemetry.set(tabId, bucket);
  } else if (url && !bucket.url) {
    bucket.url = url;
  }
  return bucket;
}

function pushRing<T>(arr: T[], item: T): void {
  arr.unshift(item);
  if (arr.length > MAX_LOGS_PER_TAB) {
    arr.length = MAX_LOGS_PER_TAB;
  }
}

async function resolveTargetTab(explicitTabId?: number): Promise<chrome.tabs.Tab | null> {
  if (typeof explicitTabId === 'number') {
    try {
      return await chrome.tabs.get(explicitTabId);
    } catch {
      return null;
    }
  }

  const activeTabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  const active = activeTabs[0];
  if (active && !isRestrictedUrl(active.url)) {
    return active;
  }

  // Fallback for standalone extension tabs (e.g., Playwright opening popup.html or panel.html in a tab)
  const allTabs = await chrome.tabs.query({ lastFocusedWindow: true });
  const httpTab = allTabs.find((t) => typeof t.id === 'number' && !isRestrictedUrl(t.url));
  return httpTab ?? active ?? null;
}

function buildDnrRules(rules: HeaderRule[], moduleEnabled: boolean): chrome.declarativeNetRequest.Rule[] {
  if (!moduleEnabled) return [];
  const enabledRules = rules.filter((r) => r.enabled && r.headerName.trim() && r.urlFilter.trim());

  return enabledRules.map((rule, idx) => {
    const headerEntry: chrome.declarativeNetRequest.ModifyHeaderInfo = {
      header: rule.headerName.trim(),
      operation:
        rule.operation === 'remove'
          ? chrome.declarativeNetRequest.HeaderOperation.REMOVE
          : chrome.declarativeNetRequest.HeaderOperation.SET,
      ...(rule.operation === 'set' ? { value: rule.headerValue } : {})
    };

    const action: chrome.declarativeNetRequest.RuleAction = {
      type: chrome.declarativeNetRequest.RuleActionType.MODIFY_HEADERS,
      ...(rule.target === 'response'
        ? { responseHeaders: [headerEntry] }
        : { requestHeaders: [headerEntry] })
    };

    return {
      id: DNR_RULE_BASE_ID + idx,
      priority: 1,
      action,
      condition: {
        urlFilter: rule.urlFilter.trim(),
        resourceTypes: [
          chrome.declarativeNetRequest.ResourceType.XMLHTTPREQUEST,
          chrome.declarativeNetRequest.ResourceType.MAIN_FRAME,
          chrome.declarativeNetRequest.ResourceType.SUB_FRAME,
          chrome.declarativeNetRequest.ResourceType.SCRIPT,
          chrome.declarativeNetRequest.ResourceType.OTHER
        ]
      }
    };
  });
}

function buildThirdPartyBlockerDnrRules(
  patterns: string[],
  moduleEnabled: boolean
): chrome.declarativeNetRequest.Rule[] {
  if (!moduleEnabled) return [];
  const valid = patterns.map((p) => p.trim()).filter(Boolean);
  return valid.map((pattern, idx) => ({
    id: DNR_BLOCKER_BASE_ID + idx,
    priority: 2,
    action: { type: chrome.declarativeNetRequest.RuleActionType.BLOCK },
    condition: {
      urlFilter: pattern,
      resourceTypes: [
        chrome.declarativeNetRequest.ResourceType.SCRIPT,
        chrome.declarativeNetRequest.ResourceType.XMLHTTPREQUEST,
        chrome.declarativeNetRequest.ResourceType.IMAGE,
        chrome.declarativeNetRequest.ResourceType.SUB_FRAME,
        chrome.declarativeNetRequest.ResourceType.PING,
        chrome.declarativeNetRequest.ResourceType.OTHER
      ]
    }
  }));
}

async function syncHeaderRules(state: HubState): Promise<void> {
  if (!chrome.declarativeNetRequest) return;
  try {
    const existing = await chrome.declarativeNetRequest.getDynamicRules();
    const removeRuleIds = existing
      .map((r) => r.id)
      .filter((id) => id >= DNR_RULE_BASE_ID);
    const headerRules = buildDnrRules(state.headerRules, state.modules['header-manager']?.enabled);
    const blockerRules = buildThirdPartyBlockerDnrRules(
      state.thirdPartyBlockPatterns,
      state.modules['third-party-blocker']?.enabled
    );
    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds,
      addRules: [...headerRules, ...blockerRules]
    });
  } catch (err) {
    console.warn('[SQA Hub] DNR sync skipped:', err);
  }
}

async function checkUserScriptsStatus(): Promise<UserScriptsStatusResponse> {
  if (!chrome.userScripts) {
    return {
      available: false,
      reason: 'Enable "Allow User Scripts" on chrome://extensions -> SQA Hub -> Details (Chrome 138+) or enable Developer Mode.'
    };
  }
  try {
    await chrome.userScripts.getScripts();
    return { available: true };
  } catch {
    return {
      available: false,
      reason: 'Toggle "Allow User Scripts" ON inside chrome://extensions -> SQA Hub -> Details.'
    };
  }
}

async function syncUserScripts(state: HubState): Promise<void> {
  const status = await checkUserScriptsStatus();
  if (!status.available) return;

  try {
    const existing = await chrome.userScripts.getScripts();
    const idsToRemove = existing.map((s) => s.id).filter((id) => id.startsWith('sqa-hub-'));
    if (idsToRemove.length > 0) {
      await chrome.userScripts.unregister({ ids: idsToRemove });
    }

    if (!state.modules['custom-scripts']?.enabled) return;

    const jsRules = state.customRules.filter(
      (r) => r.enabled && r.type === 'js' && r.code.trim().length > 0
    );
    if (jsRules.length === 0) return;

    await chrome.userScripts.register(
      jsRules.map((rule) => ({
        id: `sqa-hub-${rule.id}`,
        matches: rule.matches.length > 0 ? rule.matches : ['*://*/*'],
        runAt: rule.runAt,
        world: 'MAIN',
        js: [{ code: rule.code }]
      }))
    );
  } catch (err) {
    console.warn('[SQA Hub] userScripts sync failed:', err);
  }
}

async function syncCustomCssForTab(tabId: number, tabUrl: string | undefined, state: HubState): Promise<void> {
  if (!tabUrl || isRestrictedUrl(tabUrl) || !chrome.scripting) return;

  const prevCssList = appliedCssByTab.get(tabId) ?? [];
  for (const oldCss of prevCssList) {
    try {
      await chrome.scripting.removeCSS({ target: { tabId }, css: oldCss });
    } catch {
      // Tab may have navigated or closed
    }
  }

  if (!state.modules['custom-scripts']?.enabled) {
    appliedCssByTab.set(tabId, []);
    return;
  }

  const matchingCss = state.customRules
    .filter(
      (r) =>
        r.enabled &&
        r.type === 'css' &&
        r.code.trim().length > 0 &&
        (r.matches.length === 0 || r.matches.some((m) => matchesUrlGlob(tabUrl, m)))
    )
    .map((r) => r.code);

  const injected: string[] = [];
  for (const css of matchingCss) {
    try {
      await chrome.scripting.insertCSS({ target: { tabId }, css });
      injected.push(css);
    } catch {
      // Restricted or unloaded frame
    }
  }
  appliedCssByTab.set(tabId, injected);
}

async function syncAllOpenTabsCss(state: HubState): Promise<void> {
  const tabs = await chrome.tabs.query({});
  await Promise.all(
    tabs
      .filter((t): t is chrome.tabs.Tab & { id: number } => typeof t.id === 'number')
      .map((t) => syncCustomCssForTab(t.id, t.url, state))
  );
}

async function syncAllRules(): Promise<void> {
  const state = await getHubState();
  await Promise.all([
    syncHeaderRules(state),
    syncUserScripts(state),
    syncAllOpenTabsCss(state)
  ]);
}

async function checkUrlsStatus(urls: string[]): Promise<BrokenItem[]> {
  // The content script already caps the list; this keeps any other sender to the same limit.
  const unique = pickLinksToCheck(urls).toCheck;
  const broken: BrokenItem[] = [];
  const concurrency = 6;
  let idx = 0;

  async function worker(): Promise<void> {
    while (idx < unique.length) {
      const current = unique[idx++];
      try {
        let res = await fetch(current, {
          method: 'HEAD',
          signal: AbortSignal.timeout(5000)
        });
        if (res.status === 405 || res.status === 501) {
          res = await fetch(current, {
            method: 'GET',
            signal: AbortSignal.timeout(5000)
          });
        }
        if (res.status >= 400) {
          broken.push({
            kind: 'link',
            url: current,
            text: current,
            status: res.status
          });
        }
      } catch {
        broken.push({
          kind: 'link',
          url: current,
          text: current,
          status: 'broken'
        });
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, unique.length) }, () => worker()));
  return broken;
}

async function buildBugContext(tabId?: number): Promise<BugReportContext> {
  const tab = await resolveTargetTab(tabId);
  const state = await getHubState();
  const bucket = tab?.id ? tabTelemetry.get(tab.id) : undefined;

  let viewport = { width: 0, height: 0 };
  let userAgent = navigator.userAgent;

  if (tab?.id && !isRestrictedUrl(tab.url)) {
    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => ({
          width: window.innerWidth,
          height: window.innerHeight,
          ua: navigator.userAgent
        })
      });
      const val = results[0]?.result;
      if (val) {
        viewport = { width: val.width, height: val.height };
        userAgent = val.ua;
      }
    } catch {
      // Restricted frame fallback
    }
  }

  const rawSteps = bucket?.flightSteps ?? [];
  const now = Date.now();
  const recentSteps = rawSteps.filter((s) => now - s.timestamp <= 30_000);
  const flightSteps = (recentSteps.length > 0 ? recentSteps : rawSteps.slice(0, 15))
    .slice(0, 40)
    .reverse();
  const networkLogs = bucket?.networkLogs ?? [];
  return {
    url: tab?.url || bucket?.url || 'Unknown URL',
    title: tab?.title || 'Untitled',
    timestampIso: new Date().toISOString(),
    userAgent,
    viewport,
    consoleErrors: (bucket?.consoleLogs ?? []).filter((c) => c.level !== 'warn'),
    failedRequests: networkLogs.filter((n) => n.status === 0 || n.status >= 400),
    slowRequests: networkLogs.filter((n) => n.durationMs >= state.slowThresholdMs),
    activeMocks: state.apiMocks.filter((m) => m.enabled).map((m) => m.name),
    flightSteps
  };
}

async function captureAndOpenAnnotator(tabId?: number): Promise<{ ok: boolean; error?: string }> {
  const tab = await resolveTargetTab(tabId);
  if (!tab || typeof tab.id !== 'number' || typeof tab.windowId !== 'number') {
    return { ok: false, error: 'No target web page tab found to capture.' };
  }
  if (isRestrictedUrl(tab.url)) {
    return { ok: false, error: 'Cannot capture restricted browser internal pages.' };
  }

  try {
    if (!tab.active) {
      await chrome.tabs.update(tab.id, { active: true });
    }
    const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
    const bugContext = await buildBugContext(tab.id);
    if (chrome.storage?.session) {
      await chrome.storage.session.set({
        [SCREENSHOT_SESSION_KEY]: { dataUrl, bugContext }
      });
    }
    await chrome.tabs.create({
      url: chrome.runtime.getURL('src/pages/annotator/annotator.html')
    });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to capture visible tab.'
    };
  }
}

async function getPageStorageAndCookies(tabId?: number): Promise<PageStorageResponse> {
  const tab = await resolveTargetTab(tabId);
  if (!tab?.id || !tab.url || isRestrictedUrl(tab.url)) {
    return { url: tab?.url || '', localStorage: {}, sessionStorage: {}, cookies: [] };
  }

  let localData: Record<string, string> = {};
  let sessionData: Record<string, string> = {};

  try {
    const res = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        const readAll = (store: Storage): Record<string, string> => {
          const out: Record<string, string> = {};
          for (let i = 0; i < store.length; i++) {
            const k = store.key(i);
            if (k !== null && k !== '__sqaHubMocks') {
              out[k] = store.getItem(k) ?? '';
            }
          }
          return out;
        };
        return {
          local: readAll(window.localStorage),
          session: readAll(window.sessionStorage)
        };
      }
    });
    const val = res[0]?.result;
    if (val) {
      localData = val.local;
      sessionData = val.session;
    }
  } catch {
    // Ignore restricted page
  }

  let cookies: chrome.cookies.Cookie[] = [];
  try {
    cookies = await chrome.cookies.getAll({ url: tab.url });
  } catch {
    // Ignore cookie error
  }

  return {
    url: tab.url,
    localStorage: localData,
    sessionStorage: sessionData,
    cookies
  };
}

async function handleMessage(
  msg: SqaHubMessage,
  sender: chrome.runtime.MessageSender
): Promise<unknown> {
  switch (msg.type) {
    case 'PING':
      return { ok: true };

    case 'GET_ACTIVE_TAB_INFO': {
      const tab = await resolveTargetTab();
      const resp: ActiveTabInfoResponse = {
        tabId: tab?.id ?? null,
        url: tab?.url ?? '',
        title: tab?.title ?? '',
        restricted: isRestrictedUrl(tab?.url)
      };
      return resp;
    }

    case 'OPEN_SIDE_PANEL': {
      if (chrome.sidePanel?.open) {
        const winId = msg.windowId ?? (await chrome.windows.getLastFocused()).id;
        if (typeof winId === 'number') {
          await chrome.sidePanel.open({ windowId: winId });
          return { ok: true };
        }
      }
      return { ok: false };
    }

    case 'OPEN_TAB_RECORDER': {
      await chrome.tabs.create({
        url: chrome.runtime.getURL('src/pages/recorder/recorder.html')
      });
      return { ok: true };
    }

    case 'SWITCH_TAB_URL': {
      const tab = await resolveTargetTab(msg.tabId);
      if (!tab?.id) return { ok: false, error: 'No target tab found.' };
      await chrome.tabs.update(tab.id, { url: msg.url });
      return { ok: true, url: msg.url };
    }

    case 'RESET_SITE_ORIGIN': {
      const tab = await resolveTargetTab(msg.tabId);
      if (!tab?.id || !tab.url || isRestrictedUrl(tab.url)) {
        return { ok: false, error: 'Cannot reset restricted or unknown tab.' };
      }
      const origin = new URL(tab.url).origin;

      if (chrome.browsingData?.remove) {
        try {
          await chrome.browsingData.remove(
            { origins: [origin] },
            {
              cache: true,
              cookies: true,
              indexedDB: true,
              localStorage: true,
              serviceWorkers: true
            }
          );
        } catch {
          // Fallback to manual storage + cookie clear below
        }
      }

      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: () => {
            window.localStorage.clear();
            window.sessionStorage.clear();
          }
        });
      } catch {
        // Ignore restricted page
      }

      try {
        const cookies = await chrome.cookies.getAll({ url: tab.url });
        await Promise.all(
          cookies.map((c) =>
            chrome.cookies.remove({
              url: tab.url!,
              name: c.name
            })
          )
        );
      } catch {
        // Ignore cookie clear errors
      }

      await chrome.tabs.reload(tab.id, { bypassCache: true });
      return { ok: true, origin };
    }

    case 'RECORDED_ACTION_EVENT': {
      await updateHubState((prev) => ({
        ...prev,
        recordedActions: [...prev.recordedActions, msg.action].slice(-200)
      }));
      return { ok: true };
    }

    case 'CAPTURE_AND_ANNOTATE':
      return captureAndOpenAnnotator(msg.tabId);

    case 'RECORD_NETWORK_LOG': {
      const tabId = sender.tab?.id;
      if (typeof tabId === 'number') {
        const bucket = getOrCreateBucket(tabId, sender.tab?.url);
        pushRing(bucket.networkLogs, msg.log);
      }
      return { ok: true };
    }

    case 'RECORD_CONSOLE_LOG': {
      const tabId = sender.tab?.id;
      if (typeof tabId === 'number') {
        const bucket = getOrCreateBucket(tabId, sender.tab?.url);
        pushRing(bucket.consoleLogs, msg.log);
      }
      return { ok: true };
    }

    case 'RECORD_REALTIME_EVENT': {
      const tabId = sender.tab?.id;
      if (typeof tabId === 'number') {
        const bucket = getOrCreateBucket(tabId, sender.tab?.url);
        pushRing(bucket.realtimeEvents, msg.event);
      }
      return { ok: true };
    }

    case 'RECORD_ANALYTICS_EVENT': {
      const tabId = sender.tab?.id;
      if (typeof tabId === 'number') {
        const bucket = getOrCreateBucket(tabId, sender.tab?.url);
        pushRing(bucket.analyticsEvents, msg.event);
      }
      return { ok: true };
    }

    case 'RECORD_FLIGHT_STEP': {
      const tabId = sender.tab?.id;
      if (typeof tabId === 'number') {
        const bucket = getOrCreateBucket(tabId, sender.tab?.url);
        pushRing(bucket.flightSteps, msg.step);
      }
      return { ok: true };
    }

    case 'RECORD_DEAD_CLICK': {
      const tabId = sender.tab?.id;
      if (typeof tabId === 'number') {
        const bucket = getOrCreateBucket(tabId, sender.tab?.url);
        pushRing(bucket.deadClicks, msg.event);
      }
      return { ok: true };
    }

    case 'GET_TAB_TELEMETRY': {
      const tab = await resolveTargetTab(msg.tabId);
      const bucket = tab?.id ? tabTelemetry.get(tab.id) : undefined;
      const resp: TabTelemetryResponse = {
        tabId: tab?.id ?? -1,
        url: tab?.url ?? bucket?.url ?? '',
        networkLogs: bucket?.networkLogs ?? [],
        consoleLogs: bucket?.consoleLogs ?? [],
        realtimeEvents: bucket?.realtimeEvents ?? [],
        analyticsEvents: bucket?.analyticsEvents ?? [],
        flightSteps: bucket?.flightSteps ?? [],
        deadClicks: bucket?.deadClicks ?? []
      };
      return resp;
    }

    case 'CLEAR_TAB_TELEMETRY': {
      const tab = await resolveTargetTab(msg.tabId);
      if (tab?.id) {
        tabTelemetry.set(tab.id, {
          url: tab.url ?? '',
          networkLogs: [],
          consoleLogs: [],
          realtimeEvents: [],
          analyticsEvents: [],
          flightSteps: [],
          deadClicks: []
        });
      }
      return { ok: true };
    }

    case 'GET_BUG_CONTEXT':
      return buildBugContext(msg.tabId);

    case 'CHECK_LINKS_STATUS':
      return checkUrlsStatus(msg.urls);

    case 'RUN_FORM_AUTOFILL':
    case 'RUN_PAGE_AUDIT':
    case 'GET_WEB_VITALS':
    case 'GET_DOM_BOUNDARIES':
    case 'RUN_SEO_AUDIT':
    case 'CAPTURE_DOM_SNAPSHOT':
    case 'CAPTURE_FORM_DRAFT':
    case 'RESTORE_FORM_DRAFT':
    case 'SEND_WS_FRAME':
    case 'FILL_SANDBOX_CARD':
    case 'PASTE_OTP_ON_PAGE':
    case 'GENERATE_POM_FOR_PAGE':
    case 'RUN_CSV_ROW_ON_PAGE':
    case 'SCAN_LAYOUT_STABILITY':
    case 'GET_SPA_LEAK_SNAPSHOT':
    case 'INSPECT_SW_AND_CACHES':
    case 'BUST_SW_AND_CACHES':
    case 'GET_PAGE_TEXT_FOR_REGEX':
    case 'GENERATE_TEST_MATRIX':
    case 'RUN_I18N_AUDIT':
    case 'RUN_KEYBOARD_A11Y_AUDIT':
    case 'PUSH_FAKE_WS_EVENT': {
      const tab = await resolveTargetTab(msg.tabId);
      if (!tab?.id || isRestrictedUrl(tab.url)) {
        return { ok: false, error: 'Target tab is restricted or unavailable.' };
      }
      return chrome.tabs.sendMessage(tab.id, msg);
    }

    case 'CAPTURE_ROLE_SNAPSHOT': {
      const storage = await getPageStorageAndCookies(msg.tabId);
      const tab = await resolveTargetTab(msg.tabId);
      const snapshot: RoleSnapshot = {
        id: `role-${Date.now()}`,
        name: msg.name.trim() || 'Role Snapshot',
        domain: tab?.url ? new URL(tab.url).hostname : 'global',
        localStorage: storage.localStorage,
        sessionStorage: storage.sessionStorage,
        cookies: storage.cookies.map((c) => ({ name: c.name, value: c.value, path: c.path })),
        savedAt: Date.now()
      };
      return snapshot;
    }

    case 'APPLY_ROLE_SNAPSHOT': {
      const tab = await resolveTargetTab(msg.tabId);
      if (!tab?.id || !tab.url || isRestrictedUrl(tab.url)) {
        return { ok: false, error: 'Target tab is restricted or unavailable.' };
      }
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        args: [msg.snapshot.localStorage, msg.snapshot.sessionStorage],
        func: (ls: Record<string, string>, ss: Record<string, string>) => {
          window.localStorage.clear();
          window.sessionStorage.clear();
          for (const [k, v] of Object.entries(ls)) window.localStorage.setItem(k, v);
          for (const [k, v] of Object.entries(ss)) window.sessionStorage.setItem(k, v);
        }
      });
      for (const c of msg.snapshot.cookies) {
        await chrome.cookies
          .set({ url: tab.url, name: c.name, value: c.value, path: c.path || '/' })
          .catch(() => {});
      }
      await chrome.tabs.reload(tab.id);
      return { ok: true };
    }

    case 'PUSH_BUG_TO_TRACKER': {
      const state = await getHubState();
      return pushToIssueTracker(
        msg.provider,
        state.trackerConfig,
        msg.title,
        msg.description,
        msg.screenshotDataUrl
      );
    }

    case 'AI_POLISH_BUG': {
      const state = await getHubState();
      return generateAiText(
        state.aiConfig,
        'You are a senior SQA engineer. Rewrite this raw bug context into a crisp bug report with root cause hint and reproduction steps.',
        JSON.stringify(msg.context),
        () => polishBugReportLocally(msg.context)
      );
    }

    case 'AI_SUGGEST_BDD': {
      const state = await getHubState();
      const tab = await resolveTargetTab(msg.tabId);
      let fields: Array<{ name: string; type: string; placeholder?: string }> = [];
      if (tab?.id && !isRestrictedUrl(tab.url)) {
        try {
          const res = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: () =>
              Array.from(document.querySelectorAll('input, select, textarea'))
                .filter((el) => !el.closest('#sqa-hub-shadow-root'))
                .slice(0, 20)
                .map((el) => ({
                  name: el.getAttribute('name') || el.id || el.getAttribute('data-testid') || '',
                  type: (el.getAttribute('type') || el.tagName).toLowerCase(),
                  placeholder: el.getAttribute('placeholder') || ''
                }))
          });
          fields = res[0]?.result ?? [];
        } catch {
          // Ignore restricted error
        }
      }
      return generateAiText(
        state.aiConfig,
        'You are a senior SQA engineer. Generate Gherkin BDD negative and boundary test scenarios for these form fields.',
        JSON.stringify(fields),
        () => suggestBddEdgeCasesLocally(fields)
      );
    }

    case 'RUN_SECURITY_AUDIT': {
      const tab = await resolveTargetTab(msg.tabId);
      if (!tab?.id || !tab.url || isRestrictedUrl(tab.url)) {
        return { ok: false, error: 'Target tab is restricted or unavailable.' };
      }
      const isHttps = tab.url.toLowerCase().startsWith('https://');
      const secrets: SecretFinding[] = [];
      let assetUrls: string[] = [];

      try {
        const res = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: () => {
            const dump = (s: Storage) => {
              const items: Array<[string, string]> = [];
              for (let i = 0; i < s.length; i++) {
                const k = s.key(i);
                if (k && k !== '__sqaHubMocks') items.push([k, s.getItem(k) ?? '']);
              }
              return items;
            };
            const scripts = Array.from(document.querySelectorAll('script:not([src])'))
              .map((el) => el.textContent || '')
              .slice(0, 30);
            const assets = Array.from(
              document.querySelectorAll('img[src], script[src], link[href], iframe[src], video[src], audio[src]')
            )
              .map((el) => el.getAttribute('src') || el.getAttribute('href') || '')
              .filter(Boolean);
            return {
              local: dump(window.localStorage),
              session: dump(window.sessionStorage),
              scripts,
              assets
            };
          }
        });
        const data = res[0]?.result;
        if (data) {
          assetUrls = data.assets;
          for (const [k, v] of data.local) {
            secrets.push(...scanTextForSecrets(v, `localStorage.${k}`));
          }
          for (const [k, v] of data.session) {
            secrets.push(...scanTextForSecrets(v, `sessionStorage.${k}`));
          }
          data.scripts.forEach((scriptText, i) => {
            secrets.push(...scanTextForSecrets(scriptText, `inline-script[${i}]`));
          });
        }
      } catch {
        // Ignore restricted execution errors
      }

      const bucket = tabTelemetry.get(tab.id);
      if (bucket) {
        bucket.networkLogs.slice(0, 40).forEach((log) => {
          if (log.responseSnippet) {
            secrets.push(...scanTextForSecrets(log.responseSnippet, `response:${log.url}`));
          }
        });
      }

      const cookies = await chrome.cookies.getAll({ url: tab.url }).catch(() => []);
      const cookieIssues = auditCookiesSecurity(cookies, isHttps);
      const mixedContentUrls = findMixedContentUrls(assetUrls, isHttps);

      let headersMap: Record<string, string> = {};
      try {
        const headResp = await fetch(tab.url, { method: 'HEAD', signal: AbortSignal.timeout(4000) });
        headResp.headers.forEach((v, k) => {
          headersMap[k.toLowerCase()] = v;
        });
      } catch {
        // Offline or blocked HEAD check
      }

      const report: SecurityAuditReport = {
        url: tab.url,
        isHttps,
        mixedContentUrls,
        cookieIssues,
        headers: evaluateSecurityHeaders(headersMap),
        secrets: secrets.slice(0, 50),
        scannedAt: Date.now()
      };
      return report;
    }

    case 'GET_USER_SCRIPTS_STATUS':
      return checkUserScriptsStatus();

    case 'SYNC_RULES_NOW':
      await syncAllRules();
      return { ok: true };

    case 'GET_EXTERNAL_EXTENSIONS': {
      const all = await chrome.management.getAll();
      const extensions: ExternalExtensionInfo[] = all
        .filter((ext) => ext.id !== chrome.runtime.id && ext.type === 'extension')
        .map((ext) => ({
          id: ext.id,
          name: ext.name,
          version: ext.version,
          enabled: ext.enabled,
          description: ext.description,
          mayDisable: ext.mayDisable
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
      const resp: ExternalExtensionsResponse = { extensions };
      return resp;
    }

    case 'SET_EXTERNAL_EXTENSION_ENABLED': {
      await chrome.management.setEnabled(msg.extensionId, msg.enabled);
      return { ok: true };
    }

    case 'GET_PAGE_STORAGE_AND_COOKIES':
      return getPageStorageAndCookies(msg.tabId);

    case 'SET_PAGE_STORAGE_ITEM': {
      const tab = await resolveTargetTab(msg.tabId);
      if (!tab?.id || isRestrictedUrl(tab.url)) return { ok: false };
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        args: [msg.area, msg.key, msg.value],
        func: (area: 'localStorage' | 'sessionStorage', key: string, value: string) => {
          window[area].setItem(key, value);
        }
      });
      return { ok: true };
    }

    case 'DELETE_PAGE_STORAGE_ITEM': {
      const tab = await resolveTargetTab(msg.tabId);
      if (!tab?.id || isRestrictedUrl(tab.url)) return { ok: false };
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        args: [msg.area, msg.key],
        func: (area: 'localStorage' | 'sessionStorage', key: string) => {
          window[area].removeItem(key);
        }
      });
      return { ok: true };
    }

    case 'REPLAY_HTTP_REQUEST': {
      const started = performance.now();
      try {
        const res = await fetch(msg.url, {
          method: msg.method,
          headers: msg.headers,
          body:
            msg.method.toUpperCase() !== 'GET' && msg.method.toUpperCase() !== 'HEAD'
              ? msg.body
              : undefined
        });
        const text = await res.text();
        const headers: Record<string, string> = {};
        res.headers.forEach((v, k) => {
          headers[k] = v;
        });
        const replayResp: ReplayResponse = {
          ok: res.ok,
          status: res.status,
          durationMs: Math.round(performance.now() - started),
          headers,
          body: text.slice(0, 50000)
        };
        return replayResp;
      } catch (err) {
        const replayResp: ReplayResponse = {
          ok: false,
          status: 0,
          durationMs: Math.round(performance.now() - started),
          headers: {},
          body: '',
          error: err instanceof Error ? err.message : 'Replay request failed'
        };
        return replayResp;
      }
    }

    case 'RUN_API_BURST': {
      const targetUrl = msg.url;
      const targetMethod = msg.method;
      const targetHeaders = msg.headers;
      const targetBody = msg.body;
      const total = Math.max(1, Math.min(50, Math.floor(msg.count || 1)));
      const concurrency = Math.max(1, Math.min(20, Math.floor(msg.concurrency || 1)));
      const latencies: number[] = [];
      const statusCounts: Record<string, number> = {};
      let succeeded = 0;
      let failed = 0;
      let nextIdx = 0;

      async function burstWorker(): Promise<void> {
        while (nextIdx < total) {
          nextIdx += 1;
          const started = performance.now();
          try {
            const res = await fetch(targetUrl, {
              method: targetMethod,
              headers: targetHeaders,
              body:
                targetMethod.toUpperCase() !== 'GET' && targetMethod.toUpperCase() !== 'HEAD'
                  ? targetBody
                  : undefined
            });
            const dur = Math.round(performance.now() - started);
            latencies.push(dur);
            const codeKey = String(res.status);
            statusCounts[codeKey] = (statusCounts[codeKey] || 0) + 1;
            if (res.ok) succeeded += 1;
            else failed += 1;
          } catch {
            const dur = Math.round(performance.now() - started);
            latencies.push(dur);
            statusCounts['ERR'] = (statusCounts['ERR'] || 0) + 1;
            failed += 1;
          }
        }
      }

      await Promise.all(
        Array.from({ length: Math.min(concurrency, total) }, () => burstWorker())
      );

      const minMs = latencies.length > 0 ? Math.min(...latencies) : 0;
      const maxMs = latencies.length > 0 ? Math.max(...latencies) : 0;
      const avgMs =
        latencies.length > 0
          ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
          : 0;

      const burstResult: ApiBurstResult = {
        total,
        succeeded,
        failed,
        statusCounts,
        minMs,
        avgMs,
        maxMs
      };
      return burstResult;
    }

    case 'RUN_COOKIE_CONSENT_AUDIT': {
      const tab = await resolveTargetTab(msg.tabId);
      const url = tab?.url || '';
      const bucket = tab?.id ? tabTelemetry.get(tab.id) : undefined;
      let cookies: Array<{ name: string; domain: string }> = [];
      if (url && !isRestrictedUrl(url)) {
        try {
          const all = await chrome.cookies.getAll({ url });
          cookies = all.map((c) => ({ name: c.name, domain: c.domain }));
        } catch {
          cookies = [];
        }
      }
      const trackingEventsDetected = bucket?.analyticsEvents.length ?? 0;
      const report: ConsentAuditReport = auditConsentCompliance(
        url,
        cookies,
        trackingEventsDetected
      );
      return report;
    }

    case 'RUN_API_FUZZ': {
      const specs = buildFuzzPayloads(msg.url, msg.method, msg.body);
      const results: ApiFuzzCaseResult[] = [];
      let serverErrors = 0;

      for (const spec of specs) {
        const started = performance.now();
        const headers: Record<string, string> = spec.stripAuth ? {} : { ...msg.headers };
        if (spec.stripAuth) {
          delete headers.Authorization;
          delete headers.authorization;
          delete headers.Cookie;
          delete headers.cookie;
        }
        try {
          const res = await fetch(spec.mutatedUrl, {
            method: spec.method,
            headers,
            credentials: spec.stripAuth ? 'omit' : 'same-origin',
            body:
              spec.method !== 'GET' && spec.method !== 'HEAD' ? spec.mutatedBody : undefined,
            signal: AbortSignal.timeout(5000)
          });
          const dur = Math.round(performance.now() - started);
          const flagged5xx = res.status >= 500;
          if (flagged5xx) serverErrors += 1;
          results.push({
            id: spec.id,
            label: spec.label,
            mutatedUrl: spec.mutatedUrl,
            method: spec.method,
            status: res.status,
            durationMs: dur,
            flagged5xx
          });
        } catch (err) {
          const dur = Math.round(performance.now() - started);
          serverErrors += 1;
          results.push({
            id: spec.id,
            label: spec.label,
            mutatedUrl: spec.mutatedUrl,
            method: spec.method,
            status: 0,
            durationMs: dur,
            flagged5xx: true,
            error: err instanceof Error ? err.message : 'Network error'
          });
        }
      }

      const report: ApiFuzzReport = {
        url: msg.url,
        method: msg.method,
        totalCases: results.length,
        serverErrors,
        results
      };
      return report;
    }

    case 'RUN_SECURITY_HEADER_GRADE': {
      const tab = await resolveTargetTab(msg.tabId);
      const targetUrl = msg.url || tab?.url || '';
      if (!targetUrl || isRestrictedUrl(targetUrl)) {
        return { ok: false, error: 'No valid HTTP/HTTPS URL to inspect.' };
      }
      const headers: Record<string, string> = {};
      try {
        let res = await fetch(targetUrl, { method: 'HEAD', signal: AbortSignal.timeout(5000) });
        if (res.status === 405 || res.status === 501) {
          res = await fetch(targetUrl, { method: 'GET', signal: AbortSignal.timeout(5000) });
        }
        res.headers.forEach((v, k) => {
          headers[k] = v;
        });
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to fetch response headers'
        };
      }
      const report: SecurityHeaderGradeReport = gradeSecurityHeaders(targetUrl, headers);
      return report;
    }

    case 'CAPTURE_TAB_SCREENSHOT_DATAURL': {
      const tab = await resolveTargetTab(msg.tabId);
      if (!tab?.id || typeof tab.windowId !== 'number' || isRestrictedUrl(tab.url)) {
        return { ok: false, error: 'No web page tab found to capture.' };
      }
      const [prevActive] = await chrome.tabs.query({ active: true, windowId: tab.windowId });
      const switched = !tab.active;
      try {
        if (switched) {
          await chrome.tabs.update(tab.id, { active: true });
          await new Promise((r) => setTimeout(r, 90));
        }
        const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
        return { ok: true, dataUrl, url: tab.url };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Tab capture failed'
        };
      } finally {
        if (switched && prevActive?.id && prevActive.id !== tab.id) {
          try {
            await chrome.tabs.update(prevActive.id, { active: true });
          } catch {
            // Ignore restore tab error
          }
        }
      }
    }

    case 'RUN_IDB_BLOAT_AUDIT': {
      const tab = await resolveTargetTab(msg.tabId);
      if (!tab?.id || !tab.url || isRestrictedUrl(tab.url)) {
        return { ok: false, error: 'Target tab is restricted or unavailable.' };
      }
      const pageReport = (await chrome.tabs.sendMessage(tab.id, {
        type: 'RUN_IDB_BLOAT_AUDIT',
        tabId: tab.id
      })) as IdbAndBloatReport;

      try {
        const allCookies = await chrome.cookies.getAll({ url: tab.url });
        if (allCookies.length > 0) {
          const encoder = new TextEncoder();
          let totalBytes = 0;
          const bloated: Array<{ name: string; bytes: number }> = [];
          for (const c of allCookies) {
            const bytes = encoder.encode(`${c.name}=${c.value}`).byteLength;
            totalBytes += bytes + 2;
            if (bytes >= 512) bloated.push({ name: c.name, bytes });
          }
          return {
            ...pageReport,
            totalCookieHeaderBytes: Math.max(pageReport.totalCookieHeaderBytes, totalBytes),
            bloatedCookies: bloated.length > 0 ? bloated : pageReport.bloatedCookies,
            exceeds4KbLimit:
              Math.max(pageReport.totalCookieHeaderBytes, totalBytes) >= 4096
          };
        }
      } catch {
        // Fallback to page cookie measurement
      }
      return pageReport;
    }

    default:
      return { ok: false, error: 'Unknown message type' };
  }
}

chrome.runtime.onMessage.addListener((message: SqaHubMessage, sender, sendResponse) => {
  handleMessage(message, sender)
    .then((result) => sendResponse(result))
    .catch((err) => {
      sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) });
    });
  return true;
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[HUB_STORAGE_KEY]) {
    void syncAllRules();
  }
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.url) {
    tabTelemetry.set(tabId, {
      url: changeInfo.url,
      networkLogs: [],
      consoleLogs: [],
      realtimeEvents: [],
      analyticsEvents: [],
      flightSteps: [],
      deadClicks: []
    });
  }
  if (changeInfo.status === 'complete' && tab.url) {
    void getHubState().then((state) => syncCustomCssForTab(tabId, tab.url, state));
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  tabTelemetry.delete(tabId);
  appliedCssByTab.delete(tabId);
});

chrome.commands?.onCommand?.addListener((command) => {
  if (command === 'open-side-panel') {
    if (chrome.sidePanel?.open) {
      void chrome.windows.getLastFocused().then((win) => {
        if (typeof win?.id === 'number') {
          return chrome.sidePanel.open({ windowId: win.id });
        }
      });
    }
  } else if (command === 'capture-annotate') {
    void captureAndOpenAnnotator();
  }
});

chrome.runtime.onInstalled.addListener(() => {
  void syncAllRules();
});

chrome.runtime.onStartup.addListener(() => {
  void syncAllRules();
});

void syncAllRules();
