import type { LocatorMatchCounts, LocatorResult } from '../types/module';
import { OVERLAY_HOST_ID } from '../testids/overlay';
import {
  createTextMatcher,
  elementMatchesText,
  elementText,
  getAccessibleName,
  getAriaRole,
  getElementLabels,
  isElementHiddenForAria,
  parentElementOrShadowHost,
  withAriaCaches
} from './playwrightAria';
import { DEFAULT_TEST_ID_ATTRIBUTE, normalizeTestIdAttribute } from './testIdAttribute';

/**
 * Builds Playwright / Cypress / CSS / XPath locators for an element and counts how many
 * elements each one really matches.
 *
 * getByRole / getByText / getByLabel use Playwright's own role, accessible-name and text rules
 * (ported in ./playwrightAria), and CSS is evaluated the way Playwright does it (open shadow
 * roots pierced, `>` crossing from a shadow root to its host). A locator is reported as unique
 * only when its single match is the inspected element itself.
 */

/** Where a selector is evaluated: the document, or the open shadow root an element lives in. */
type QueryRoot = Document | ShadowRoot;

// ─────────────────────────────────────────────────────────────────────────────
// Test id attribute (Playwright's `testIdAttribute`)
// ─────────────────────────────────────────────────────────────────────────────

let testIdAttribute = DEFAULT_TEST_ID_ATTRIBUTE;

/**
 * Sets the attribute getByTestId() reads, like Playwright's selectors.setTestIdAttribute().
 * An unusable name falls back to `data-testid`.
 */
export function setTestIdAttribute(name: string): void {
  testIdAttribute = normalizeTestIdAttribute(name);
}

export function getTestIdAttribute(): string {
  return testIdAttribute;
}

/** The configured test id attribute first, then the given ones, without repeats. */
function withTestIdAttribute(others: string[]): string[] {
  return Array.from(new Set([testIdAttribute, ...others]));
}

// ─────────────────────────────────────────────────────────────────────────────
// String literal helpers (generated code must be valid and injection-safe)
// ─────────────────────────────────────────────────────────────────────────────

const JS_ESCAPES: Record<string, string> = {
  '\\': '\\\\',
  "'": "\\'",
  '\n': '\\n',
  '\r': '\\r',
  '\t': '\\t',
  '\u2028': '\\u2028',
  '\u2029': '\\u2029'
};

