export type BuiltInModuleId =
  | 'locator-inspector'
  | 'testid-highlighter'
  | 'form-autofill'
  | 'broken-scanner'
  | 'ruler-grid'
  | 'a11y-audit'
  | 'api-mocker'
  | 'header-manager'
  | 'devtools-network'
  | 'bug-collector'
  | 'custom-scripts'
  | 'extension-manager'
  // Phase 2 Modules
  | 'env-switcher'
  | 'site-reset'
  | 'qr-preview'
  | 'design-overlay'
  | 'style-inspector'
  | 'pseudo-l10n'
  | 'action-recorder'
  | 'dom-boundary-detector'
  | 'secret-scanner'
  | 'security-audit'
  | 'web-vitals'
  | 'tab-recorder'
  | 'dummy-file-gen'
  | 'qa-notes'
  // Phase 3 Modules
  | 'tracker-sync'
  | 'openapi-validator'
  | 'ws-inspector'
  | 'graphql-inspector'
  | 'env-spoofer'
  | 'chaos-mode'
  | 'role-switcher'
  | 'analytics-inspector'
  | 'seo-auditor'
  | 'snapshot-diff'
  | 'form-draft-saver'
  | 'ai-assistant'
  // Phase 4 Modules
  | 'command-palette'
  | 'sandbox-cards'
  | 'temp-inbox-otp'
  | 'flight-recorder'
  | 'pom-generator'
  | 'csv-form-runner'
  | 'har-exporter'
  | 'overflow-zindex-finder'
  | 'dead-click-detector'
  | 'third-party-blocker'
  | 'spa-leak-watcher'
  | 'sw-cache-buster'
  | 'media-mocker'
  | 'visual-emulation'
  | 'api-burst-tester'
  | 'cookie-consent-verifier'
  | 'qa-micro-toolbox'
  // Phase 5 Modules
  | 'api-fuzzer'
  | 'jwt-tamper'
  | 'security-header-grader'
  | 'visual-regression-diff'
  | 'test-matrix-gen'
  | 'i18n-locale-auditor'
  | 'ws-mocker'
  | 'keyboard-a11y-runner'
  | 'error-triage-pro'
  | 'idb-bloat-inspector';

export type ModuleCategory =
  | 'Automation'
  | 'Test Data'
  | 'UI & a11y'
  | 'Network & Mock'
  | 'Bug Capture'
  | 'Security & Perf'
  | 'Environment'
  | 'Integrations & AI'
  | 'Hub';

export type ModuleSurface = 'page' | 'devtools' | 'background';

export interface BuiltInModuleMeta {
  id: BuiltInModuleId;
  name: string;
  description: string;
  category: ModuleCategory;
  surface: ModuleSurface;
  defaultEnabled: boolean;
  phase: 1 | 2 | 3 | 4 | 5;
}

export interface ModuleConfig {
  enabled: boolean;
  scope: 'global' | 'domain';
  allowedDomains: string[];
}

export interface PresetProfile {
  id: string;
  name: string;
  description: string;
  moduleIds: BuiltInModuleId[];
}

export type HttpMethod = 'ALL' | 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ApiMockRule {
  id: string;
  name: string;
  enabled: boolean;
  urlPattern: string;
  matchType: 'contains' | 'regex' | 'exact';
  method: HttpMethod;
  statusCode: number;
  delayMs: number;
  responseHeaders: Record<string, string>;
  responseBody: string;
}

export interface HeaderRule {
  id: string;
  name: string;
  enabled: boolean;
  urlFilter: string;
  operation: 'set' | 'remove';
  headerName: string;
  headerValue: string;
  target: 'request' | 'response';
}

export interface CustomToolRule {
  id: string;
  name: string;
  type: 'css' | 'js';
  enabled: boolean;
  matches: string[];
  runAt: 'document_start' | 'document_idle';
  code: string;
}

export interface EnvTarget {
  id: string;
  label: string;
  baseUrl: string;
}

export interface EnvGroup {
  id: string;
  name: string;
  targets: EnvTarget[];
}

export interface DesignOverlayConfig {
  imageDataUrl: string;
  opacity: number;
  offsetX: number;
  offsetY: number;
  blendMode: 'normal' | 'difference' | 'multiply';
  locked: boolean;
}

export interface PseudoL10nConfig {
  expandText: boolean;
  rtl: boolean;
}

