import type { LocatorResult } from '../types/module';

function escapeAttrValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function escapeSingleQuote(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function escapeCssIdent(ident: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(ident);
  }
  return ident.replace(/[^a-zA-Z0-9_-]/g, '\\$&');
}

export function countCssMatches(doc: Document, selector: string): number {
  try {
    return doc.querySelectorAll(selector).length;
  } catch {
    return 0;
  }
}

export function computeCssSelector(el: Element, doc: Document): string {
  const testId =
    el.getAttribute('data-testid') ||
    el.getAttribute('data-cy') ||
    el.getAttribute('data-test');

  if (el.getAttribute('data-testid')) {
    const sel = `[data-testid="${escapeAttrValue(el.getAttribute('data-testid')!)}"]`;
    if (countCssMatches(doc, sel) === 1) return sel;
  }
  if (testId) {
    const attrName = el.hasAttribute('data-cy')
      ? 'data-cy'
      : el.hasAttribute('data-test')
        ? 'data-test'
        : 'data-testid';
    const sel = `[${attrName}="${escapeAttrValue(testId)}"]`;
    if (countCssMatches(doc, sel) === 1) return sel;
  }

  if (el.id) {
    const idSel = `#${escapeCssIdent(el.id)}`;
    if (countCssMatches(doc, idSel) === 1) return idSel;
  }

  const nameAttr = el.getAttribute('name');
  if (nameAttr) {
    const sel = `${el.tagName.toLowerCase()}[name="${escapeAttrValue(nameAttr)}"]`;
    if (countCssMatches(doc, sel) === 1) return sel;
  }

  const parts: string[] = [];
  let current: Element | null = el;

  while (current && current.nodeType === Node.ELEMENT_NODE && current !== doc.body) {
    const tag = current.tagName.toLowerCase();
    if (current.id) {
      const idPart = `#${escapeCssIdent(current.id)}`;
      parts.unshift(idPart);
      const candidate = parts.join(' > ');
      if (countCssMatches(doc, candidate) === 1) return candidate;
      break;
    }

    const parent: Element | null = current.parentElement;
    if (!parent) {
      parts.unshift(tag);
      break;
    }

    const sameTagSiblings = Array.from(parent.children).filter(
      (child) => child.tagName === current!.tagName
    );
    const segment =
      sameTagSiblings.length > 1
        ? `${tag}:nth-of-type(${sameTagSiblings.indexOf(current) + 1})`
        : tag;
    parts.unshift(segment);

    const candidate = parts.join(' > ');
    if (countCssMatches(doc, candidate) === 1) {
      return candidate;
    }
    current = parent;
  }

  return parts.join(' > ') || el.tagName.toLowerCase();
}

export function computeXPath(el: Element, doc: Document): string {
  const testId = el.getAttribute('data-testid');
  if (testId) {
    return `//*[@data-testid="${escapeAttrValue(testId)}"]`;
  }
  if (el.id) {
    return `//*[@id="${escapeAttrValue(el.id)}"]`;
  }

  const segments: string[] = [];
  let current: Element | null = el;
  while (current && current.nodeType === Node.ELEMENT_NODE) {
    const tag = current.tagName.toLowerCase();
    const parent: Element | null = current.parentElement;
    if (!parent) {
      segments.unshift(tag);
      break;
    }
    const siblings = Array.from(parent.children).filter(
      (c) => c.tagName === current!.tagName
    );
    const idx = siblings.length > 1 ? `[${siblings.indexOf(current) + 1}]` : '';
    segments.unshift(`${tag}${idx}`);
    if (current === doc.body) break;
    current = parent;
  }
  return `//${segments.join('/')}`;
}

function getAccessibleLabel(el: Element, doc: Document): string | null {
  const ariaLabel = el.getAttribute('aria-label')?.trim();
  if (ariaLabel) return ariaLabel;

  if (el.id) {
    const label = doc.querySelector(`label[for="${escapeCssIdent(el.id)}"]`);
    const labelText = label?.textContent?.trim();
    if (labelText) return labelText;
  }

  const wrappingLabel = el.closest('label');
  const wrappedText = wrappingLabel?.textContent?.trim();
  if (wrappedText) return wrappedText;

  return null;
}

function getImplicitRole(el: Element): string | null {
  const explicit = el.getAttribute('role')?.trim();
  if (explicit) return explicit;
  const tag = el.tagName.toLowerCase();
  if (tag === 'button') return 'button';
  if (tag === 'a' && el.hasAttribute('href')) return 'link';
  if (tag === 'select') return 'combobox';
  if (tag === 'textarea') return 'textbox';
  if (tag === 'input') {
    const type = (el.getAttribute('type') || 'text').toLowerCase();
    if (type === 'checkbox') return 'checkbox';
    if (type === 'radio') return 'radio';
    if (type === 'submit' || type === 'button') return 'button';
    return 'textbox';
  }
  return null;
}

export function generateLocators(el: Element, doc: Document = el.ownerDocument): LocatorResult {
  const css = computeCssSelector(el, doc);
  const xpath = computeXPath(el, doc);
  const matchCount = countCssMatches(doc, css);

  const testId = el.getAttribute('data-testid');
  const dataCy = el.getAttribute('data-cy');
  const placeholder = el.getAttribute('placeholder')?.trim();
  const label = getAccessibleLabel(el, doc);
  const role = getImplicitRole(el);
  const shortText = el.textContent?.trim().replace(/\s+/g, ' ');

  let playwright: string;
  if (testId) {
    playwright = `page.getByTestId('${escapeSingleQuote(testId)}')`;
  } else if (role && (label || (shortText && shortText.length <= 40))) {
    const name = label || shortText!;
    playwright = `page.getByRole('${role}', { name: '${escapeSingleQuote(name)}' })`;
  } else if (label) {
    playwright = `page.getByLabel('${escapeSingleQuote(label)}')`;
  } else if (placeholder) {
    playwright = `page.getByPlaceholder('${escapeSingleQuote(placeholder)}')`;
  } else if (shortText && shortText.length > 0 && shortText.length <= 40) {
    playwright = `page.getByText('${escapeSingleQuote(shortText)}')`;
  } else {
    playwright = `page.locator('${escapeSingleQuote(css)}')`;
  }

  let cypress: string;
  if (dataCy) {
    cypress = `cy.get('[data-cy="${escapeAttrValue(dataCy)}"]')`;
  } else if (testId) {
    cypress = `cy.get('[data-testid="${escapeAttrValue(testId)}"]')`;
  } else {
    cypress = `cy.get('${escapeSingleQuote(css)}')`;
  }

  return {
    tagName: el.tagName.toLowerCase(),
    playwright,
    cypress,
    css,
    xpath,
    matchCount
  };
}
