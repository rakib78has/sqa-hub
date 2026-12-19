import type {
  BuiltInModuleId,
  BuiltInModuleMeta,
  EnvGroup,
  HubState,
  ModuleConfig,
  PresetProfile
} from '../types/module';
import { DEFAULT_TEST_ID_ATTRIBUTE } from '../utils/testIdAttribute';

export const BUILT_IN_MODULES: BuiltInModuleMeta[] = [
  {
    id: 'locator-inspector',
    name: 'Smart Locator Inspector',
    description: 'Hover elements for Playwright, Cypress, CSS & XPath selectors with uniqueness check.',
    category: 'Automation',
    surface: 'page',
    defaultEnabled: false,
    phase: 1
  },
  {
    id: 'testid-highlighter',
    name: 'Test-ID Highlighter',
    description: 'Highlights elements with data-testid/data-cy and flags interactive nodes missing IDs.',
    category: 'Automation',
    surface: 'page',
    defaultEnabled: false,
    phase: 1
  },
  {
    id: 'form-autofill',
    name: 'Form & Edge-Case Autofill',
    description: 'Fills forms with Valid, BD Locale, or Negative/Edge-Case boundary payloads.',
    category: 'Test Data',
    surface: 'page',
    defaultEnabled: true,
    phase: 1
  },
  {
    id: 'broken-scanner',
    name: 'Broken Link & Image Scanner',
    description: 'Scans active page images and links for 404 or dead targets.',
    category: 'UI & a11y',
    surface: 'page',
    defaultEnabled: false,
    phase: 1
  },
  {
    id: 'ruler-grid',
    name: 'Ruler & Grid Overlay',
    description: 'Displays viewport dimensions, alignment grid, and element pixel boundaries.',
    category: 'UI & a11y',
    surface: 'page',
    defaultEnabled: false,
    phase: 1
  },
  {
    id: 'a11y-audit',
    name: 'Accessibility (a11y) Audit',
    description: 'Checks WCAG contrast, missing alt/labels, heading gaps, and Tab-Order overlay.',
    category: 'UI & a11y',
    surface: 'page',
    defaultEnabled: false,
    phase: 1
  },
  {
    id: 'api-mocker',
    name: 'API Mock & Interceptor',
    description: 'Intercepts fetch/XHR calls with custom JSON, status codes, and latency delays.',
    category: 'Network & Mock',
    surface: 'devtools',
    defaultEnabled: true,
    phase: 1
  },
  {
    id: 'header-manager',
    name: 'HTTP Header Rules',
    description: 'Injects or strips request/response headers using Manifest V3 Declarative Net Request.',
    category: 'Network & Mock',
    surface: 'background',
    defaultEnabled: true,
    phase: 1
  },
  {
    id: 'devtools-network',
    name: 'DevTools Network & JWT Watch',
    description: 'Monitors failed/slow APIs, enables Request Replay, and decodes JWT tokens.',
    category: 'Network & Mock',
    surface: 'devtools',
    defaultEnabled: true,
    phase: 1
  },
  {
    id: 'bug-collector',
    name: 'Bug Context & Annotator',
    description: 'Captures screenshots with Canvas markup plus automatic console & network logs.',
    category: 'Bug Capture',
    surface: 'background',
    defaultEnabled: true,
    phase: 1
  },
  {
    id: 'custom-scripts',
    name: 'Custom CSS & JS Rules',
    description: 'Run your own domain-scoped CSS rules and user scripts with On/Off toggles.',
    category: 'Hub',
    surface: 'background',
    defaultEnabled: true,
    phase: 1
  },
  {
    id: 'extension-manager',
    name: 'External Extension Switcher',
    description: 'Toggle other installed Chrome/Edge extensions On or Off from one dashboard.',
    category: 'Hub',
    surface: 'background',
    defaultEnabled: true,
    phase: 1
  },
  // Phase 2 Modules
  {
    id: 'env-switcher',
    name: 'Environment Switcher',
    description: 'Switch Dev, Staging, UAT & Prod domains in 1 click while keeping path & query.',
    category: 'Environment',
    surface: 'background',
    defaultEnabled: true,
    phase: 2
  },
  {
    id: 'site-reset',
    name: 'One-Click Site Reset',
    description: 'Clears cookies, storage, cache & IndexedDB for the active origin only and reloads.',
    category: 'Environment',
    surface: 'background',
    defaultEnabled: true,
    phase: 2
  },
  {
    id: 'qr-preview',
    name: 'Mobile Testing QR Code',
    description: 'Generates an offline scannable QR code for testing the active URL on mobile.',
    category: 'Environment',
    surface: 'background',
    defaultEnabled: true,
    phase: 2
  },
  {
    id: 'design-overlay',
    name: 'Design Overlay (Figma Compare)',
    description: 'Overlays mockup images over the page with opacity, X/Y nudges, and blend mode.',
    category: 'UI & a11y',
    surface: 'page',
    defaultEnabled: false,
    phase: 2
  },
  {
    id: 'style-inspector',
    name: 'Font, Color & Spacing Inspector',
    description: 'Hover elements to inspect computed typography, HEX colors, padding, and margin.',
    category: 'UI & a11y',
    surface: 'page',
    defaultEnabled: false,
    phase: 2
  },
  {
    id: 'pseudo-l10n',
    name: 'Text Overflow & RTL Tester',
    description: 'Expands visible text 1.5x with accented characters or toggles RTL layout direction.',
    category: 'UI & a11y',
    surface: 'page',
    defaultEnabled: false,
    phase: 2
  },
  {
    id: 'action-recorder',
    name: 'Mini Action Recorder',
    description: 'Records clicks & inputs on page and exports runnable Playwright or Cypress code.',
    category: 'Automation',
    surface: 'page',
    defaultEnabled: false,
    phase: 2
  },
  {
    id: 'dom-boundary-detector',
    name: 'Shadow DOM & iFrame Detector',
    description: 'Badges nested iframes and open Shadow DOM hosts for automation debugging.',
    category: 'Automation',
    surface: 'page',
    defaultEnabled: false,
    phase: 2
  },
  {
    id: 'secret-scanner',
    name: 'Secret / PII Leak Scanner',
    description: 'Scans page storage, inline scripts & API logs for leaked tokens, keys, and PII.',
    category: 'Security & Perf',
    surface: 'background',
    defaultEnabled: true,
    phase: 2
  },
  {
    id: 'security-audit',
    name: 'Cookie Security & Mixed Content',
    description: 'Audits missing HttpOnly/Secure/SameSite cookie flags, security headers & HTTP leaks.',
    category: 'Security & Perf',
    surface: 'background',
    defaultEnabled: true,
    phase: 2
  },
  {
    id: 'web-vitals',
    name: 'Core Web Vitals Meter',
    description: 'Measures LCP, CLS, INP, TTFB, DOM node count, and asset transfer breakdown.',
    category: 'Security & Perf',
    surface: 'page',
    defaultEnabled: true,
    phase: 2
  },
  {
    id: 'tab-recorder',
    name: 'Tab Video Recorder (.webm)',
    description: 'Records browser tab reproduction video (.webm) alongside bug context.',
    category: 'Bug Capture',
    surface: 'background',
    defaultEnabled: true,
    phase: 2
  },
  {
    id: 'dummy-file-gen',
    name: 'Dummy Upload File Generator',
    description: 'Generates synthetic 1KB/1MB/10MB PNG, PDF, CSV & malformed upload test files.',
    category: 'Test Data',
    surface: 'background',
    defaultEnabled: true,
    phase: 2
  },
  {
    id: 'qa-notes',
    name: 'Exploratory QA Notes & Checklist',
    description: 'Per-domain persistent exploratory testing checklist and Markdown session notes.',
    category: 'Bug Capture',
    surface: 'background',
    defaultEnabled: true,
    phase: 2
  },
  // Phase 3 Modules
  {
    id: 'tracker-sync',
    name: 'Trello / Jira / GitHub / Slack Push',
    description: 'Push bug reports & annotated screenshots directly to Trello cards, Jira, GitHub, or Slack.',
    category: 'Integrations & AI',
    surface: 'background',
    defaultEnabled: true,
    phase: 3
  },
  {
    id: 'openapi-validator',
    name: 'OpenAPI Contract Validator',
    description: 'Validates live API responses against uploaded OpenAPI/Swagger schemas.',
    category: 'Network & Mock',
    surface: 'devtools',
    defaultEnabled: true,
    phase: 3
  },
  {
    id: 'ws-inspector',
    name: 'WebSocket & SSE Inspector',
    description: 'Monitors live WebSocket frames & SSE events and sends manual WS frames.',
    category: 'Network & Mock',
    surface: 'devtools',
    defaultEnabled: true,
    phase: 3
  },
  {
    id: 'graphql-inspector',
    name: 'GraphQL Operation Inspector',
    description: 'Groups GraphQL requests by operation name with variables & errors viewer.',
    category: 'Network & Mock',
    surface: 'devtools',
    defaultEnabled: true,
    phase: 3
  },
  {
    id: 'env-spoofer',
    name: 'Date / Timezone & Geo Spoofer',
    description: 'Overrides browser Date/Time and Geolocation coordinates for time/location QA.',
    category: 'Environment',
    surface: 'page',
    defaultEnabled: false,
    phase: 3
  },
  {
    id: 'chaos-mode',
    name: 'Chaos / Flaky Network Mode',
    description: 'Injects configurable error rates, 503 responses, or offline/latency chaos.',
    category: 'Network & Mock',
    surface: 'page',
    defaultEnabled: false,
    phase: 3
  },
  {
    id: 'role-switcher',
    name: 'Multi-Role Session Switcher',
    description: 'Save & swap Admin/Seller/Customer storage & cookie snapshots in 1 click.',
    category: 'Environment',
    surface: 'background',
    defaultEnabled: true,
    phase: 3
  },
  {
    id: 'analytics-inspector',
    name: 'GA4 / DataLayer / Pixel Debugger',
    description: 'Captures real-time dataLayer, gtag GA4, and Meta Pixel tracking payloads.',
    category: 'Security & Perf',
    surface: 'devtools',
    defaultEnabled: true,
    phase: 3
  },
  {
    id: 'seo-auditor',
    name: 'SEO & OG Share Preview Auditor',
    description: 'Checks noindex, canonical, meta tags, and Facebook/WhatsApp OG link previews.',
    category: 'UI & a11y',
    surface: 'page',
    defaultEnabled: true,
    phase: 3
  },
  {
    id: 'snapshot-diff',
    name: 'API / DOM Snapshot Diff',
    description: 'Side-by-side line diff comparing API payloads or DOM snapshots across builds.',
    category: 'Bug Capture',
    surface: 'background',
    defaultEnabled: true,
    phase: 3
  },
  {
    id: 'form-draft-saver',
    name: 'Multi-Step Form Draft Saver',
    description: 'Saves and restores complex form inputs across reloads per URL path.',
    category: 'Test Data',
    surface: 'page',
    defaultEnabled: true,
    phase: 3
  },
  {
    id: 'ai-assistant',
    name: 'AI Bug Polisher & BDD Suggester',
    description: 'Polishes bug reports & generates Gherkin edge-case tests locally or via BYOK API.',
    category: 'Integrations & AI',
    surface: 'background',
    defaultEnabled: true,
    phase: 3
  },
  // Phase 4 Modules
  {
    id: 'command-palette',
    name: 'Command Palette & Hotkeys',
    description: 'Ctrl+Shift+K fuzzy command launcher and Alt+Shift+Q/S browser hotkeys.',
    category: 'Hub',
    surface: 'background',
    defaultEnabled: true,
    phase: 4
  },
  {
    id: 'sandbox-cards',
    name: 'Sandbox Payment Card Vault',
    description: 'Stripe, Visa, 3DS & SSLCommerz test cards with 1-click copy and checkout autofill.',
    category: 'Test Data',
    surface: 'page',
    defaultEnabled: true,
    phase: 4
  },
  {
    id: 'temp-inbox-otp',
    name: 'Temp Email & OTP Extractor',
    description: 'Disposable test email alias generator plus instant 4-8 digit OTP extractor & paster.',
    category: 'Test Data',
    surface: 'page',
    defaultEnabled: true,
    phase: 4
  },
  {
    id: 'flight-recorder',
    name: 'Flight Recorder (Auto Repro Steps)',
    description: 'Rolling 30s timeline of clicks & masked inputs embedded automatically in bug reports.',
    category: 'Bug Capture',
    surface: 'page',
    defaultEnabled: true,
    phase: 4
  },
  {
    id: 'pom-generator',
    name: 'Page Object Model (POM) Generator',
    description: 'Generates Playwright, Cypress & Selenium Page Objects and warns on flaky selectors.',
    category: 'Automation',
    surface: 'page',
    defaultEnabled: true,
    phase: 4
  },
  {
    id: 'csv-form-runner',
    name: 'CSV Bulk Data-Driven Runner',
    description: 'Runs CSV rows sequentially across page forms and logs validation outcomes.',
    category: 'Automation',
    surface: 'page',
    defaultEnabled: true,
    phase: 4
  },
  {
    id: 'har-exporter',
    name: 'One-Click HAR 1.2 Exporter',
    description: 'Exports captured session network logs as standard .har archive for bug tickets.',
    category: 'Bug Capture',
    surface: 'devtools',
    defaultEnabled: true,
    phase: 4
  },
  {
    id: 'overflow-zindex-finder',
    name: 'Overflow-X & Z-Index Finder',
    description: 'Pinpoints horizontal scroll overflow offenders and overlapping z-index stacks.',
    category: 'UI & a11y',
    surface: 'page',
    defaultEnabled: false,
    phase: 4
  },
  {
    id: 'dead-click-detector',
    name: 'Dead & Rage Click Detector',
    description: 'Detects buttons/links with zero DOM or network reaction and rapid rage clicks.',
    category: 'UI & a11y',
    surface: 'page',
    defaultEnabled: false,
    phase: 4
  },
  {
    id: 'third-party-blocker',
    name: '3rd-Party Script & Bloat Blocker',
    description: 'Blocks analytics, ads, and chat widgets via DNR to isolate core app bugs.',
    category: 'Network & Mock',
    surface: 'background',
    defaultEnabled: false,
    phase: 4
  },
  {
    id: 'spa-leak-watcher',
    name: 'SPA Memory & DOM Leak Watcher',
    description: 'Tracks DOM node count and JS heap growth across SPA navigation snapshots.',
    category: 'Security & Perf',
    surface: 'page',
    defaultEnabled: true,
    phase: 4
  },
  {
    id: 'sw-cache-buster',
    name: 'Service Worker & Cache Buster',
    description: 'Lists and unregisters Service Workers + CacheStorage and forces a clean reload.',
    category: 'Environment',
    surface: 'page',
    defaultEnabled: true,
    phase: 4
  },
  {
    id: 'media-mocker',
    name: 'Fake Webcam / Mic Media Mock',
    description: 'Injects synthetic Canvas video & silent mic streams into getUserMedia for KYC QA.',
    category: 'Environment',
    surface: 'page',
    defaultEnabled: false,
    phase: 4
  },
  {
    id: 'visual-emulation',
    name: 'Color-Blindness & Touch Target Audit',
    description: 'Previews Protanopia/Deuteranopia/Tritanopia, print/dark/motion modes & 44px touch targets.',
    category: 'UI & a11y',
    surface: 'page',
    defaultEnabled: false,
    phase: 4
  },
  {
    id: 'api-burst-tester',
    name: 'API Concurrency / Burst Tester',
    description: 'Fires N parallel or rapid requests to catch race conditions & double-submit bugs.',
    category: 'Network & Mock',
    surface: 'devtools',
    defaultEnabled: true,
    phase: 4
  },
  {
    id: 'cookie-consent-verifier',
    name: 'GDPR Cookie Consent Verifier',
    description: 'Verifies whether tracking cookies or analytics pixels still fire after Reject All.',
    category: 'Security & Perf',
    surface: 'background',
    defaultEnabled: true,
    phase: 4
  },
  {
    id: 'qa-micro-toolbox',
    name: 'Built-in QA Micro-Toolbox',
    description: 'JSON formatter, Epoch ↔ BDT/UTC converter, Base64, UUID/SHA-256 & Regex tester.',
    category: 'Hub',
    surface: 'background',
    defaultEnabled: true,
    phase: 4
  },
  // Phase 5 Modules
  {
    id: 'api-fuzzer',
    name: 'API Fuzz & Negative Payload Tester',
    description: 'Mutates query params and JSON payloads with boundaries/nulls/XSS to catch 5xx crashes.',
    category: 'Network & Mock',
    surface: 'devtools',
    defaultEnabled: true,
    phase: 5
  },
  {
    id: 'jwt-tamper',
    name: 'JWT Tamper & IDOR Replay',
    description: 'Edits decoded JWT claims (role/exp/alg) and replays API calls to test Broken Access Control.',
    category: 'Security & Perf',
    surface: 'devtools',
    defaultEnabled: true,
    phase: 5
  },
  {
    id: 'security-header-grader',
    name: 'Security Header & CORS Grader',
    description: 'Grades CSP, HSTS, X-Frame-Options, Referrer-Policy & wildcard CORS posture (A–F).',
    category: 'Security & Perf',
    surface: 'background',
    defaultEnabled: true,
    phase: 5
  },
  {
    id: 'visual-regression-diff',
    name: 'Visual Baseline Pixel-Diff',
    description: 'Compares Before vs After tab screenshots pixel-by-pixel via offline HTML5 Canvas.',
    category: 'UI & a11y',
    surface: 'page',
    defaultEnabled: true,
    phase: 5
  },
  {
    id: 'test-matrix-gen',
    name: 'Auto Test Matrix & expect() Gen',
    description: 'Generates Positive/Boundary/Negative CSV test cases and Playwright expect() assertions.',
    category: 'Test Data',
    surface: 'page',
    defaultEnabled: true,
    phase: 5
  },
  {
    id: 'i18n-locale-auditor',
    name: 'i18n Key & Locale Auditor',
    description: 'Detects untranslated translation keys, {{vars}}, NaN, undefined & unformatted ISO dates.',
    category: 'UI & a11y',
    surface: 'page',
    defaultEnabled: false,
    phase: 5
  },
  {
    id: 'ws-mocker',
    name: 'WebSocket / SSE Auto-Responder',
    description: 'Simulates server-push WebSocket & EventSource frames locally without touching backend.',
    category: 'Network & Mock',
    surface: 'page',
    defaultEnabled: false,
    phase: 5
  },
  {
    id: 'keyboard-a11y-runner',
    name: 'Keyboard Focus-Trap & Ring Audit',
    description: 'Scans tabbable controls for invisible focus rings, positive tabIndex & focus traps.',
    category: 'UI & a11y',
    surface: 'page',
    defaultEnabled: false,
    phase: 5
  },
  {
    id: 'error-triage-pro',
    name: 'Console Error Grouping & Triage',
    description: 'Deduplicates console errors by fingerprint and separates 1st-party vs 3rd-party stacks.',
    category: 'Bug Capture',
    surface: 'devtools',
    defaultEnabled: true,
    phase: 5
  },
  {
    id: 'idb-bloat-inspector',
    name: 'IndexedDB & Cookie Bloat Audit',
    description: 'Inspects IndexedDB databases, storage quota and flags >4KB HTTP 431 cookie headers.',
    category: 'Security & Perf',
    surface: 'page',
    defaultEnabled: true,
    phase: 5
  }
];

