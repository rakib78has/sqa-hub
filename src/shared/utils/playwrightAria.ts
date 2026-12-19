/**
 * The parts of Playwright's injected script that decide what getByRole / getByText / getByLabel
 * match: ARIA role, "hidden for ARIA", accessible name, element text and label text.
 *
 * Ported from Playwright 1.65 (packages/injected/src/roleUtils.ts, domUtils.ts, selectorUtils.ts),
 * Copyright (c) Microsoft Corporation, licensed under the Apache License, Version 2.0
 * (http://www.apache.org/licenses/LICENSE-2.0). Trimmed to what the Smart Locator needs
 * (no descriptions, states or includeHidden) and adapted to TypeScript.
 *
 * Keep this file in step with Playwright when upgrading: the locator inspector promises that a
 * count of 1 means exactly what Playwright will resolve.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Caches: valid while the DOM does not change, i.e. inside one withAriaCaches() call
// ─────────────────────────────────────────────────────────────────────────────

interface Caches {
  style: Map<Element, CSSStyleDeclaration | undefined>;
  styleBefore: Map<Element, CSSStyleDeclaration | undefined>;
  styleAfter: Map<Element, CSSStyleDeclaration | undefined>;
  styleVisibility: Map<Element, boolean>;
  role: Map<Element, string | null>;
  name: Map<Element, string>;
  isHidden: Map<Element, boolean>;
  pseudoBefore: Map<Element, string | undefined>;
  pseudoAfter: Map<Element, string | undefined>;
  pseudo: Map<Element, string | undefined>;
  text: Map<Element | ShadowRoot, ElementText>;
}

let caches: Caches | null = null;
let cacheDepth = 0;

/** Runs `fn` with memoisation on. Nested calls share the outer caches. */
export function withAriaCaches<T>(fn: () => T): T {
  if (!cacheDepth++) {
    caches = {
      style: new Map(),
      styleBefore: new Map(),
      styleAfter: new Map(),
      styleVisibility: new Map(),
      role: new Map(),
      name: new Map(),
      isHidden: new Map(),
      pseudoBefore: new Map(),
      pseudoAfter: new Map(),
      pseudo: new Map(),
      text: new Map()
    };
  }
  try {
    return fn();
  } finally {
    if (!--cacheDepth) caches = null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// DOM helpers (domUtils.ts)
// ─────────────────────────────────────────────────────────────────────────────

export function elementSafeTagName(element: Element): string {
  const tagName = element.tagName;
  if (typeof tagName === 'string') return tagName.toUpperCase();
  return element.nodeName.toUpperCase();
}

export function parentElementOrShadowHost(element: Element): Element | undefined {
  if (element.parentElement) return element.parentElement;
  if (!element.parentNode) return undefined;
  if (element.parentNode.nodeType === 11 && (element.parentNode as ShadowRoot).host) {
    return (element.parentNode as ShadowRoot).host;
  }
  return undefined;
}

function enclosingShadowRootOrDocument(element: Element): Document | ShadowRoot | undefined {
  let node: Node = element;
  while (node.parentNode) node = node.parentNode;
  if (node.nodeType === 11 || node.nodeType === 9) return node as Document | ShadowRoot;
  return undefined;
}

function enclosingShadowHost(element: Element): Element | undefined {
  while (element.parentElement) element = element.parentElement;
  return parentElementOrShadowHost(element);
}

function closestCrossShadow(element: Element | undefined, css: string): Element | undefined {
  while (element) {
    const closest = element.closest(css);
    if (closest) return closest;
    element = enclosingShadowHost(element);
  }
  return undefined;
}

function getElementComputedStyle(
  element: Element,
  pseudo?: '::before' | '::after'
): CSSStyleDeclaration | undefined {
  const cache = !caches
    ? undefined
    : pseudo === '::before'
      ? caches.styleBefore
      : pseudo === '::after'
        ? caches.styleAfter
        : caches.style;
  if (cache?.has(element)) return cache.get(element);
  const view = element.ownerDocument?.defaultView;
  let style: CSSStyleDeclaration | undefined;
  try {
    style = view ? view.getComputedStyle(element, pseudo) : undefined;
  } catch {
    style = undefined;
  }
  cache?.set(element, style);
  return style;
}

function isElementStyleVisibilityVisible(element: Element, style?: CSSStyleDeclaration): boolean {
  const cached = caches?.styleVisibility.get(element);
  if (cached !== undefined) return cached;
  style = style ?? getElementComputedStyle(element);
  let result = true;
  if (style) {
    const check = (element as Element & { checkVisibility?: () => boolean }).checkVisibility;
    if (typeof check === 'function' && !check.call(element)) result = false;
    else if (style.visibility && style.visibility !== 'visible') result = false;
  }
  caches?.styleVisibility.set(element, result);
  return result;
}

function isVisibleTextNode(node: Text): boolean {
  const doc = node.ownerDocument;
  const range = doc.createRange();
  if (typeof range.getBoundingClientRect !== 'function') return !!node.data.trim();
  range.selectNode(node);
  const rect = range.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

/** Playwright's normalizeWhiteSpace. */
export function normalizeWhiteSpace(text: string): string {
  return text.replace(/[​­]/g, '').trim().replace(/\s+/g, ' ');
}

// ─────────────────────────────────────────────────────────────────────────────
// Roles (roleUtils.ts)
// ─────────────────────────────────────────────────────────────────────────────

const kAncestorPreventingLandmark =
  'article:not([role]), aside:not([role]), main:not([role]), nav:not([role]), section:not([role]), [role=article], [role=complementary], [role=main], [role=navigation], [role=region]';

const NAMING_PROHIBITED = [
  'caption', 'code', 'deletion', 'emphasis', 'generic', 'insertion', 'paragraph',
  'presentation', 'strong', 'subscript', 'superscript'
];

const kGlobalAriaAttributes: Array<[string, string[] | undefined]> = [
  ['aria-atomic', undefined],
  ['aria-busy', undefined],
  ['aria-controls', undefined],
  ['aria-current', undefined],
  ['aria-describedby', undefined],
  ['aria-details', undefined],
  ['aria-dropeffect', undefined],
  ['aria-flowto', undefined],
  ['aria-grabbed', undefined],
  ['aria-hidden', undefined],
  ['aria-keyshortcuts', undefined],
  ['aria-label', NAMING_PROHIBITED],
  ['aria-labelledby', NAMING_PROHIBITED],
  ['aria-live', undefined],
  ['aria-owns', undefined],
  ['aria-relevant', undefined],
  ['aria-roledescription', ['generic']]
];

function hasGlobalAriaAttribute(element: Element, forRole?: string | null): boolean {
  return kGlobalAriaAttributes.some(
    ([attr, prohibited]) => !prohibited?.includes(forRole || '') && element.hasAttribute(attr)
  );
}

function hasExplicitAccessibleName(e: Element): boolean {
  return e.hasAttribute('aria-label') || e.hasAttribute('aria-labelledby');
}

function hasTabIndex(element: Element): boolean {
  return !Number.isNaN(Number(String(element.getAttribute('tabindex'))));
}

function isNativelyDisabled(element: Element): boolean {
  const isNativeFormControl = ['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'OPTION', 'OPTGROUP'].includes(
    elementSafeTagName(element)
  );
  return (
    isNativeFormControl &&
    (element.hasAttribute('disabled') ||
      (elementSafeTagName(element) === 'OPTION' && !!element.closest('OPTGROUP[DISABLED]')) ||
      belongsToDisabledFieldSet(element))
  );
}

function belongsToDisabledFieldSet(element: Element): boolean {
  const fieldSet = element.closest('FIELDSET[DISABLED]');
  if (!fieldSet) return false;
  const legend = fieldSet.querySelector(':scope > LEGEND');
  return !legend || !legend.contains(element);
}

function isNativelyFocusable(element: Element): boolean {
  const tagName = elementSafeTagName(element);
  if (['BUTTON', 'DETAILS', 'SELECT', 'TEXTAREA'].includes(tagName)) return true;
  if (tagName === 'A' || tagName === 'AREA') return element.hasAttribute('href');
  if (tagName === 'INPUT') return !(element as HTMLInputElement).hidden;
  return false;
}

function isFocusable(element: Element): boolean {
  return !isNativelyDisabled(element) && (isNativelyFocusable(element) || hasTabIndex(element));
}

function isListBoxSelect(select: HTMLSelectElement): boolean {
  return select.multiple || select.size > 1;
}

const inputTypeToRole: Record<string, string> = {
  button: 'button',
  checkbox: 'checkbox',
  image: 'button',
  number: 'spinbutton',
  radio: 'radio',
  range: 'slider',
  reset: 'button',
  submit: 'button'
};

const kImplicitRoleByTagName: Record<string, (e: Element) => string | null> = {
  A: (e) => (e.hasAttribute('href') ? 'link' : null),
  AREA: (e) => (e.hasAttribute('href') ? 'link' : null),
  ARTICLE: () => 'article',
  ASIDE: () => 'complementary',
  BLOCKQUOTE: () => 'blockquote',
  BUTTON: () => 'button',
  CAPTION: () => 'caption',
  CODE: () => 'code',
  DATALIST: () => 'listbox',
  DD: () => 'definition',
  DEL: () => 'deletion',
  DETAILS: () => 'group',
  DFN: () => 'term',
  DIALOG: () => 'dialog',
  DT: () => 'term',
  EM: () => 'emphasis',
  FIELDSET: () => 'group',
  FIGURE: () => 'figure',
  FOOTER: (e) => (closestCrossShadow(e, kAncestorPreventingLandmark) ? null : 'contentinfo'),
  FORM: (e) => (hasExplicitAccessibleName(e) ? 'form' : null),
  H1: () => 'heading',
  H2: () => 'heading',
  H3: () => 'heading',
  H4: () => 'heading',
  H5: () => 'heading',
  H6: () => 'heading',
  HEADER: (e) => (closestCrossShadow(e, kAncestorPreventingLandmark) ? null : 'banner'),
  HR: () => 'separator',
  HTML: () => 'document',
  IMG: (e) =>
    e.getAttribute('alt') === '' && !e.getAttribute('title') && !hasGlobalAriaAttribute(e) && !hasTabIndex(e)
      ? 'presentation'
      : 'img',
  INPUT: (e) => {
    const type = (e as HTMLInputElement).type.toLowerCase();
    if (['email', 'search', 'tel', 'text', 'url', ''].includes(type)) {
      const list = getIdRefs(e, e.getAttribute('list'))[0];
      if (list && elementSafeTagName(list) === 'DATALIST') return 'combobox';
      return type === 'search' ? 'searchbox' : 'textbox';
    }
    if (type === 'hidden') return null;
    if (type === 'file') return 'button';
    return inputTypeToRole[type] || 'textbox';
  },
  INS: () => 'insertion',
  LI: () => 'listitem',
  MAIN: () => 'main',
  MARK: () => 'mark',
  MATH: () => 'math',
  MENU: () => 'list',
  METER: () => 'meter',
  NAV: () => 'navigation',
  OL: () => 'list',
  OPTGROUP: () => 'group',
  OPTION: () => 'option',
  OUTPUT: () => 'status',
  P: () => 'paragraph',
  PROGRESS: () => 'progressbar',
  SEARCH: () => 'search',
  SECTION: (e) => (hasExplicitAccessibleName(e) ? 'region' : null),
  SELECT: (e) => (isListBoxSelect(e as HTMLSelectElement) ? 'listbox' : 'combobox'),
  STRONG: () => 'strong',
  SUB: () => 'subscript',
  SUP: () => 'superscript',
  SVG: () => 'img',
  TABLE: () => 'table',
  TBODY: () => 'rowgroup',
  TD: (e) => {
    const table = closestCrossShadow(e, 'table');
    const role = table ? getExplicitAriaRole(table) : '';
    return role === 'grid' || role === 'treegrid' ? 'gridcell' : 'cell';
  },
  TEXTAREA: () => 'textbox',
  TFOOT: () => 'rowgroup',
  TH: (e) => {
    const scope = e.getAttribute('scope');
    if (scope === 'col' || scope === 'colgroup') return 'columnheader';
    if (scope === 'row' || scope === 'rowgroup') return 'rowheader';
    const next = e.nextElementSibling;
    const prev = e.previousElementSibling;
    const row = e.parentElement && elementSafeTagName(e.parentElement) === 'TR' ? e.parentElement : undefined;
    if (!next && !prev) {
      if (row) {
        const table = closestCrossShadow(row, 'table') as HTMLTableElement | undefined;
        if (table && table.rows.length <= 1) return null;
      }
      return 'columnheader';
    }
    if (isHeaderCell(next) && isHeaderCell(prev)) return 'columnheader';
    if (isNonEmptyDataCell(next) || isNonEmptyDataCell(prev)) return 'rowheader';
    return 'columnheader';
  },
  THEAD: () => 'rowgroup',
  TIME: () => 'time',
  TR: () => 'row',
  UL: () => 'list'
};

function isHeaderCell(element: Element | null): boolean {
  return !!element && elementSafeTagName(element) === 'TH';
}

function isNonEmptyDataCell(element: Element | null): boolean {
  if (!element || elementSafeTagName(element) !== 'TD') return false;
  return !!(element.textContent?.trim() || element.children.length > 0);
}

const kPresentationInheritanceParents: Record<string, string[]> = {
  DD: ['DL', 'DIV'],
  DIV: ['DL'],
  DT: ['DL', 'DIV'],
  LI: ['OL', 'UL'],
  TBODY: ['TABLE'],
  TD: ['TR'],
  TFOOT: ['TABLE'],
  TH: ['TR'],
  THEAD: ['TABLE'],
  TR: ['THEAD', 'TBODY', 'TFOOT', 'TABLE']
};

function getImplicitAriaRole(element: Element): string | null {
  const implicitRole = kImplicitRoleByTagName[elementSafeTagName(element)]?.(element) || '';
  if (!implicitRole) return null;
  let ancestor: Element | undefined = element;
  while (ancestor) {
    const parent = parentElementOrShadowHost(ancestor);
    const parents = kPresentationInheritanceParents[elementSafeTagName(ancestor)];
    if (!parents || !parent || !parents.includes(elementSafeTagName(parent))) break;
    const parentExplicitRole = getExplicitAriaRole(parent);
    if (
      (parentExplicitRole === 'none' || parentExplicitRole === 'presentation') &&
      !hasPresentationConflictResolution(parent, parentExplicitRole)
    ) {
      return parentExplicitRole;
    }
    ancestor = parent;
  }
  return implicitRole;
}

const validRoles = new Set(
  (
    'alert alertdialog application article banner blockquote button caption cell checkbox code ' +
    'columnheader combobox complementary contentinfo definition deletion dialog directory document ' +
    'emphasis feed figure form generic grid gridcell group heading img insertion link list listbox ' +
    'listitem log main mark marquee math meter menu menubar menuitem menuitemcheckbox menuitemradio ' +
    'navigation none note option paragraph presentation progressbar radio radiogroup region row ' +
    'rowgroup rowheader scrollbar search searchbox separator slider spinbutton status strong ' +
    'subscript superscript switch tab table tablist tabpanel term textbox time timer toolbar tooltip ' +
    'tree treegrid treeitem'
  ).split(' ')
);

/** First valid token of [role]. Never returns anything outside the ARIA role list. */
function getExplicitAriaRole(element: Element): string | null {
  const roles = (element.getAttribute('role') || '')
    .toLowerCase()
    .split(' ')
    .map((role) => role.trim());
  return roles.find((role) => validRoles.has(role)) || null;
}

function hasPresentationConflictResolution(element: Element, role: string | null): boolean {
  return hasGlobalAriaAttribute(element, role) || isFocusable(element);
}

export function getAriaRole(element: Element): string | null {
  const cached = caches?.role.get(element);
  if (cached !== undefined) return cached;
  let role: string | null;
  const explicitRole = getExplicitAriaRole(element);
  if (!explicitRole) {
    role = getImplicitAriaRole(element);
  } else if (explicitRole === 'none' || explicitRole === 'presentation') {
    const implicitRole = getImplicitAriaRole(element);
    role = hasPresentationConflictResolution(element, implicitRole) ? implicitRole : explicitRole;
  } else {
    role = explicitRole;
  }
  caches?.role.set(element, role);
  return role;
}

// ─────────────────────────────────────────────────────────────────────────────
// Hidden for ARIA (getByRole skips these by default)
// ─────────────────────────────────────────────────────────────────────────────

function getAriaBoolean(attr: string | null): boolean | undefined {
  return attr === null ? undefined : attr.toLowerCase() === 'true';
}

function isElementIgnoredForAria(element: Element): boolean {
  return ['STYLE', 'SCRIPT', 'NOSCRIPT', 'TEMPLATE'].includes(elementSafeTagName(element));
}

export function isElementHiddenForAria(element: Element): boolean {
  if (isElementIgnoredForAria(element)) return true;
  const style = getElementComputedStyle(element);
  const isSlot = element.nodeName === 'SLOT';
  if (style?.display === 'contents' && !isSlot) {
    // display:contents is not rendered itself, but its children are.
    for (let child = element.firstChild; child; child = child.nextSibling) {
      if (child.nodeType === 1 && !isElementHiddenForAria(child as Element)) return false;
      if (child.nodeType === 3 && isVisibleTextNode(child as Text)) return false;
    }
    return true;
  }
  const isOptionInsideSelect = element.nodeName === 'OPTION' && !!element.closest('select');
  if (!isOptionInsideSelect && !isSlot && !isElementStyleVisibilityVisible(element, style)) return true;
  return belongsToDisplayNoneOrAriaHiddenOrNonSlotted(element);
}

function belongsToDisplayNoneOrAriaHiddenOrNonSlotted(element: Element): boolean {
  let hidden = caches?.isHidden.get(element);
  if (hidden === undefined) {
    hidden = false;
    if (element.parentElement && element.parentElement.shadowRoot && !(element as HTMLElement).assignedSlot) {
      hidden = true;
    }
    if (!hidden) {
      const style = getElementComputedStyle(element);
      hidden = !style || style.display === 'none' || getAriaBoolean(element.getAttribute('aria-hidden')) === true;
    }
    if (!hidden) {
      const parent = parentElementOrShadowHost(element);
      if (parent) hidden = belongsToDisplayNoneOrAriaHiddenOrNonSlotted(parent);
    }
    caches?.isHidden.set(element, hidden);
  }
  return hidden;
}

function isTextNodeNotRendered(text: Text): boolean {
  const parent = text.parentElement;
  if (!parent) return false;
  if (parent.shadowRoot && !text.assignedSlot) return true;
  if (elementSafeTagName(parent) === 'DETAILS' && !(parent as HTMLDetailsElement).open) return true;
  return false;
}

// ─────────────────────────────────────────────────────────────────────────────
// Accessible name (accname, as Playwright computes it)
// ─────────────────────────────────────────────────────────────────────────────

function getIdRefs(element: Element, ref: string | null): Element[] {
  if (!ref) return [];
  const root = enclosingShadowRootOrDocument(element);
  if (!root) return [];
  try {
    const ids = ref.split(/[ \t\n\f\r]+/).filter((id) => !!id);
    const result: Element[] = [];
    for (const id of ids) {
      const first = root.querySelector('#' + CSS.escape(id));
      if (first && !result.includes(first)) result.push(first);
    }
    return result;
  } catch {
    return [];
  }
}

function getAriaLabelledByElements(element: Element): Element[] | null {
  const reflected = (element as Element & { ariaLabelledByElements?: readonly Element[] | null })
    .ariaLabelledByElements;
  const refs = reflected || getIdRefs(element, element.getAttribute('aria-labelledby'));
  return refs?.length ? [...refs] : null;
}

function trimFlatString(s: string): string {
  return s.trim();
}

function asFlatString(s: string): string {
  return s
    .split(' ')
    .map((chunk) =>
      chunk
        .replace(/\r\n/g, '\n')
        .replace(/[​­]/g, '')
        .replace(/\s\s*/g, ' ')
    )
    .join(' ')
    .trim();
}

function queryInAriaOwned(element: Element, selector: string): Element[] {
  const result = [...element.querySelectorAll(selector)];
  for (const owned of getIdRefs(element, element.getAttribute('aria-owns'))) {
    if (owned.matches(selector)) result.push(owned);
    result.push(...owned.querySelectorAll(selector));
  }
  return result;
}

/**
 * Minimal port of parseCSSContentPropertyAsString: strings and attr(name) tokens, optionally
 * after a "/" (alt text). Anything else (counters, url(), images) makes the content unknown.
 */
function parseCSSContentPropertyAsString(element: Element, content: string, isPseudo: boolean): string | undefined {
  if (!content || content === 'none' || content === 'normal') return undefined;
  type Tok = { t: 'str'; v: string } | { t: 'attr'; v: string } | { t: 'slash' } | { t: 'other' };
  const tokens: Tok[] = [];
  let i = 0;
  while (i < content.length) {
    const c = content[i];
    if (/\s/.test(c)) {
      i++;
    } else if (c === '"' || c === "'") {
      let v = '';
      i++;
      while (i < content.length && content[i] !== c) {
        if (content[i] === '\\' && i + 1 < content.length) {
          const hex = /^[0-9a-fA-F]{1,6}/.exec(content.slice(i + 1));
          if (hex) {
            v += String.fromCodePoint(parseInt(hex[0], 16));
            i += 1 + hex[0].length;
            if (/\s/.test(content[i] ?? '')) i++;
          } else {
            v += content[i + 1];
            i += 2;
          }
        } else {
          v += content[i++];
        }
      }
      i++;
      tokens.push({ t: 'str', v });
    } else if (c === '/') {
      tokens.push({ t: 'slash' });
      i++;
    } else {
      const m = /^attr\(\s*([a-zA-Z_-][\w-]*)\s*\)/.exec(content.slice(i));
      if (m) {
        tokens.push({ t: 'attr', v: m[1] });
        i += m[0].length;
      } else {
        tokens.push({ t: 'other' });
        const word = /^[^\s"'/]+/.exec(content.slice(i));
        i += word ? word[0].length : 1;
      }
    }
  }
  let list = tokens;
  const slash = list.findIndex((t) => t.t === 'slash');
  if (slash !== -1) list = list.slice(slash + 1);
  else if (!isPseudo) return undefined;
  const out: string[] = [];
  for (const tok of list) {
    if (tok.t === 'str') out.push(tok.v);
    else if (tok.t === 'attr') out.push(element.getAttribute(tok.v) || '');
    else return undefined;
  }
  return out.join('');
}

function getCSSContent(element: Element, pseudo?: '::before' | '::after'): string | undefined {
  const cache = !caches
    ? undefined
    : pseudo === '::before'
      ? caches.pseudoBefore
      : pseudo === '::after'
        ? caches.pseudoAfter
        : caches.pseudo;
  if (cache?.has(element)) return cache.get(element);
  const style = getElementComputedStyle(element, pseudo);
  let content: string | undefined;
  if (style) {
    const value = style.content;
    if (value && value !== 'none' && value !== 'normal' && style.display !== 'none' && style.visibility !== 'hidden') {
      content = parseCSSContentPropertyAsString(element, value, !!pseudo);
    }
  }
  if (pseudo && content !== undefined) {
    const display = style?.display || 'inline';
    if (display !== 'inline') content = ' ' + content + ' ';
  }
  cache?.set(element, content);
  return content;
}

function allowsNameFromContent(role: string, targetDescendant: boolean): boolean {
  const always = [
    'button', 'cell', 'checkbox', 'columnheader', 'gridcell', 'heading', 'link', 'menuitem',
    'menuitemcheckbox', 'menuitemradio', 'option', 'radio', 'row', 'rowheader', 'switch', 'tab',
    'tooltip', 'treeitem'
  ].includes(role);
  const descendant =
    targetDescendant &&
    [
      '', 'caption', 'code', 'contentinfo', 'definition', 'deletion', 'emphasis', 'insertion', 'list',
      'listitem', 'mark', 'none', 'paragraph', 'presentation', 'region', 'row', 'rowgroup', 'section',
      'strong', 'subscript', 'superscript', 'table', 'term', 'time'
    ].includes(role);
  return always || descendant;
}

interface Embedding {
  element: Element;
  hidden: boolean;
}

interface NameOptions {
  visitedElements: Set<Element>;
  embeddedInTargetElement?: 'self' | 'descendant';
  embeddedInLabelledBy?: Embedding;
  embeddedInLabel?: Embedding;
  embeddedInNativeTextAlternative?: Embedding;
}

function isEmbeddedInHiddenReferenceTraversal(options: NameOptions): boolean {
  return (
    !!options.embeddedInLabelledBy?.hidden ||
    !!options.embeddedInNativeTextAlternative?.hidden ||
    !!options.embeddedInLabel?.hidden
  );
}

function getAccessibleNameFromAssociatedLabels(labels: Iterable<Element>, options: NameOptions): string {
  return [...labels]
    .map((label) =>
      getTextAlternativeInternal(label, {
        ...options,
        embeddedInLabel: { element: label, hidden: isElementHiddenForAria(label) },
        embeddedInNativeTextAlternative: undefined,
        embeddedInLabelledBy: undefined,
        embeddedInTargetElement: undefined
      })
    )
    .filter((text) => !!text)
    .join(' ');
}

function getTextAlternativeInternal(element: Element, options: NameOptions): string {
  if (options.visitedElements.has(element)) return '';
  const childOptions: NameOptions = {
    ...options,
    embeddedInTargetElement: options.embeddedInTargetElement === 'self' ? 'descendant' : options.embeddedInTargetElement
  };

  if (isElementIgnoredForAria(element) || (!isEmbeddedInHiddenReferenceTraversal(options) && isElementHiddenForAria(element))) {
    options.visitedElements.add(element);
    return '';
  }

  const labelledBy = getAriaLabelledByElements(element);
  if (!options.embeddedInLabelledBy) {
    const accessibleName = (labelledBy || [])
      .map((ref) =>
        getTextAlternativeInternal(ref, {
          ...options,
          embeddedInLabelledBy: { element: ref, hidden: isElementHiddenForAria(ref) },
          embeddedInTargetElement: undefined,
          embeddedInLabel: undefined,
          embeddedInNativeTextAlternative: undefined
        })
      )
      .join(' ');
    if (accessibleName) return accessibleName;
  }

  const role = getAriaRole(element) || '';
  const tagName = elementSafeTagName(element);
  const input = element as HTMLInputElement;

  if (!!options.embeddedInLabel || !!options.embeddedInLabelledBy || options.embeddedInTargetElement === 'descendant') {
    const isOwnLabel = [...((element as HTMLInputElement).labels || [])].includes(element as HTMLLabelElement);
    const isOwnLabelledBy = (labelledBy || []).includes(element);
    if (!isOwnLabel && !isOwnLabelledBy) {
      if (role === 'textbox' || role === 'searchbox') {
        options.visitedElements.add(element);
        if (tagName === 'INPUT' || tagName === 'TEXTAREA') return input.value || '';
        return element.textContent || '';
      }
      if (['combobox', 'listbox'].includes(role)) {
        options.visitedElements.add(element);
        let selectedOptions: Element[];
        if (tagName === 'SELECT') {
          const select = element as HTMLSelectElement;
          selectedOptions = [...select.selectedOptions];
          if (!selectedOptions.length && select.options.length) selectedOptions.push(select.options[0]);
        } else {
          const listbox =
            role === 'combobox' ? queryInAriaOwned(element, '*').find((e) => getAriaRole(e) === 'listbox') : element;
          selectedOptions = listbox
            ? queryInAriaOwned(listbox, '[aria-selected="true" i]').filter((e) => getAriaRole(e) === 'option')
            : [];
        }
        if (!selectedOptions.length && tagName === 'INPUT') return input.value || '';
        return selectedOptions.map((option) => getTextAlternativeInternal(option, childOptions)).join(' ');
      }
      if (['progressbar', 'scrollbar', 'slider', 'spinbutton', 'meter'].includes(role)) {
        options.visitedElements.add(element);
        if (element.hasAttribute('aria-valuetext')) return element.getAttribute('aria-valuetext') || '';
        if (element.hasAttribute('aria-valuenow')) return element.getAttribute('aria-valuenow') || '';
        return element.getAttribute('value') || '';
      }
      if (role === 'menu') {
        options.visitedElements.add(element);
        return '';
      }
    }
  }

  const ariaLabel = element.getAttribute('aria-label') || '';
  if (trimFlatString(ariaLabel)) {
    options.visitedElements.add(element);
    return ariaLabel;
  }

  if (!['presentation', 'none'].includes(role)) {
    if (tagName === 'INPUT' && ['button', 'submit', 'reset'].includes(input.type)) {
      options.visitedElements.add(element);
      const value = input.value || '';
      if (trimFlatString(value)) return value;
      if (input.type === 'submit') return 'Submit';
      if (input.type === 'reset') return 'Reset';
      return element.getAttribute('title') || '';
    }
    if (tagName === 'INPUT' && input.type === 'file') {
      options.visitedElements.add(element);
      const labels = input.labels || [];
      if (labels.length && !options.embeddedInLabelledBy) return getAccessibleNameFromAssociatedLabels(labels, options);
      return 'Choose File';
    }
    if (tagName === 'INPUT' && input.type === 'image') {
      options.visitedElements.add(element);
      const labels = input.labels || [];
      if (labels.length && !options.embeddedInLabelledBy) return getAccessibleNameFromAssociatedLabels(labels, options);
      const alt = element.getAttribute('alt') || '';
      if (trimFlatString(alt)) return alt;
      const title = element.getAttribute('title') || '';
      if (trimFlatString(title)) return title;
      return 'Submit';
    }
    if (!labelledBy && tagName === 'BUTTON') {
      options.visitedElements.add(element);
      const labels = (element as HTMLButtonElement).labels || [];
      if (labels.length) return getAccessibleNameFromAssociatedLabels(labels, options);
    }
    if (!labelledBy && tagName === 'OUTPUT') {
      options.visitedElements.add(element);
      const labels = (element as HTMLOutputElement).labels || [];
      if (labels.length) return getAccessibleNameFromAssociatedLabels(labels, options);
      return element.getAttribute('title') || '';
    }
    if (!labelledBy && ['TEXTAREA', 'SELECT', 'INPUT', 'METER', 'PROGRESS'].includes(tagName)) {
      options.visitedElements.add(element);
      const labels = (element as HTMLInputElement).labels || [];
      if (labels.length) return getAccessibleNameFromAssociatedLabels(labels, options);
      const usePlaceholder =
        (tagName === 'INPUT' && ['text', 'password', 'number', 'search', 'tel', 'email', 'url'].includes(input.type)) ||
        tagName === 'TEXTAREA';
      const placeholder = element.getAttribute('placeholder') || '';
      const title = element.getAttribute('title') || '';
      if (!usePlaceholder || title) return title;
      return placeholder;
    }
    if (!labelledBy && (tagName === 'FIELDSET' || tagName === 'FIGURE' || tagName === 'TABLE')) {
      options.visitedElements.add(element);
      const captionTag = tagName === 'FIELDSET' ? 'LEGEND' : tagName === 'FIGURE' ? 'FIGCAPTION' : 'CAPTION';
      for (let child = element.firstElementChild; child; child = child.nextElementSibling) {
        if (elementSafeTagName(child) === captionTag) {
          return getTextAlternativeInternal(child, {
            ...childOptions,
            embeddedInNativeTextAlternative: { element: child, hidden: isElementHiddenForAria(child) }
          });
        }
      }
      if (tagName === 'TABLE') {
        const summary = element.getAttribute('summary') || '';
        if (summary) return summary;
      } else {
        return element.getAttribute('title') || '';
      }
    }
    if (tagName === 'IMG' || tagName === 'AREA') {
      options.visitedElements.add(element);
      const alt = element.getAttribute('alt') || '';
      if (trimFlatString(alt)) return alt;
      return element.getAttribute('title') || '';
    }
    if (tagName === 'SVG' || (element as SVGElement).ownerSVGElement) {
      options.visitedElements.add(element);
      for (let child = element.firstElementChild; child; child = child.nextElementSibling) {
        if (elementSafeTagName(child) === 'TITLE' && (child as SVGElement).ownerSVGElement) {
          return getTextAlternativeInternal(child, {
            ...childOptions,
            embeddedInLabelledBy: { element: child, hidden: isElementHiddenForAria(child) }
          });
        }
      }
    }
    if ((element as SVGElement).ownerSVGElement && tagName === 'A') {
      const title = element.getAttribute('xlink:title') || '';
      if (trimFlatString(title)) {
        options.visitedElements.add(element);
        return title;
      }
    }
  }

  const nameFromSummary = tagName === 'SUMMARY' && !['presentation', 'none'].includes(role);
  if (
    allowsNameFromContent(role, options.embeddedInTargetElement === 'descendant') ||
    nameFromSummary ||
    !!options.embeddedInLabelledBy ||
    !!options.embeddedInLabel ||
    !!options.embeddedInNativeTextAlternative
  ) {
    options.visitedElements.add(element);
    const text = innerAccumulatedElementText(element, childOptions);
    const maybeTrimmed = options.embeddedInTargetElement === 'self' ? trimFlatString(text) : text;
    if (maybeTrimmed) return text;
  }

  if (!['presentation', 'none'].includes(role) || tagName === 'IFRAME' || tagName === 'FRAME') {
    options.visitedElements.add(element);
    const title = element.getAttribute('title') || '';
    if (trimFlatString(title)) return title;
  }
  options.visitedElements.add(element);
  return '';
}

function innerAccumulatedElementText(element: Element, options: NameOptions): string {
  const tokens: string[] = [];
  const skipNotRenderedText = !isEmbeddedInHiddenReferenceTraversal(options);
  const visit = (node: Node, skipSlotted: boolean) => {
    if (skipSlotted && (node as Element | Text).assignedSlot) return;
    if (node.nodeType === 1) {
      const display = getElementComputedStyle(node as Element)?.display || 'inline';
      let token = getTextAlternativeInternal(node as Element, options);
      if (display !== 'inline' || node.nodeName === 'BR') token = ' ' + token + ' ';
      tokens.push(token);
    } else if (node.nodeType === 3) {
      if (skipNotRenderedText && isTextNodeNotRendered(node as Text)) return;
      tokens.push(node.textContent || '');
    }
  };
  tokens.push(getCSSContent(element, '::before') || '');
  const content = getCSSContent(element);
  if (content !== undefined) {
    tokens.push(content);
  } else {
    const assignedNodes = element.nodeName === 'SLOT' ? (element as HTMLSlotElement).assignedNodes() : [];
    if (assignedNodes.length) {
      for (const child of assignedNodes) visit(child, false);
    } else {
      for (let child = element.firstChild; child; child = child.nextSibling) visit(child, true);
      if (element.shadowRoot) {
        for (let child = element.shadowRoot.firstChild; child; child = child.nextSibling) visit(child, true);
      }
      for (const owned of getIdRefs(element, element.getAttribute('aria-owns'))) visit(owned, true);
    }
  }
  tokens.push(getCSSContent(element, '::after') || '');
  return tokens.join('');
}

/** Accessible name as getByRole({ name }) compares it (already whitespace-normalised). */
export function getAccessibleName(element: Element): string {
  const cached = caches?.name.get(element);
  if (cached !== undefined) return cached;
  let name = '';
  if (!NAMING_PROHIBITED_FOR_NAME.includes(getAriaRole(element) || '')) {
    name = normalizeWhiteSpace(
      asFlatString(
        getTextAlternativeInternal(element, {
          visitedElements: new Set(),
          embeddedInTargetElement: 'self'
        })
      )
    );
  }
  caches?.name.set(element, name);
  return name;
}

const NAMING_PROHIBITED_FOR_NAME = [
  'caption', 'code', 'definition', 'deletion', 'emphasis', 'generic', 'insertion', 'mark', 'paragraph',
  'presentation', 'strong', 'subscript', 'suggestion', 'superscript', 'term', 'time'
];

// ─────────────────────────────────────────────────────────────────────────────
// Text and labels (selectorUtils.ts): getByText / getByLabel
// ─────────────────────────────────────────────────────────────────────────────

export interface ElementText {
  full: string;
  normalized: string;
}

function shouldSkipForTextMatching(element: Element): boolean {
  const doc = element.ownerDocument;
  return (
    element.nodeName === 'SCRIPT' ||
    element.nodeName === 'NOSCRIPT' ||
    element.nodeName === 'STYLE' ||
    (!!doc.head && doc.head.contains(element))
  );
}

export function elementText(root: Element | ShadowRoot): ElementText {
  const cached = caches?.text.get(root);
  if (cached) return cached;
  let value: ElementText = { full: '', normalized: '' };
  const el = root.nodeType === 1 ? (root as Element) : null;
  if (!el || !shouldSkipForTextMatching(el)) {
    if (el instanceof HTMLInputElement && ['submit', 'button', 'reset'].includes(el.type)) {
      value = { full: el.value, normalized: normalizeWhiteSpace(el.value) };
    } else {
      for (let child = root.firstChild; child; child = child.nextSibling) {
        if (child.nodeType === Node.TEXT_NODE) value.full += child.nodeValue || '';
        else if (child.nodeType === Node.ELEMENT_NODE) value.full += elementText(child as Element).full;
      }
      if (el?.shadowRoot) value.full += elementText(el.shadowRoot).full;
      if (value.full) value.normalized = normalizeWhiteSpace(value.full);
    }
  }
  caches?.text.set(root, value);
  return value;
}

export type TextMatcher = (text: ElementText) => boolean;

/** getByText / getByLabel matcher: lax = case-insensitive substring, exact = equal normalised text. */
export function createTextMatcher(wanted: string, exact: boolean): TextMatcher {
  const w = normalizeWhiteSpace(wanted);
  if (exact) return (t) => t.normalized === w;
  const lower = w.toLowerCase();
  return (t) => t.normalized.toLowerCase().includes(lower);
}

export function elementMatchesText(element: Element, matcher: TextMatcher): 'none' | 'self' | 'selfAndChildren' {
  if (shouldSkipForTextMatching(element)) return 'none';
  if (!matcher(elementText(element))) return 'none';
  for (let child = element.firstChild; child; child = child.nextSibling) {
    if (child.nodeType === Node.ELEMENT_NODE && matcher(elementText(child as Element))) return 'selfAndChildren';
  }
  if (element.shadowRoot && matcher(elementText(element.shadowRoot))) return 'selfAndChildren';
  return 'self';
}

export function getElementLabels(element: Element): ElementText[] {
  const labels = getAriaLabelledByElements(element);
  if (labels) return labels.map((label) => elementText(label));
  const ariaLabel = element.getAttribute('aria-label');
  if (ariaLabel !== null && !!ariaLabel.trim()) return [{ full: ariaLabel, normalized: normalizeWhiteSpace(ariaLabel) }];
  const isNonHiddenInput = element.nodeName === 'INPUT' && (element as HTMLInputElement).type !== 'hidden';
  if (['BUTTON', 'METER', 'OUTPUT', 'PROGRESS', 'SELECT', 'TEXTAREA'].includes(element.nodeName) || isNonHiddenInput) {
    const labels2 = (element as HTMLInputElement).labels;
    if (labels2) return [...labels2].map((label) => elementText(label));
  }
  return [];
}
