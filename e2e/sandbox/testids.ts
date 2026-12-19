/** Test-ids that live in e2e/sandbox/index.html (the fake site the extension is tested against). */
export const SANDBOX_TID = {
  apiResult: 'api-result',
  fetchProfileBtn: 'btn-fetch-profile',
  xhrOrdersBtn: 'btn-xhr-orders',
  fetch500Btn: 'btn-fetch-500',
  triggerErrorBtn: 'btn-trigger-error',
  graphqlCallBtn: 'btn-graphql-call',
  sseConnectBtn: 'btn-sse-connect',
  analyticsPushBtn: 'btn-analytics-push',
  readSpoofBtn: 'btn-read-spoof',
  spoofResult: 'spoof-result',
  ccNumberInput: 'cc-number-input',
  ccExpInput: 'cc-exp-input',
  ccCvvInput: 'cc-cvv-input',
  otpCodeInput: 'otp-code-input',
  testMediaBtn: 'btn-test-media',
  mediaResult: 'media-result',
  toggleOverflowBtn: 'btn-toggle-overflow',
  deadClickBtn: 'dead-click-btn',
  setGaCookieBtn: 'btn-set-ga-cookie',
  wsMockTestBtn: 'btn-ws-mock-test',
  wsMockResult: 'ws-mock-result',
  injectP5DefectsBtn: 'btn-inject-p5-defects',
  shadowScrollBox: 'shadow-scroll-box'
} as const;

export const SANDBOX_URL = 'http://127.0.0.1:4173';
/** The same sandbox under a second hostname, for per-site (domain scope) tests. */
export const SANDBOX_URL_OTHER_HOST = 'http://localhost:4173';