export const DEFAULT_ENV_GROUPS: EnvGroup[] = [
  {
    id: 'default-app',
    name: 'Sample App Environments',
    targets: [
      { id: 'env-local', label: 'Local', baseUrl: 'http://127.0.0.1:4173' },
      { id: 'env-dev', label: 'Dev', baseUrl: 'https://dev.example.com' },
      { id: 'env-staging', label: 'Staging', baseUrl: 'https://staging.example.com' },
      { id: 'env-prod', label: 'Prod', baseUrl: 'https://example.com' }
    ]
  }
];

export const DEFAULT_PRESETS: PresetProfile[] = [
  {
    id: 'api-mode',
    name: 'API Mode',
    description: 'Focus on API mocking, headers, GraphQL/WS/OpenAPI, burst tests & bug capture.',
    moduleIds: [
      'api-mocker',
      'header-manager',
      'devtools-network',
      'openapi-validator',
      'ws-inspector',
      'graphql-inspector',
      'api-burst-tester',
      'har-exporter',
      'bug-collector'
    ]
  },
  {
    id: 'ui-mode',
    name: 'UI & a11y',
    description: 'Visual grid, style/overflow/z-index, dead clicks, emulation, SEO, broken assets & a11y.',
    moduleIds: [
      'broken-scanner',
      'ruler-grid',
      'a11y-audit',
      'style-inspector',
      'overflow-zindex-finder',
      'dead-click-detector',
      'visual-emulation',
      'seo-auditor',
      'bug-collector'
    ]
  },
  {
    id: 'automation-mode',
    name: 'Automation',
    description: 'Smart Locator, Test-ID Highlighter, POM Generator, CSV Runner & Form Autofill.',
    moduleIds: [
      'locator-inspector',
      'testid-highlighter',
      'dom-boundary-detector',
      'pom-generator',
      'csv-form-runner',
      'form-autofill'
    ]
  }
];

