import type {
  ApiBurstResult,
  ApiFuzzReport,
  BugReportContext,
  CapturedAnalyticsEvent,
  CapturedConsoleLog,
  CapturedNetworkLog,
  CapturedRealtimeEvent,
  ConsentAuditReport,
  DeadClickEvent,
  DomBoundaryInfo,
  ExternalExtensionInfo,
  FlightStepEvent,
  FormDraftField,
  FormFillMode,
  I18nAuditReport,
  IdbAndBloatReport,
  KeyboardA11yReport,
  LayoutStabilityReport,
  PageAuditReport,
  RecordedAction,
  RoleSnapshot,
  SecurityAuditReport,
  SecurityHeaderGradeReport,
  SeoAuditReport,
  SpaLeakSnapshot,
  SwAndCacheInfo,
  TestMatrixReport,
  TrackerProvider,
  TrackerPushResult,
  WebVitalsMetrics
} from '../types/module';

export type SqaHubMessage =
  | { type: 'PING' }
  | { type: 'GET_ACTIVE_TAB_INFO' }
  | { type: 'OPEN_SIDE_PANEL'; windowId?: number }
  | { type: 'OPEN_TAB_RECORDER'; tabId?: number }
  | { type: 'SWITCH_TAB_URL'; tabId?: number; url: string }
  | { type: 'RESET_SITE_ORIGIN'; tabId?: number }
  | { type: 'CAPTURE_AND_ANNOTATE'; tabId?: number }
  | { type: 'RECORD_NETWORK_LOG'; log: CapturedNetworkLog }
  | { type: 'RECORD_CONSOLE_LOG'; log: CapturedConsoleLog }
  | { type: 'RECORD_REALTIME_EVENT'; event: CapturedRealtimeEvent }
  | { type: 'RECORD_ANALYTICS_EVENT'; event: CapturedAnalyticsEvent }
  | { type: 'RECORDED_ACTION_EVENT'; action: RecordedAction }
  | { type: 'GET_TAB_TELEMETRY'; tabId?: number }
  | { type: 'CLEAR_TAB_TELEMETRY'; tabId?: number }
  | { type: 'GET_BUG_CONTEXT'; tabId?: number }
  | { type: 'CHECK_LINKS_STATUS'; urls: string[] }
  | { type: 'RUN_FORM_AUTOFILL'; tabId?: number; mode: FormFillMode }
  | { type: 'RUN_PAGE_AUDIT'; tabId?: number }
  | { type: 'RUN_SECURITY_AUDIT'; tabId?: number }
  | { type: 'GET_WEB_VITALS'; tabId?: number }
  | { type: 'GET_DOM_BOUNDARIES'; tabId?: number }
  | { type: 'RUN_SEO_AUDIT'; tabId?: number }
  | { type: 'CAPTURE_DOM_SNAPSHOT'; tabId?: number }
  | { type: 'CAPTURE_FORM_DRAFT'; tabId?: number }
  | { type: 'RESTORE_FORM_DRAFT'; tabId?: number; fields: FormDraftField[] }
  | { type: 'SEND_WS_FRAME'; tabId?: number; urlFilter: string; payload: string }
  | { type: 'CAPTURE_ROLE_SNAPSHOT'; tabId?: number; name: string }
  | { type: 'APPLY_ROLE_SNAPSHOT'; tabId?: number; snapshot: RoleSnapshot }
  | {
      type: 'PUSH_BUG_TO_TRACKER';
      provider: TrackerProvider;
      title: string;
      description: string;
      screenshotDataUrl?: string;
    }
  | { type: 'AI_POLISH_BUG'; context: BugReportContext }
  | { type: 'AI_SUGGEST_BDD'; tabId?: number }
  | { type: 'RECORD_FLIGHT_STEP'; step: FlightStepEvent }
  | { type: 'RECORD_DEAD_CLICK'; event: DeadClickEvent }
  | { type: 'FILL_SANDBOX_CARD'; tabId?: number; cardNumber: string; exp: string; cvv: string }
  | { type: 'PASTE_OTP_ON_PAGE'; tabId?: number; otp: string }
  | { type: 'GENERATE_POM_FOR_PAGE'; tabId?: number; framework: 'playwright' | 'cypress' | 'selenium' }
  | { type: 'RUN_CSV_ROW_ON_PAGE'; tabId?: number; row: Record<string, string>; submitAfterFill?: boolean }
  | { type: 'SCAN_LAYOUT_STABILITY'; tabId?: number }
  | { type: 'GET_SPA_LEAK_SNAPSHOT'; tabId?: number }
  | { type: 'INSPECT_SW_AND_CACHES'; tabId?: number }
  | { type: 'BUST_SW_AND_CACHES'; tabId?: number }
  | {
      type: 'RUN_API_BURST';
      url: string;
      method: string;
      headers: Record<string, string>;
      body?: string;
      count: number;
      concurrency: number;
    }
  | { type: 'RUN_COOKIE_CONSENT_AUDIT'; tabId?: number }
  | { type: 'GET_PAGE_TEXT_FOR_REGEX'; tabId?: number }
  | {
      type: 'RUN_API_FUZZ';
      url: string;
      method: string;
      headers: Record<string, string>;
      body?: string;
    }
  | { type: 'RUN_SECURITY_HEADER_GRADE'; url?: string; tabId?: number }
  | { type: 'CAPTURE_TAB_SCREENSHOT_DATAURL'; tabId?: number }
  | { type: 'GENERATE_TEST_MATRIX'; tabId?: number }
  | { type: 'RUN_I18N_AUDIT'; tabId?: number }
  | { type: 'RUN_KEYBOARD_A11Y_AUDIT'; tabId?: number }
  | { type: 'RUN_IDB_BLOAT_AUDIT'; tabId?: number }
  | {
      type: 'PUSH_FAKE_WS_EVENT';
      tabId?: number;
      urlFilter: string;
      payload: string;
      protocol: 'ws' | 'sse';
    }
  | { type: 'GET_USER_SCRIPTS_STATUS' }
  | { type: 'SYNC_RULES_NOW' }
  | { type: 'GET_EXTERNAL_EXTENSIONS' }
  | { type: 'SET_EXTERNAL_EXTENSION_ENABLED'; extensionId: string; enabled: boolean }
  | { type: 'GET_PAGE_STORAGE_AND_COOKIES'; tabId?: number }
  | {
      type: 'SET_PAGE_STORAGE_ITEM';
      tabId?: number;
      area: 'localStorage' | 'sessionStorage';
      key: string;
      value: string;
    }
  | {
      type: 'DELETE_PAGE_STORAGE_ITEM';
      tabId?: number;
      area: 'localStorage' | 'sessionStorage';
      key: string;
    }
  | {
      type: 'REPLAY_HTTP_REQUEST';
      url: string;
      method: string;
      headers: Record<string, string>;
      body?: string;
    };