export interface RecordedAction {
  id: string;
  type: 'click' | 'input' | 'change' | 'submit';
  playwrightSelector: string;
  cypressSelector: string;
  value?: string;
  timestamp: number;
}

export interface SecretFinding {
  id: string;
  kind:
    | 'jwt'
    | 'aws-key'
    | 'stripe-key'
    | 'github-token'
    | 'private-key'
    | 'credential'
    | 'pii-email'
    | 'pii-phone';
  severity: 'high' | 'medium' | 'low';
  source: string;
  maskedMatch: string;
}

export interface SecurityHeaderCheck {
  header: string;
  present: boolean;
  value?: string;
}

export interface CookieSecurityIssue {
  name: string;
  domain: string;
  missingFlags: Array<'HttpOnly' | 'Secure' | 'SameSite'>;
}

export interface SecurityAuditReport {
  url: string;
  isHttps: boolean;
  mixedContentUrls: string[];
  cookieIssues: CookieSecurityIssue[];
  headers: SecurityHeaderCheck[];
  secrets: SecretFinding[];
  scannedAt: number;
}

export interface WebVitalsMetrics {
  lcpMs: number | null;
  cls: number;
  inpMs: number | null;
  ttfbMs: number | null;
  domNodes: number;
  resourceCount: number;
  totalTransferKb: number;
}

export interface DomBoundaryInfo {
  iframeCount: number;
  shadowHostCount: number;
  boundaries: Array<{
    kind: 'iframe' | 'shadow-root';
    selector: string;
    detail: string;
  }>;
}

export interface QaChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface QaDomainNotes {
  checklist: QaChecklistItem[];
  notes: string;
  updatedAt: number;
}

// Phase 3 Interfaces
export type TrackerProvider = 'trello' | 'jira' | 'github' | 'slack';

export interface TrackerIntegrationConfig {
  trello: {
    apiBaseUrl: string;
    apiKey: string;
    token: string;
    listId: string;
  };
  jira: {
    baseUrl: string;
    email: string;
    apiToken: string;
    projectKey: string;
    issueType: string;
  };
  github: {
    apiBaseUrl: string;
    owner: string;
    repo: string;
    token: string;
  };
  slack: {
    webhookUrl: string;
  };
}

export interface TrackerPushResult {
  ok: boolean;
  provider: TrackerProvider;
  issueUrl?: string;
  id?: string;
  error?: string;
}

export interface CapturedRealtimeEvent {
  id: string;
  protocol: 'ws' | 'sse';
  direction: 'sent' | 'received' | 'open' | 'close' | 'error';
  url: string;
  payload: string;
  timestamp: number;
}

export interface CapturedAnalyticsEvent {
  id: string;
  provider: 'dataLayer' | 'ga4' | 'meta-pixel';
  eventName: string;
  payload: string;
  timestamp: number;
}

export interface SpoofConfig {
  fixedDateIso: string;
  timezone: string;
  geoEnabled: boolean;
  latitude: number;
  longitude: number;
}

export interface ChaosConfig {
  failureRatePct: number;
  errorStatus: number;
  minDelayMs: number;
  maxDelayMs: number;
  offlineMode: boolean;
  urlFilter: string;
}

export interface RoleSnapshot {
  id: string;
  name: string;
  domain: string;
  localStorage: Record<string, string>;
  sessionStorage: Record<string, string>;
  cookies: Array<{ name: string; value: string; path?: string }>;
  savedAt: number;
}

export interface FormDraftField {
  key: string;
  tag: string;
  type: string;
  value: string;
  checked?: boolean;
}

export interface FormDraftSnapshot {
  urlKey: string;
  fields: FormDraftField[];
  savedAt: number;
}

export interface SeoAuditReport {
  url: string;
  title: string;
  titleLength: number;
  description: string;
  descriptionLength: number;
  robots: string;
  hasNoIndex: boolean;
  canonical: string;
  h1Count: number;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  twitterCard: string;
  issues: string[];
}

export interface SnapshotItem {
  id: string;
  label: string;
  kind: 'api' | 'dom';
  content: string;
  createdAt: number;
}

export interface OpenApiValidationIssue {
  path: string;
  message: string;
}

export interface OpenApiValidationResult {
  logId: string;
  url: string;
  method: string;
  status: number;
  matchedEndpoint: string | null;
  valid: boolean;
  issues: OpenApiValidationIssue[];
}

