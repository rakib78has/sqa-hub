/**
 * Attributes the content script stamps on its shadow-DOM overlay nodes.
 * These are not `data-testid` (the overlay lives on third-party pages), but e2e
 * asserts on them, so they share the same single-source-of-truth rule.
 */
export const OVERLAY_HOST_ID = 'sqa-hub-shadow-root';

export const overlayAttr = {
  locatorCard: 'data-sqa-locator-card',
  locatorUnique: 'data-sqa-locator-unique',
  locatorFooter: 'data-sqa-locator-footer',
  locatorUnlock: 'data-sqa-locator-unlock',
  /** `data-sqa-loc-<kind>` where kind is the lower-cased locator label (playwright, css, ...) */
  locatorText: (kind: string) => `data-sqa-loc-${kind.toLowerCase()}`,
  testIdLayer: 'data-sqa-testid-layer',
  testIdBadge: 'data-sqa-testid-badge',
  rulerGrid: 'data-sqa-ruler-grid',
  viewportBadge: 'data-sqa-viewport-badge',
  tabOrder: 'data-sqa-tab-order',
  styleCard: 'data-sqa-style-card',
  recorderBadge: 'data-sqa-recorder-badge',
  boundaryBadge: 'data-sqa-boundary-badge',
  deadClickBadge: 'data-sqa-dead-click-badge',
  overflowLayer: 'data-sqa-overflow-layer',
  visualEmuStyle: 'data-sqa-visual-emu'
} as const;

export const COLORBLIND_FILTER_ID = 'sqa-hub-cb-filter';