export interface TabTelemetryResponse {
  tabId: number;
  url: string;
  networkLogs: CapturedNetworkLog[];
  consoleLogs: CapturedConsoleLog[];
  realtimeEvents: CapturedRealtimeEvent[];
  analyticsEvents: CapturedAnalyticsEvent[];
  flightSteps: FlightStepEvent[];
  deadClicks: DeadClickEvent[];
}

export interface ActiveTabInfoResponse {
  tabId: number | null;
  url: string;
  title: string;
  restricted: boolean;
}

export interface UserScriptsStatusResponse {
  available: boolean;
  reason?: string;
}

export interface ExternalExtensionsResponse {
  extensions: ExternalExtensionInfo[];
}

export interface PageStorageResponse {
  url: string;
  localStorage: Record<string, string>;
  sessionStorage: Record<string, string>;
  cookies: chrome.cookies.Cookie[];
}

export interface ReplayResponse {
  ok: boolean;
  status: number;
  durationMs: number;
  headers: Record<string, string>;
  body: string;
  error?: string;
}

export async function sendBgMessage<T = unknown>(msg: SqaHubMessage): Promise<T> {
  return chrome.runtime.sendMessage(msg) as Promise<T>;
}

export async function sendTabMessage<T = unknown>(
  tabId: number,
  msg: SqaHubMessage | { type: 'CONTENT_PING' } | { type: 'INJECT_EDGE_INTO_FOCUSED' }
): Promise<T> {
  return chrome.tabs.sendMessage(tabId, msg) as Promise<T>;
}

export type AuditMessageResult = PageAuditReport;
export type BugContextMessageResult = BugReportContext;
export type SecurityAuditMessageResult = SecurityAuditReport;
export type WebVitalsMessageResult = WebVitalsMetrics;
export type DomBoundaryMessageResult = DomBoundaryInfo;
export type SeoAuditMessageResult = SeoAuditReport;
export type TrackerPushMessageResult = TrackerPushResult;
export type LayoutStabilityMessageResult = LayoutStabilityReport;
export type SpaLeakMessageResult = SpaLeakSnapshot;
export type SwCacheMessageResult = SwAndCacheInfo;
export type ApiBurstMessageResult = ApiBurstResult;
export type ConsentAuditMessageResult = ConsentAuditReport;
export type ApiFuzzMessageResult = ApiFuzzReport;
export type SecurityHeaderGradeMessageResult = SecurityHeaderGradeReport;
export type TestMatrixMessageResult = TestMatrixReport;
export type I18nAuditMessageResult = I18nAuditReport;
export type KeyboardA11yMessageResult = KeyboardA11yReport;
export type IdbAndBloatMessageResult = IdbAndBloatReport;
