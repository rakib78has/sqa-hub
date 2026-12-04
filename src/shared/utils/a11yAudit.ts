import type { A11yIssue } from '../types/module';
import { computeCssSelector } from './selectorEngine';

export interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

export function parseCssColor(input: string): RgbaColor | null {
  const trimmed = input.trim().toLowerCase();
  if (!trimmed || trimmed === 'transparent') {
    return { r: 0, g: 0, b: 0, a: 0 };
  }

  const hexMatch = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(trimmed);
  if (hexMatch) {
    const raw = hexMatch[1];
    if (raw.length === 3) {
      return {
        r: parseInt(raw[0] + raw[0], 16),
        g: parseInt(raw[1] + raw[1], 16),
        b: parseInt(raw[2] + raw[2], 16),
        a: 1
      };
    }
    return {
      r: parseInt(raw.slice(0, 2), 16),
      g: parseInt(raw.slice(2, 4), 16),
      b: parseInt(raw.slice(4, 6), 16),
      a: 1
    };
  }

  const rgbMatch = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)$/.exec(
    trimmed
  );
  if (rgbMatch) {
    return {
      r: Math.min(255, Number(rgbMatch[1])),
      g: Math.min(255, Number(rgbMatch[2])),
      b: Math.min(255, Number(rgbMatch[3])),
      a: rgbMatch[4] !== undefined ? Math.min(1, Math.max(0, Number(rgbMatch[4]))) : 1
    };
  }

  return null;
}

export function relativeLuminance(color: RgbaColor): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(color.r) + 0.7152 * toLinear(color.g) + 0.0722 * toLinear(color.b);
}

export function contrastRatio(fg: RgbaColor, bg: RgbaColor): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

function getEffectiveBackground(el: Element, win: Window): RgbaColor {
  let current: Element | null = el;
  while (current) {
    const bgStr = win.getComputedStyle(current).backgroundColor;
    const parsed = parseCssColor(bgStr);
    if (parsed && parsed.a > 0.1) {
      return parsed;
    }
    current = current.parentElement;
  }
  return { r: 255, g: 255, b: 255, a: 1 };
}

export function getFocusableElements(doc: Document): Element[] {
  const candidates = doc.querySelectorAll(
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
  );
  return Array.from(candidates);
}

export function runDomA11yAudit(doc: Document, win: Window = window): A11yIssue[] {
  const issues: A11yIssue[] = [];

  if (!doc.documentElement.getAttribute('lang')?.trim()) {
    issues.push({
      kind: 'missing-lang',
      severity: 'warning',
      message: 'Missing lang attribute on <html> element',
      selector: 'html'
    });
  }

  doc.querySelectorAll('img').forEach((img) => {
    if (!img.hasAttribute('alt')) {
      issues.push({
        kind: 'missing-alt',
        severity: 'error',
        message: 'Image is missing alt attribute',
        selector: computeCssSelector(img, doc),
        detail: img.getAttribute('src') || ''
      });
    }
  });

  doc.querySelectorAll('input, select, textarea').forEach((ctrl) => {
    const type = (ctrl.getAttribute('type') || '').toLowerCase();
    if (type === 'hidden' || type === 'submit' || type === 'button') return;

    const id = ctrl.getAttribute('id');
    const hasForLabel = id ? Boolean(doc.querySelector(`label[for="${CSS.escape ? CSS.escape(id) : id}"]`)) : false;
    const hasWrappingLabel = Boolean(ctrl.closest('label'));
    const hasAria = Boolean(ctrl.getAttribute('aria-label') || ctrl.getAttribute('aria-labelledby'));

    if (!hasForLabel && !hasWrappingLabel && !hasAria) {
      issues.push({
        kind: 'unlabeled-input',
        severity: 'error',
        message: 'Form control has no associated <label> or aria-label',
        selector: computeCssSelector(ctrl, doc)
      });
    }
  });

  let prevHeadingLevel = 0;
  doc.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach((heading) => {
    const level = Number(heading.tagName.slice(1));
    if (prevHeadingLevel > 0 && level > prevHeadingLevel + 1) {
      issues.push({
        kind: 'heading-skip',
        severity: 'warning',
        message: `Heading level skipped from h${prevHeadingLevel} to h${level}`,
        selector: computeCssSelector(heading, doc)
      });
    }
    prevHeadingLevel = level;
  });

  const textSelectors = 'p, span, a, button, label, h1, h2, h3, h4, li, td, th';
  const checked = new Set<Element>();
  doc.querySelectorAll(textSelectors).forEach((el) => {
    if (checked.has(el) || el.closest('#sqa-hub-shadow-root')) return;
    checked.add(el);

    const directText = Array.from(el.childNodes)
      .filter((n) => n.nodeType === Node.TEXT_NODE)
      .map((n) => n.textContent?.trim() || '')
      .join('');
    if (!directText) return;

    const style = win.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return;

    const fg = parseCssColor(style.color);
    const bg = getEffectiveBackground(el, win);
    if (!fg || fg.a === 0) return;

    const ratio = contrastRatio(fg, bg);
    const fontSize = parseFloat(style.fontSize || '14');
    const isLargeText = fontSize >= 24 || (fontSize >= 18.66 && Number(style.fontWeight) >= 700);
    const threshold = isLargeText ? 3.0 : 4.5;

    if (ratio < threshold) {
      issues.push({
        kind: 'contrast',
        severity: 'warning',
        message: `Low color contrast (${ratio}:1 < ${threshold}:1 WCAG AA)`,
        selector: computeCssSelector(el, doc),
        detail: directText.slice(0, 40)
      });
    }
  });

  return issues;
}