export interface AiAssistantConfig {
  provider: 'local-heuristic' | 'openai-compatible' | 'gemini';
  endpointUrl: string;
  apiKey: string;
  model: string;
}

// Phase 4 Interfaces
export interface FlightStepEvent {
  id: string;
  action: 'click' | 'input' | 'navigate';
  target: string;
  detail?: string;
  timestamp: number;
}

export interface OverflowElementInfo {
  selector: string;
  overflowPx: number;
  zIndex: string;
}

export interface TouchTargetIssue {
  selector: string;
  width: number;
  height: number;
}

export interface LayoutStabilityReport {
  viewportWidth: number;
  horizontalOverflowElements: OverflowElementInfo[];
  highZIndexElements: Array<{ selector: string; zIndex: number }>;
  smallTouchTargets: TouchTargetIssue[];
}

export type ColorBlindnessFilter = 'none' | 'protanopia' | 'deuteranopia' | 'tritanopia';

export interface VisualEmulationConfig {
  colorBlindness: ColorBlindnessFilter;
  reduceMotion: boolean;
  printPreview: boolean;
  darkInvert: boolean;
}

export interface DeadClickEvent {
  id: string;
  kind: 'dead-click' | 'rage-click';
  selector: string;
  text: string;
  timestamp: number;
}

export interface SpaLeakSnapshot {
  url: string;
  domNodes: number;
  usedHeapMb: number | null;
  timestamp: number;
}

export interface SwAndCacheInfo {
  swCount: number;
  cacheNames: string[];
}

export interface ApiBurstResult {
  total: number;
  succeeded: number;
  failed: number;
  statusCounts: Record<string, number>;
  minMs: number;
  avgMs: number;
  maxMs: number;
}

export interface ConsentAuditReport {
  url: string;
  totalCookies: number;
  trackingCookiesFound: Array<{ name: string; domain: string; matchedRule: string }>;
  trackingEventsDetected: number;
  compliant: boolean;
}

export interface CapturedNetworkLog {
  id: string;
  url: string;
  method: string;
  status: number;
  durationMs: number;
  mocked: boolean;
  timestamp: number;
  requestHeaders?: Record<string, string>;
  requestBodySnippet?: string;
  responseSnippet?: string;
  errorText?: string;
}

export interface CapturedConsoleLog {
  id: string;
  level: 'error' | 'warn' | 'unhandledrejection';
  message: string;
  source?: string;
  timestamp: number;
}

export interface BugReportContext {
  url: string;
  title: string;
  timestampIso: string;
  userAgent: string;
  viewport: { width: number; height: number };
  consoleErrors: CapturedConsoleLog[];
  failedRequests: CapturedNetworkLog[];
  slowRequests: CapturedNetworkLog[];
  activeMocks: string[];
  flightSteps?: FlightStepEvent[];
}

export interface HubState {
  modules: Record<BuiltInModuleId, ModuleConfig>;
  presets: PresetProfile[];
  activePresetId: string | null;
  apiMocks: ApiMockRule[];
  headerRules: HeaderRule[];
  customRules: CustomToolRule[];
  slowThresholdMs: number;
  /** Attribute page.getByTestId() reads, like Playwright's `testIdAttribute` (default `data-testid`). */
  testIdAttribute: string;
  // Phase 2
  envGroups: EnvGroup[];
  designOverlay: DesignOverlayConfig;
  pseudoL10n: PseudoL10nConfig;
  recordedActions: RecordedAction[];
  qaNotesByDomain: Record<string, QaDomainNotes>;
  // Phase 3
  trackerConfig: TrackerIntegrationConfig;
  openApiSpecText: string;
  spoofConfig: SpoofConfig;
  chaosConfig: ChaosConfig;
  roleSnapshots: RoleSnapshot[];
  snapshots: SnapshotItem[];
  formDrafts: Record<string, FormDraftSnapshot>;
  aiConfig: AiAssistantConfig;
  // Phase 4
  thirdPartyBlockPatterns: string[];
  visualEmulation: VisualEmulationConfig;
  tempEmailAlias: string;
  // Phase 5
  wsMocks: WsMockRule[];
}

// Phase 5 Interfaces
export interface ApiFuzzCaseResult {
  id: string;
  label: string;
  mutatedUrl: string;
  method: string;
  status: number;
  durationMs: number;
  flagged5xx: boolean;
  error?: string;
}

export interface ApiFuzzReport {
  url: string;
  method: string;
  totalCases: number;
  serverErrors: number;
  results: ApiFuzzCaseResult[];
}