/** Single-quoted JavaScript string literal. Every page-controlled value goes through this. */
export function jsString(value: string): string {
  const body = value.replace(/[\\'\n\r\t\u2028\u2029\u0000-\u001f\u007f]/g, (c) =>
    JS_ESCAPES[c] ?? `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`
  );
  return `'${body}'`;
}

/** Double-quoted CSS string (for attribute selectors). */
function cssString(value: string): string {
  const body = value.replace(/[\\"\u0000-\u001f\u007f]/g, (c) =>
    c === '\\' || c === '"' ? `\\${c}` : `\\${c.charCodeAt(0).toString(16)} `
  );
  return `"${body}"`;
}

function cssAttr(name: string, value: string): string {
  return `[${name}=${cssString(value)}]`;
}

function escapeCssIdent(ident: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(ident);
  }
  return ident.replace(/[^a-zA-Z0-9_-]/g, '\\$&').replace(/^(\d)/, '\\3$1 ');
}

/** XPath 1.0 has no escape sequences: pick a quote that is absent, else use concat(). */
export function xpathLiteral(value: string): string {
  if (!value.includes('"')) return `"${value}"`;
  if (!value.includes("'")) return `'${value}'`;
  return `concat(${value
    .split('"')
    .map((part) => `"${part}"`)
    .join(`, '"', `)})`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Tree helpers
// ─────────────────────────────────────────────────────────────────────────────

function isShadowRoot(node: Node | null | undefined): node is ShadowRoot {
  return !!node && typeof ShadowRoot !== 'undefined' && node instanceof ShadowRoot;
}

function queryRootOf(el: Element, doc: Document): QueryRoot {
  const root = el.getRootNode();
  return isShadowRoot(root) ? root : doc;
}

/** Shadow hosts from the outermost to the innermost one containing `el` (empty in light DOM). */
function shadowHostChain(el: Element): Element[] {
  const hosts: Element[] = [];
  let root = el.getRootNode();
  while (isShadowRoot(root)) {
    hosts.unshift(root.host);
    root = root.host.getRootNode();
  }
  return hosts;
}

/** Whether `node` is `scope` or inside it, crossing shadow boundaries. */
function composedContains(scope: Element, node: Element): boolean {
  for (let cur: Element | undefined = node; cur; cur = parentElementOrShadowHost(cur)) {
    if (cur === scope) return true;
  }
  return false;
}

function countCssIn(root: ParentNode, selector: string): number {
  try {
    return root.querySelectorAll(selector).length;
  } catch {
    return 0;
  }
}

export function countCssMatches(root: QueryRoot, selector: string): number {
  return countCssIn(root, selector);
}

export function countXPathMatches(doc: Document, xpath: string): number {
  try {
    return doc.evaluate(xpath, doc, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null).snapshotLength;
  } catch {
    return 0;
  }
}

function xpathResolvesTo(doc: Document, xpath: string, el: Element): boolean {
  try {
    const snap = doc.evaluate(xpath, doc, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
    return snap.snapshotLength === 1 && snap.snapshotItem(0) === el;
  } catch {
    return false;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Per-call context: the page's elements, collected once
// ─────────────────────────────────────────────────────────────────────────────

class Ctx {
  private _roots: QueryRoot[] | null = null;
  private _all: Element[] | null = null;

  constructor(readonly doc: Document) {}

  /** Document plus every open shadow root, except SQA Hub's own overlay (not part of the page). */
  get roots(): QueryRoot[] {
    if (!this._roots) {
      const roots: QueryRoot[] = [this.doc];
      for (let i = 0; i < roots.length; i++) {
        for (const el of Array.from(roots[i].querySelectorAll('*'))) {
          if (el.shadowRoot && el.id !== OVERLAY_HOST_ID) roots.push(el.shadowRoot);
        }
      }
      this._roots = roots;
    }
    return this._roots;
  }

  /** Every element Playwright can see (light DOM + open shadow DOM). */
  get all(): Element[] {
    if (!this._all) {
      const out: Element[] = [];
      for (const root of this.roots) out.push(...Array.from(root.querySelectorAll('*')));
      this._all = out.filter((e) => e.id !== OVERLAY_HOST_ID);
    }
    return this._all;
  }

  /** deepQuery results per scope and selector: the page does not change during one call. */
  private readonly queries = new Map<Element | undefined, Map<string, readonly Element[]>>();
  private readonly matchSets = new Map<Element | undefined, Map<string, Set<Element>>>();

  /**
   * Native query in every root (inside `scope` if given), like Playwright's _queryCSS. Cached:
   * callers must not change the returned array.
   */
  deepQuery(selector: string, scope?: Element): readonly Element[] {
    let byScope = this.queries.get(scope);
    if (!byScope) this.queries.set(scope, (byScope = new Map()));
    let result = byScope.get(selector);
    if (!result) {
      result = this.runDeepQuery(selector, scope);
      byScope.set(selector, result);
    }
    return result;
  }

  private runDeepQuery(selector: string, scope?: Element): Element[] {
    const out: Element[] = [];
    try {
      if (!scope) {
        for (const root of this.roots) out.push(...Array.from(root.querySelectorAll(selector)));
      } else {
        out.push(...Array.from(scope.querySelectorAll(selector)));
        for (const root of this.roots) {
          if (isShadowRoot(root) && composedContains(scope, root.host)) {
            out.push(...Array.from(root.querySelectorAll(selector)));
          }
        }
      }
    } catch {
      return [];
    }
    return out.filter((e) => e.id !== OVERLAY_HOST_ID);
  }

  /** deepQuery as a set, for membership tests. */
  private matchSet(selector: string, scope?: Element): Set<Element> {
    let byScope = this.matchSets.get(scope);
    if (!byScope) this.matchSets.set(scope, (byScope = new Map()));
    let set = byScope.get(selector);
    if (!set) {
      set = new Set(this.deepQuery(selector, scope));
      byScope.set(selector, set);
    }
    return set;
  }

  /**
   * Elements matched by a `>`-joined compound list, evaluated the way Playwright does: the last
   * compound is queried in every root, then each `>` steps to parentElementOrShadowHost, so a
   * shadow root's top-level element counts as a child of its host. Matching never climbs to or
   * past `scope` (a chained .locator()).
   *
   * A parent is checked by membership in its compound's query result, not with matches(): a
   * parent here is always inside `scope` and in a root deepQuery searches, so the two agree.
   * matches() per candidate is O(n²) on long sibling lists, because each `:nth-of-type` match
   * counts the siblings again; a native query uses the browser's nth-index cache instead.
   */
  playwrightCss(parts: string[], scope?: Element): Element[] {
    const parentSets: Array<Set<Element> | undefined> = [];
    const matchesParents = (e: Element, i: number): boolean => {
      if (i < 0) return true;
      if (e === scope) return false;
      const parent = parentElementOrShadowHost(e);
      if (!parent || parent === scope) return false;
      const set = (parentSets[i] ??= this.matchSet(parts[i], scope));
      if (!set.has(parent)) return false;
      return matchesParents(parent, i - 1);
    };
    return this.deepQuery(parts[parts.length - 1], scope).filter((e) => matchesParents(e, parts.length - 2));
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// CSS & XPath
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Shortest compound list for which `isUnique` holds (joined with " > "). Candidates: test
 * attributes, id, name, then a positional path anchored on a unique ancestor id or on `body`.
 */
function buildCss(el: Element, doc: Document, isUnique: (parts: string[]) => boolean): string[] {
  for (const attr of withTestIdAttribute(['data-testid', 'data-cy', 'data-test'])) {
    const value = el.getAttribute(attr);
    if (value) {
      const parts = [cssAttr(attr, value)];
      if (isUnique(parts)) return parts;
    }
  }

  if (el.id) {
    const parts = [`#${escapeCssIdent(el.id)}`];
    if (isUnique(parts)) return parts;
  }

  const nameAttr = el.getAttribute('name');
  if (nameAttr) {
    const parts = [`${cssTag(el)}${cssAttr('name', nameAttr)}`];
    if (isUnique(parts)) return parts;
  }

  const parts: string[] = [];
  let current: Element | null = el;

  while (current && current !== doc.documentElement) {
    if (current === doc.body) {
      for (const anchor of [['body'], ['html', 'body']]) {
        const candidate = [...anchor, ...parts];
        if (isUnique(candidate)) return candidate;
      }
      break;
    }

    const tag = cssTag(current);
    if (current !== el && current.id) {
      const candidate = [`#${escapeCssIdent(current.id)}`, ...parts];
      if (isUnique(candidate)) return candidate;
    }

    // Top-level nodes of a shadow root have no parentElement; their siblings are the root's children.
    const parent: Element | null = current.parentElement;
    const container: ParentNode | null = parent ?? (isShadowRoot(current.parentNode) ? current.parentNode : null);
    if (!container) {
      parts.unshift(tag);
      break;
    }

    const sameTag = Array.from(container.children).filter((c) => c.tagName === current!.tagName);
    parts.unshift(sameTag.length > 1 ? `${tag}:nth-of-type(${sameTag.indexOf(current) + 1})` : tag);

    if (isUnique(parts)) return [...parts];
    if (!parent) break;
    current = parent;
  }

  return parts.length ? parts : [cssTag(el)];
}

/** Type selector for an element; escapes tags like Word's `o:p` that are not valid CSS identifiers. */
function cssTag(el: Element): string {
  const tag = el.tagName.toLowerCase();
  return /^[a-z][a-z0-9-]*$/.test(tag) ? tag : escapeCssIdent(tag);
}

const joinCss = (parts: string[]) => parts.join(' > ');

/** Unique CSS selector inside the element's own root (document or shadow root), native semantics. */
export function computeCssSelector(el: Element, doc: Document): string {
  const root = queryRootOf(el, doc);
  return joinCss(
    buildCss(el, doc, (parts) => {
      try {
        const found = root.querySelectorAll(joinCss(parts));
        return found.length === 1 && found[0] === el;
      } catch {
        return false;
      }
    })
  );
}

function positionalXPath(el: Element, doc: Document): string {
  const segments: string[] = [];
  let current: Element | null = el;
  while (current && current.nodeType === Node.ELEMENT_NODE) {
    const raw = current.tagName.toLowerCase();
    // A tag such as `o:p` would be read as a namespace prefix in XPath.
    const tag = /^[a-z][a-z0-9-]*$/.test(raw) ? raw : `*[local-name()=${xpathLiteral(raw)}]`;
    const parent: Element | null = current.parentElement;
    if (!parent) {
      segments.unshift(tag);
      break;
    }
    const siblings = Array.from(parent.children).filter((c) => c.tagName === current!.tagName);
    segments.unshift(siblings.length > 1 ? `${tag}[${siblings.indexOf(current) + 1}]` : tag);
    if (current === doc.body) break;
    current = parent;
  }
  return `//${segments.join('/')}`;
}

/**
 * XPath for a light-DOM element: test-id or id when they resolve to exactly this element,
 * otherwise a positional path. XPath cannot see into shadow DOM.
 */
export function computeXPath(el: Element, doc: Document): string {
  for (const attr of withTestIdAttribute(['data-testid', 'id'])) {
    const value = el.getAttribute(attr);
    if (value) {
      const xp = `//*[@${attr}=${xpathLiteral(value)}]`;
      if (xpathResolvesTo(doc, xp, el)) return xp;
    }
  }
  return positionalXPath(el, doc);
}

// ─────────────────────────────────────────────────────────────────────────────
// Playwright strategies
// ─────────────────────────────────────────────────────────────────────────────

/** getByRole name matching: exact = equal, otherwise case-insensitive substring. */
function nameMatches(actual: string, wanted: string, exact: boolean): boolean {
  return exact ? actual === wanted : actual.toUpperCase().includes(wanted.toUpperCase());
}

/** getByPlaceholder matching on the raw attribute: exact = equal, otherwise case-insensitive substring. */
function attrMatches(actual: string, wanted: string, exact: boolean): boolean {
  return exact ? actual === wanted : actual.toLowerCase().includes(wanted.toLowerCase());
}

interface Strategy {
  build(exact: boolean): string;
  matches(exact: boolean): Element[];
  supportsExact: boolean;
}

/**
 * Uniqueness only needs to know whether there are 0, 1 or "more than one" matches, so the
 * scan stops at the second hit. This keeps pages with thousands of identical buttons fast.
 */
const MATCH_LIMIT = 2;

function firstMatches(items: Element[], test: (e: Element) => boolean): Element[] {
  const out: Element[] = [];
  for (const e of items) {
    if (test(e)) {
      out.push(e);
      if (out.length >= MATCH_LIMIT) break;
    }
  }
  return out;
}

function pwOptions(base: string[], exact: boolean): string {
  const opts = exact ? [...base, 'exact: true'] : base;
  return opts.length ? `, { ${opts.join(', ')} }` : '';
}

const MAX_NAME_LENGTH = 60;
const MAX_TEXT_LENGTH = 40;

function buildPlaywrightStrategies(el: Element, ctx: Ctx): Strategy[] {
  const strategies: Strategy[] = [];

  // Playwright matches the test id exactly (case-sensitive), on whichever attribute is configured.
  const attr = testIdAttribute;
  const testId = el.getAttribute(attr);
  if (testId) {
    strategies.push({
      supportsExact: false,
      build: () => `page.getByTestId(${jsString(testId)})`,
      matches: () => ctx.deepQuery(`[${attr}]`).filter((e) => e.getAttribute(attr) === testId)
    });
  }

  const role = getAriaRole(el);
  const name = role ? getAccessibleName(el) : '';
  if (role && name && name.length <= MAX_NAME_LENGTH) {
    strategies.push({
      supportsExact: true,
      build: (exact) => `page.getByRole(${jsString(role)}${pwOptions([`name: ${jsString(name)}`], exact)})`,
      matches: (exact) =>
        firstMatches(
          ctx.all,
          (e) =>
            getAriaRole(e) === role && !isElementHiddenForAria(e) && nameMatches(getAccessibleName(e), name, exact)
        )
    });
  }

  const labels = Array.from(
    new Set(
      getElementLabels(el)
        .map((l) => l.normalized)
        .filter((l) => l && l.length <= MAX_NAME_LENGTH)
    )
  );
  for (const label of labels) {
    strategies.push({
      supportsExact: true,
      build: (exact) => `page.getByLabel(${jsString(label)}${pwOptions([], exact)})`,
      matches: (exact) => {
        const matcher = createTextMatcher(label, exact);
        return firstMatches(ctx.all, (e) => getElementLabels(e).some(matcher));
      }
    });
  }

  const placeholder = el.getAttribute('placeholder');
  if (placeholder && placeholder.trim() && placeholder.length <= MAX_NAME_LENGTH) {
    strategies.push({
      supportsExact: true,
      build: (exact) => `page.getByPlaceholder(${jsString(placeholder)}${pwOptions([], exact)})`,
      matches: (exact) =>
        ctx.deepQuery('[placeholder]').filter((e) => attrMatches(e.getAttribute('placeholder') ?? '', placeholder, exact))
    });
  }

  const shortText = elementText(el).normalized;
  if (shortText && shortText.length <= MAX_TEXT_LENGTH) {
    strategies.push({
      supportsExact: true,
      build: (exact) => `page.getByText(${jsString(shortText)}${pwOptions([], exact)})`,
      matches: (exact) => {
        const matcher = createTextMatcher(shortText, exact);
        return firstMatches(ctx.all, (e) => elementMatchesText(e, matcher) === 'self');
      }
    });
  }

  return strategies;
}

/**
 * CSS fallback as Playwright evaluates it: one selector for light-DOM elements, and for
 * shadow-DOM elements page.locator(host).locator(...) scoped through each host.
 */
function playwrightCssFallback(el: Element, ctx: Ctx): { expr: string; count: number } {
  const uniqueIn = (target: Element, scope?: Element) => (parts: string[]) => {
    const found = ctx.playwrightCss(parts, scope);
    return found.length === 1 && found[0] === target;
  };

  // Shadow DOM is scoped through the hosts even when a short selector is unique page-wide:
  // something like `i:nth-of-type(2)` breaks as soon as the page changes.
  const hosts = shadowHostChain(el);
  const chain: string[][] = [];
  let scope: Element | undefined;
  for (const host of hosts) {
    chain.push(buildCss(host, ctx.doc, uniqueIn(host, scope)));
    scope = host;
  }
  chain.push(buildCss(el, ctx.doc, uniqueIn(el, scope)));

  return {
    expr: 'page' + chain.map((parts) => `.locator(${jsString(joinCss(parts))})`).join(''),
    count: evaluatePlaywrightChain(chain, ctx)
  };
}

/** Number of elements page.locator(a).locator(b)... resolves to. */
function evaluatePlaywrightChain(chain: string[][], ctx: Ctx): number {
  let current: Element[] = ctx.playwrightCss(chain[0]);
  for (const parts of chain.slice(1)) {
    const next = new Set<Element>();
    for (const scope of current) {
      for (const e of ctx.playwrightCss(parts, scope)) next.add(e);
    }
    current = Array.from(next);
  }
  return current.length;
}

function cypressFor(el: Element, doc: Document): { expr: string; count: number } {
  // cy.get() does not pierce shadow DOM, so each step is scoped to one root.
  const hosts = shadowHostChain(el);
  const root = queryRootOf(el, doc);
  const uniqueInRoot = (sel: string) => {
    try {
      const found = root.querySelectorAll(sel);
      return found.length === 1 && found[0] === el;
    } catch {
      return false;
    }
  };

  let selector = computeCssSelector(el, doc);
  for (const attr of Array.from(new Set(['data-cy', testIdAttribute, 'data-testid']))) {
    const value = el.getAttribute(attr);
    if (value && uniqueInRoot(cssAttr(attr, value))) {
      selector = cssAttr(attr, value);
      break;
    }
  }

  const count = countCssIn(root, selector);
  if (!hosts.length) return { expr: `cy.get(${jsString(selector)})`, count };

  const [outer, ...inner] = hosts.map((h) => computeCssSelector(h, doc));
  const hostCounts = hosts.map((h, i) => countCssIn(queryRootOf(h, doc), i === 0 ? outer : inner[i - 1]));
  const expr =
    `cy.get(${jsString(outer)})` +
    inner.map((sel) => `.shadow().find(${jsString(sel)})`).join('') +
    `.shadow().find(${jsString(selector)})`;
  return { expr, count: hostCounts.every((c) => c === 1) ? count : Math.max(count, ...hostCounts) };
}

export function generateLocators(el: Element, doc: Document = el.ownerDocument): LocatorResult {
  return withAriaCaches(() => generateWithCtx(el, new Ctx(doc)));
}

/**
 * Locators for many elements of one unchanged page. Shares the DOM walk and the role, name and
 * text caches, so a page-object generator pays for the page once instead of once per element.
 */
export function generateLocatorsBatch(els: Element[], doc: Document): LocatorResult[] {
  return withAriaCaches(() => {
    const ctx = new Ctx(doc);
    return els.map((el) => generateWithCtx(el, ctx));
  });
}

function generateWithCtx(el: Element, ctx: Ctx): LocatorResult {
  const doc = ctx.doc;
  const root = queryRootOf(el, doc);
  const inShadowDom = root !== doc;
  const notes: string[] = [];

  const css = computeCssSelector(el, doc);
  const cssCount = countCssIn(root, css);

  // Playwright: first strategy whose only match is this element wins;
  // `{ exact: true }` is tried when the substring match is ambiguous.
  const isOnlyEl = (found: Element[]) => found.length === 1 && found[0] === el;
  let playwright = '';
  let playwrightCount = 0;
  for (const s of buildPlaywrightStrategies(el, ctx)) {
    const loose = s.matches(false);
    if (isOnlyEl(loose)) {
      playwright = s.build(false);
      playwrightCount = 1;
      break;
    }
    if (loose.length > 1 && s.supportsExact && isOnlyEl(s.matches(true))) {
      playwright = s.build(true);
      playwrightCount = 1;
      break;
    }
  }
  if (!playwright) {
    const fallback = playwrightCssFallback(el, ctx);
    playwright = fallback.expr;
    playwrightCount = fallback.count;
  }

  const cypress = cypressFor(el, doc);

  let xpath: string;
  let xpathCount: number | null;
  if (inShadowDom) {
    xpath = '(not available: XPath cannot reach inside shadow DOM)';
    xpathCount = null;
    notes.push(
      'Element is inside an open shadow root. Playwright pierces it automatically; Cypress needs .shadow(); XPath cannot reach it.'
    );
  } else {
    xpath = computeXPath(el, doc);
    xpathCount = countXPathMatches(doc, xpath);
  }

  if (el.tagName.toLowerCase() === 'iframe') {
    notes.push(`Inspector only runs in the top page. For elements inside this iframe use page.frameLocator(${jsString(css)}).`);
  }
  if (playwright.startsWith('page.getByTestId(') && testIdAttribute !== DEFAULT_TEST_ID_ATTRIBUTE) {
    notes.push(
      `getByTestId reads ${testIdAttribute} here. Set use: { testIdAttribute: ${jsString(testIdAttribute)} } in playwright.config.`
    );
  }
  if (playwrightCount !== 1) {
    notes.push(`No unique Playwright locator found (${playwrightCount} matches). Add a data-testid to this element.`);
  }

  const counts: LocatorMatchCounts = {
    playwright: playwrightCount,
    cypress: cypress.count,
    css: cssCount,
    xpath: xpathCount
  };

  return {
    tagName: el.tagName.toLowerCase(),
    playwright,
    cypress: cypress.expr,
    css,
    xpath,
    matchCount: cssCount,
    counts,
    inShadowDom,
    notes
  };
}
