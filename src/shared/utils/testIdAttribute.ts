/**
 * The attribute that page.getByTestId() reads, like Playwright's `testIdAttribute` option
 * (`use: { testIdAttribute }` in playwright.config, or selectors.setTestIdAttribute()).
 */
export const DEFAULT_TEST_ID_ATTRIBUTE = 'data-testid';

/**
 * Attribute names the hub accepts. The name goes into CSS and XPath selectors unescaped, so it
 * is limited to letters, digits, `_` and `-` (no `:`, spaces, quotes or brackets).
 */
const ATTRIBUTE_NAME = /^[a-z_][a-z0-9_-]*$/;

/** The usable attribute name for `value`, or null when it cannot be used. HTML attribute names are case-insensitive. */
export function parseTestIdAttribute(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const name = value.trim().toLowerCase();
  return ATTRIBUTE_NAME.test(name) ? name : null;
}

/** Like parseTestIdAttribute, but falls back to `data-testid` (for stored or imported state). */
export function normalizeTestIdAttribute(value: unknown): string {
  return parseTestIdAttribute(value) ?? DEFAULT_TEST_ID_ATTRIBUTE;
}