export interface SecurityHeaderFinding {
  header: string;
  present: boolean;
  value: string;
  status: 'pass' | 'warn' | 'fail';
  recommendation: string;
}

export interface SecurityHeaderGradeReport {
  url: string;
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  score: number;
  corsWildcardRisk: boolean;
  findings: SecurityHeaderFinding[];
}

export interface GeneratedTestCaseRow {
  id: string;
  field: string;
  caseType: 'positive' | 'boundary' | 'negative';
  title: string;
  inputValue: string;
  expectedOutcome: string;
}

export interface TestMatrixReport {
  url: string;
  cases: GeneratedTestCaseRow[];
  playwrightSnippet: string;
  csvText: string;
}

export interface I18nLocaleIssue {
  kind: 'untranslated-key' | 'template-placeholder' | 'raw-js-value' | 'raw-iso-date';
  selector: string;
  snippet: string;
}

export interface I18nAuditReport {
  url: string;
  issueCount: number;
  issues: I18nLocaleIssue[];
}

export interface WsMockRule {
  id: string;
  name: string;
  enabled: boolean;
  urlPattern: string;
  triggerOnSendContains: string;
  responsePayload: string;
  delayMs: number;
}

export interface KeyboardA11yIssue {
  kind:
    | 'missing-focus-indicator'
    | 'positive-tabindex'
    | 'clickable-non-interactive'
    | 'potential-trap';
  selector: string;
  detail: string;
}

export interface KeyboardA11yReport {
  url: string;
  tabbableCount: number;
  issues: KeyboardA11yIssue[];
}

export interface ErrorTriageGroup {
  fingerprint: string;
  sampleMessage: string;
  count: number;
  party: 'first-party' | 'third-party';
  sourceHint: string;
  latestTimestamp: number;
}

export interface IdbAndBloatReport {
  url: string;
  usageMb: number | null;
  quotaMb: number | null;
  databases: Array<{ name: string; version?: number }>;
  totalCookieHeaderBytes: number;
  bloatedCookies: Array<{ name: string; bytes: number }>;
  exceeds4KbLimit: boolean;
}

export interface ConfigExportBundle {
  schemaVersion: 1;
  app: 'sqa-hub';
  exportedAt: string;
  state: Pick<
    HubState,
    'modules' | 'presets' | 'apiMocks' | 'headerRules' | 'customRules' | 'slowThresholdMs'
  > &
    Partial<
      Pick<
        HubState,
        | 'envGroups'
        | 'qaNotesByDomain'
        | 'spoofConfig'
        | 'chaosConfig'
        | 'thirdPartyBlockPatterns'
        | 'testIdAttribute'
      >
    >;
}

export interface ExternalExtensionInfo {
  id: string;
  name: string;
  version: string;
  enabled: boolean;
  description: string;
  mayDisable: boolean;
}

export type FormFillMode = 'valid' | 'bd' | 'edge';

/** How many elements each generated locator matches on the page (null = not applicable). */
export interface LocatorMatchCounts {
  playwright: number;
  cypress: number;
  css: number;
  xpath: number | null;
}

export interface LocatorResult {
  tagName: string;
  playwright: string;
  cypress: string;
  css: string;
  xpath: string;
  /** CSS selector match count (kept for backward compatibility; see `counts`). */
  matchCount: number;
  counts: LocatorMatchCounts;
  /** True when the element lives inside an open shadow root. */
  inShadowDom: boolean;
  /** Human-readable caveats (shadow DOM, iframe, non-unique fallback). */
  notes: string[];
}

export interface BrokenItem {
  kind: 'image' | 'link';
  url: string;
  text: string;
  status: number | 'broken';
}

export interface A11yIssue {
  kind: 'contrast' | 'missing-alt' | 'unlabeled-input' | 'heading-skip' | 'missing-lang';
  severity: 'error' | 'warning';
  message: string;
  selector: string;
  detail?: string;
}

export interface PageAuditReport {
  url: string;
  brokenItems: BrokenItem[];
  a11yIssues: A11yIssue[];
  focusableCount: number;
  scannedAt: number;
  /** False when Broken Link & Image Scanner is off for this site: no image or link was checked. */
  assetScanEnabled: boolean;
  /** Unique http(s) links on the page. */
  linksFound: number;
  /** Links actually requested: at most MAX_LINKS_PER_SCAN. */
  linksChecked: number;
}
