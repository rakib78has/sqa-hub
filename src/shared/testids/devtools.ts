export type DevToolsSubTab =
  | 'network'
  | 'mocks'
  | 'replay'
  | 'storage'
  | 'console'
  | 'realtime'
  | 'contracts'
  | 'chaos'
  | 'security-fuzz'
  | 'ws-mock'
  | 'error-triage';

export const devtoolsTid = {
  tab: (tab: DevToolsSubTab) => `dt-tab-${tab}`,
  /** DevTools module toggles (`dt-toggle-<id>`) */
  moduleToggle: (id: string) => `dt-toggle-${id}`,
  exportHarBtn: 'dt-export-har-btn',

  mocks: {
    nameInput: 'mock-name-input',
    methodSelect: 'mock-method-select',
    urlInput: 'mock-url-input',
    statusInput: 'mock-status-input',
    delayInput: 'mock-delay-input',
    bodyInput: 'mock-body-input',
    saveBtn: 'mock-save-btn',
    row: (name: string) => `mock-row-${name}`,
    toggle: (name: string) => `mock-toggle-${name}`
  },

  replay: {
    methodSelect: 'replay-method-select',
    urlInput: 'replay-url-input',
    sendBtn: 'replay-send-btn',
    statusBadge: 'replay-status-badge',
    responseBody: 'replay-response-body',
    burstCountInput: 'burst-count-input',
    burstConcurrencyInput: 'burst-concurrency-input',
    burstRunBtn: 'burst-run-btn',
    burstResultBox: 'burst-result-box'
  },

  storage: {
    jwtInput: 'jwt-input',
    jwtDecodedOutput: 'jwt-decoded-output'
  },

  /** Phase3DevToolsTabs */
  contracts: {
    openapiSpecTextarea: 'openapi-spec-textarea',
    openapiValidateBtn: 'openapi-validate-btn',
    openapiResultRow: 'openapi-result-row',
    graphqlOpRow: 'graphql-op-row'
  },
  realtime: {
    wsEventRow: 'ws-event-row',
    analyticsEventRow: 'analytics-event-row'
  },
  chaos: {
    rateInput: 'chaos-rate-input',
    statusInput: 'chaos-status-input',
    spoofDateInput: 'spoof-date-input',
    spoofTzInput: 'spoof-tz-input',
    spoofGeoCheckbox: 'spoof-geo-checkbox'
  },

  /** Phase5DevToolsTabs */
  securityFuzz: {
    urlInput: 'fuzz-url-input',
    runBtn: 'fuzz-run-btn',
    crashCount: 'fuzz-5xx-count',
    caseRow: 'fuzz-case-row',
    jwtPatchInput: 'jwt-patch-input',
    jwtForgeBtn: 'jwt-forge-btn',
    jwtTamperedOutput: 'jwt-tampered-output',
    jwtReplayBtn: 'jwt-replay-btn',
    jwtReplayStatus: 'jwt-replay-status'
  },
  wsMock: {
    urlInput: 'wsmock-url-input',
    triggerInput: 'wsmock-trigger-input',
    replyInput: 'wsmock-reply-input',
    saveBtn: 'wsmock-save-btn',
    row: (urlPattern: string) => `wsmock-row-${urlPattern || 'all'}`
  },
  errorTriage: {
    groupRow: 'triage-group-row'
  }
} as const;
