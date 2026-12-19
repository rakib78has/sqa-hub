export type SideTab =
  | 'tools'
  | 'env'
  | 'visual-auto'
  | 'security-qa'
  | 'phase3-qa'
  | 'phase4-data-auto'
  | 'phase4-layout-toolbox'
  | 'phase5-qa'
  | 'integrations'
  | 'modules'
  | 'custom'
  | 'extensions'
  | 'sync';

export type AutofillMode = 'valid' | 'bd' | 'edge';
export type PomFramework = 'playwright' | 'cypress' | 'selenium';
export type ToolboxTab = 'json' | 'epoch' | 'base64' | 'uuid' | 'regex';

export const sidepanelTid = {
  /** Shell: tabs + header */
  tab: (tab: SideTab) => `sidepanel-tab-${tab}`,
  headerScanBtn: 'sidepanel-header-scan-btn',
  /** Quick module toggles rendered by sidepanel (`sp-toggle-<moduleId>`) */
  moduleToggle: (moduleId: string) => `sp-toggle-${moduleId}`,

  /** Tools tab */
  tools: {
    autofillBtn: (mode: AutofillMode) => `autofill-${mode}-btn`,
    /** Shown while Form & Edge-Case Autofill is off for the tab's site. */
    autofillOffNote: 'autofill-off-note',
    /** Shown while Broken Link & Image Scanner is off for the tab's site. */
    assetScanOffNote: 'asset-scan-off-note',
    /** "Checked N of M links" under the scan results. */
    auditLinkCoverage: 'audit-link-coverage',
    auditResultsBox: 'audit-results-box',
    auditBrokenCount: 'audit-broken-count',
    auditA11yCount: 'audit-a11y-count',
    testIdAttributeInput: 'testid-attribute-input',
    testIdAttributeError: 'testid-attribute-error'
  },

  /** Env tab (Phase2EnvAndQrPanel) */
  env: {
    qrContainer: 'qr-svg-container',
    labelInput: 'env-label-input',
    urlInput: 'env-url-input',
    addBtn: 'env-add-btn',
    switchBtn: (label: string) => `env-switch-btn-${label.toLowerCase()}`,
    siteResetBtn: 'site-reset-btn'
  },

  /** Visual & Automation tab (Phase2VisualAndAutoPanel) */
  visualAuto: {
    pseudoExpandBtn: 'pseudo-expand-btn',
    pseudoRtlBtn: 'pseudo-rtl-btn',
    scanBoundariesBtn: 'scan-boundaries-btn',
    boundaryScanResult: 'boundary-scan-result',
    recordedCodePreview: 'recorded-code-preview'
  },

  /** Security & QA tab (Phase2SecurityPerfNotesPanel) */
  securityQa: {
    runSecurityAuditBtn: 'run-security-audit-btn',
    securityAuditResults: 'security-audit-results',
    secretsCount: 'sec-secrets-count',
    measureVitalsBtn: 'measure-vitals-btn',
    webVitalsResults: 'web-vitals-results',
    dummyFile: (kind: string) => `dummy-file-${kind}`,
    checklistInput: 'qa-checklist-input',
    checklistAddBtn: 'qa-checklist-add-btn',
    checklistItem: 'qa-checklist-item',
    notesTextarea: 'qa-notes-textarea',
    notesExportBtn: 'qa-notes-export-btn'
  },

  /** Phase 3 QA tab (Phase3SidePanelTabs) */
  phase3: {
    runSeoAuditBtn: 'run-seo-audit-btn',
    seoNoindexAlert: 'seo-noindex-alert',
    roleNameInput: 'role-name-input',
    roleSaveBtn: 'role-save-btn',
    roleRow: (name: string) => `role-row-${name}`,
    roleApply: (name: string) => `role-apply-${name}`,
    formDraftSaveBtn: 'form-draft-save-btn',
    formDraftRestoreBtn: 'form-draft-restore-btn',
    diffLeft: 'diff-left-textarea',
    diffRight: 'diff-right-textarea',
    diffOutput: 'snapshot-diff-output'
  },

  /** Integrations tab (Phase3SidePanelTabs) */
  integrations: {
    trelloBaseUrlInput: 'trello-baseurl-input',
    trelloKeyInput: 'trello-key-input',
    trelloTokenInput: 'trello-token-input',
    trelloListIdInput: 'trello-listid-input',
    aiSuggestBddBtn: 'ai-suggest-bdd-btn',
    aiBddOutput: 'ai-bdd-output'
  },

  /** Phase 4 tabs (Phase4SidePanelTabs): toggles use `toggle-<moduleId>` */
  phase4Toggle: (moduleId: string) => `toggle-${moduleId}`,

  phase4Data: {
    sandboxCardSelect: 'sandbox-card-select',
    sandboxAutofillBtn: 'sandbox-autofill-btn',
    tempEmailGenerateBtn: 'temp-email-generate-btn',
    tempEmailAliasInput: 'temp-email-alias-input',
    otpMessageInput: 'otp-message-input',
    otpPasteBtn: 'otp-paste-btn',
    pomFramework: (fw: PomFramework) => `pom-fw-${fw}`,
    pomGenerateBtn: 'pom-generate-btn',
    pomCodeOutput: 'pom-code-output',
    csvDatasetInput: 'csv-dataset-input',
    csvRunNextBtn: 'csv-run-next-btn',
    flightRefreshBtn: 'flight-refresh-btn',
    flightStepItem: 'flight-step-item'
  },

  phase4Layout: {
    layoutScanBtn: 'layout-scan-btn',
    overflowCountBadge: 'overflow-count-badge',
    colorblindSelect: 'visual-colorblind-select',
    reduceMotionCheckbox: 'visual-reduce-motion',
    deadClickRefreshBtn: 'dead-click-refresh-btn',
    deadClickItem: 'dead-click-item',
    blockerPatternInput: 'blocker-pattern-input',
    blockerAddBtn: 'blocker-add-btn',
    spaSnapshotBtn: 'spa-snapshot-btn',
    spaLeakOutput: 'spa-leak-output',
    swInspectBtn: 'sw-inspect-btn',
    swCacheStatus: 'sw-cache-status',
    consentAuditBtn: 'consent-audit-btn',
    consentAuditBadge: 'consent-audit-badge',
    consentAuditResult: 'consent-audit-result',
    toolboxTab: (tab: ToolboxTab) => `toolbox-tab-${tab}`,
    toolboxJsonInput: 'toolbox-json-input',
    toolboxJsonBtn: 'toolbox-json-btn',
    toolboxJsonOutput: 'toolbox-json-output',
    toolboxEpochInput: 'toolbox-epoch-input',
    toolboxEpochOutput: 'toolbox-epoch-output',
    toolboxB64Input: 'toolbox-b64-input',
    toolboxB64EncodeBtn: 'toolbox-b64-encode-btn',
    toolboxB64Output: 'toolbox-b64-output',
    toolboxUuidBtn: 'toolbox-uuid-btn',
    toolboxUuidOutput: 'toolbox-uuid-output',
    toolboxShaInput: 'toolbox-sha-input',
    toolboxShaBtn: 'toolbox-sha-btn',
    toolboxShaOutput: 'toolbox-sha-output',
    toolboxRegexBtn: 'toolbox-regex-btn',
    toolboxRegexOutput: 'toolbox-regex-output'
  },

  /** Phase 5 QA tab (Phase5SidePanelTabs) */
  phase5: {
    pixeldiffBaselineBtn: 'pixeldiff-baseline-btn',
    pixeldiffBaselineImg: 'pixeldiff-baseline-img',
    pixeldiffCompareBtn: 'pixeldiff-compare-btn',
    pixeldiffCanvas: 'pixeldiff-canvas',
    pixeldiffSummary: 'pixeldiff-summary',
    matrixGenerateBtn: 'matrix-generate-btn',
    matrixCaseRow: 'matrix-case-row',
    matrixPlaywrightOutput: 'matrix-playwright-output',
    i18nScanBtn: 'i18n-scan-btn',
    i18nIssueItem: 'i18n-issue-item',
    kbAuditBtn: 'kb-audit-btn',
    kbIssueItem: 'kb-issue-item',
    secGradeBtn: 'sec-grade-btn',
    secGradeBadge: 'sec-grade-badge',
    idbAuditBtn: 'idb-audit-btn',
    idbBloatResult: 'idb-bloat-result'
  },

  /** Custom rules tab */
  custom: {
    nameInput: 'custom-rule-name-input',
    typeSelect: 'custom-rule-type-select',
    matchesInput: 'custom-rule-matches-input',
    codeInput: 'custom-rule-code-input',
    saveBtn: 'custom-rule-save-btn',
    row: (name: string) => `custom-rule-row-${name}`,
    toggle: (name: string) => `custom-rule-toggle-${name}`
  },

  /** Sync tab */
  sync: {
    exportCopyBtn: 'export-copy-btn',
    importTextarea: 'import-json-textarea',
    importApplyBtn: 'import-apply-btn'
  }
} as const;
