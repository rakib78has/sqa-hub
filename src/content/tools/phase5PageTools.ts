import type {
  I18nAuditReport,
  IdbAndBloatReport,
  KeyboardA11yIssue,
  KeyboardA11yReport,
  TestMatrixReport
} from '../../shared/types/module';
import { computeCssSelector } from '../../shared/utils/selectorEngine';
import {
  buildTestMatrixFromInputs,
  scanTextForI18nIssues,
  type FormFieldDescriptor
} from '../../shared/utils/phase5UiAndData';

function isVisibleElement(el: Element): boolean {
  const cs = window.getComputedStyle(el);
  if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

export function generateTestMatrixFromActivePage(): TestMatrixReport {
  const controls = Array.from(
    document.querySelectorAll('input, textarea, select')
  ) as Array<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>;

  const descriptors: FormFieldDescriptor[] = [];

  for (const el of controls) {
    if (el.closest('#sqa-hub-shadow-root')) continue;
    if (!isVisibleElement(el)) continue;

    const inputType =
      el instanceof HTMLInputElement
        ? (el.type || 'text').toLowerCase()
        : el instanceof HTMLSelectElement
          ? 'select'
          : 'textarea';

    if (['hidden', 'submit', 'button', 'reset', 'image'].includes(inputType)) {
      continue;
    }

    const name =
      el.getAttribute('name') ||
      el.id ||
      el.getAttribute('data-testid') ||
      el.getAttribute('placeholder') ||
      `field_${descriptors.length + 1}`;

    const minLength =
      'minLength' in el && typeof el.minLength === 'number' && el.minLength > 0
        ? el.minLength
        : undefined;
    const maxLength =
      'maxLength' in el && typeof el.maxLength === 'number' && el.maxLength > 0
        ? el.maxLength
        : undefined;

    descriptors.push({
      name,
      type: inputType,
      required: Boolean(el.required || el.getAttribute('aria-required') === 'true'),
      minLength,
      maxLength,
      selector: computeCssSelector(el, document)
    });

    if (descriptors.length >= 20) break;
  }

  return buildTestMatrixFromInputs(window.location.href, descriptors);
}

export function runI18nAuditOnActivePage(): I18nAuditReport {
  const candidates = Array.from(
    document.querySelectorAll('h1, h2, h3, h4, p, span, label, button, a, li, td, th, div')
  );
  const entries: Array<{ selector: string; text: string }> = [];

  for (const el of candidates) {
    if (el.closest('#sqa-hub-shadow-root')) continue;
    if (!isVisibleElement(el)) continue;

    // Extract direct text nodes when container has nested child elements to avoid duplicates
    let text = '';
    if (el.children.length === 0) {
      text = (el.textContent || '').trim();
    } else {
      const direct = Array.from(el.childNodes)
        .filter((n) => n.nodeType === Node.TEXT_NODE)
        .map((n) => n.textContent || '')
        .join(' ')
        .trim();
      text = direct;
    }

    if (text.length >= 2) {
      entries.push({
        selector: computeCssSelector(el, document),
        text
      });
    }
    if (entries.length >= 300) break;
  }

  const issues = scanTextForI18nIssues(entries);
  return {
    url: window.location.href,
    issueCount: issues.length,
    issues
  };
}

export function runKeyboardA11yAuditOnActivePage(): KeyboardA11yReport {
  const prevFocus = document.activeElement as HTMLElement | null;
  const tabbableSelector =
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  const tabbables = Array.from(document.querySelectorAll(tabbableSelector)).filter(
    (el): el is HTMLElement => !el.closest('#sqa-hub-shadow-root') && isVisibleElement(el)
  );

  const issues: KeyboardA11yIssue[] = [];

  // 1. Positive tabIndex anti-pattern & missing visible focus indicator
  for (const el of tabbables.slice(0, 30)) {
    const rawTabIdx = el.getAttribute('tabindex');
    if (rawTabIdx !== null && Number(rawTabIdx) > 0) {
      issues.push({
        kind: 'positive-tabindex',
        selector: computeCssSelector(el, document),
        detail: `tabindex="${rawTabIdx}" disrupts natural DOM focus order`
      });
    }

    try {
      el.focus({ preventScroll: true });
      const cs = window.getComputedStyle(el);
      const noOutline = cs.outlineStyle === 'none' || cs.outlineWidth === '0px';
      const noRing = cs.boxShadow === 'none' || !cs.boxShadow;
      if (noOutline && noRing) {
        issues.push({
          kind: 'missing-focus-indicator',
          selector: computeCssSelector(el, document),
          detail: 'Element removes focus outline without box-shadow indicator'
        });
      }
    } catch {
      // Ignore unfocusable element
    }
  }

  // Restore focus cleanly
  try {
    prevFocus?.focus?.({ preventScroll: true });
  } catch {
    // Ignore
  }

  // 2. Non-interactive elements wired as clickable without keyboard accessibility
  const nonInteractive = Array.from(document.querySelectorAll('div, span, img, p, li'));
  for (const el of nonInteractive.slice(0, 150)) {
    if (el.closest('#sqa-hub-shadow-root')) continue;
    if (!isVisibleElement(el)) continue;
    const cs = window.getComputedStyle(el);
    const hasPointerOrHandler = cs.cursor === 'pointer' || el.hasAttribute('onclick');
    const hasKeyboardSemantics = el.hasAttribute('tabindex') || el.getAttribute('role') === 'button';
    if (hasPointerOrHandler && !hasKeyboardSemantics) {
      issues.push({
        kind: 'clickable-non-interactive',
        selector: computeCssSelector(el, document),
        detail: '<' + el.tagName.toLowerCase() + '> looks clickable without role="button"/tabindex'
      });
    }
  }

  // 3. Modals without visible close/dismiss trigger (potential keyboard trap)
  const modals = Array.from(
    document.querySelectorAll('[role="dialog"], [aria-modal="true"]')
  ).filter((el) => !el.closest('#sqa-hub-shadow-root') && isVisibleElement(el));
  for (const modal of modals) {
    const closeControl = modal.querySelector(
      'button, [role="button"], [aria-label*="close" i], [data-dismiss]'
    );
    if (!closeControl) {
      issues.push({
        kind: 'potential-trap',
        selector: computeCssSelector(modal, document),
        detail: 'Visible dialog has no focusable close/dismiss control (keyboard trap risk)'
      });
    }
  }

  return {
    url: window.location.href,
    tabbableCount: tabbables.length,
    issues: issues.slice(0, 35)
  };
}

export async function runIdbAndBloatAuditOnActivePage(): Promise<IdbAndBloatReport> {
  let usageMb: number | null = null;
  let quotaMb: number | null = null;
  if (navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      if (typeof est.usage === 'number') {
        usageMb = Number((est.usage / (1024 * 1024)).toFixed(3));
      }
      if (typeof est.quota === 'number') {
        quotaMb = Number((est.quota / (1024 * 1024)).toFixed(1));
      }
    } catch {
      // Ignore storage estimate restriction
    }
  }

  let databases: Array<{ name: string; version?: number }> = [];
  const idbAny = indexedDB as unknown as {
    databases?: () => Promise<Array<{ name?: string; version?: number }>>;
  };
  if (idbAny?.databases) {
    try {
      const list = await idbAny.databases();
      databases = list
        .filter((d) => Boolean(d.name))
        .map((d) => ({ name: String(d.name), version: d.version }));
    } catch {
      // Ignore IndexedDB enumeration restriction
    }
  }

  const encoder = new TextEncoder();
  const pairs = document.cookie
    .split(';')
    .map((p) => p.trim())
    .filter(Boolean);

  let totalCookieHeaderBytes = 0;
  const bloatedCookies: Array<{ name: string; bytes: number }> = [];

  for (const pair of pairs) {
    const eq = pair.indexOf('=');
    const name = eq >= 0 ? pair.slice(0, eq).trim() : pair;
    const bytes = encoder.encode(pair).byteLength;
    totalCookieHeaderBytes += bytes + 2;
    if (bytes >= 512) {
      bloatedCookies.push({ name, bytes });
    }
  }

  return {
    url: window.location.href,
    usageMb,
    quotaMb,
    databases,
    totalCookieHeaderBytes,
    bloatedCookies,
    exceeds4KbLimit: totalCookieHeaderBytes >= 4096
  };
}