export function createDefaultModulesState(): Record<BuiltInModuleId, ModuleConfig> {
  const result = {} as Record<BuiltInModuleId, ModuleConfig>;
  for (const mod of BUILT_IN_MODULES) {
    result[mod.id] = {
      enabled: mod.defaultEnabled,
      scope: 'global',
      allowedDomains: []
    };
  }
  return result;
}

export const DEFAULT_HUB_STATE: HubState = {
  modules: createDefaultModulesState(),
  presets: DEFAULT_PRESETS,
  activePresetId: null,
  apiMocks: [],
  headerRules: [],
  customRules: [],
  slowThresholdMs: 1500,
  testIdAttribute: DEFAULT_TEST_ID_ATTRIBUTE,
  envGroups: DEFAULT_ENV_GROUPS,
  designOverlay: {
    imageDataUrl: '',
    opacity: 0.45,
    offsetX: 0,
    offsetY: 0,
    blendMode: 'normal',
    locked: false
  },
  pseudoL10n: {
    expandText: false,
    rtl: false
  },
  recordedActions: [],
  qaNotesByDomain: {},
  trackerConfig: {
    trello: {
      apiBaseUrl: 'https://api.trello.com',
      apiKey: '',
      token: '',
      listId: ''
    },
    jira: {
      baseUrl: '',
      email: '',
      apiToken: '',
      projectKey: '',
      issueType: 'Bug'
    },
    github: {
      apiBaseUrl: 'https://api.github.com',
      owner: '',
      repo: '',
      token: ''
    },
    slack: {
      webhookUrl: ''
    }
  },
  openApiSpecText: '',
  spoofConfig: {
    fixedDateIso: '',
    timezone: '',
    geoEnabled: false,
    latitude: 23.8103,
    longitude: 90.4125
  },
  chaosConfig: {
    failureRatePct: 50,
    errorStatus: 503,
    minDelayMs: 200,
    maxDelayMs: 1200,
    offlineMode: false,
    urlFilter: '/api/'
  },
  roleSnapshots: [],
  snapshots: [],
  formDrafts: {},
  aiConfig: {
    provider: 'local-heuristic',
    endpointUrl: '',
    apiKey: '',
    model: 'gpt-4o-mini'
  },
  thirdPartyBlockPatterns: [
    '*google-analytics.com*',
    '*googletagmanager.com*',
    '*doubleclick.net*',
    '*hotjar.com*',
    '*intercom.io*'
  ],
  visualEmulation: {
    colorBlindness: 'none',
    reduceMotion: false,
    printPreview: false,
    darkInvert: false
  },
  tempEmailAlias: 'sqa.tester@mail.tm',
  wsMocks: []
};

export function isModuleActiveForHost(
  config: ModuleConfig | undefined,
  hostname: string
): boolean {
  if (!config || !config.enabled) return false;
  if (config.scope === 'global') return true;
  const normalizedHost = hostname.toLowerCase();
  return config.allowedDomains.some((d) => {
    const clean = d.trim().toLowerCase();
    return clean.length > 0 && (normalizedHost === clean || normalizedHost.endsWith(`.${clean}`));
  });
}
