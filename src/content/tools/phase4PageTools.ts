import type {
  DeadClickEvent,
  FlightStepEvent,
  LayoutStabilityReport,
  SpaLeakSnapshot,
  SwAndCacheInfo,
  VisualEmulationConfig
} from '../../shared/types/module';
import {
  computeCssSelector,
  generateLocatorsBatch,
  getTestIdAttribute
} from '../../shared/utils/selectorEngine';
import {
  generatePomClass,
  toCamelIdentifier,
  type PomFieldInput
} from '../../shared/utils/pomGenerator';
import { COLORBLIND_FILTER_ID, overlayAttr } from '../../shared/testids';

function setControlValue(
  el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
  value: string
): void {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : el instanceof HTMLSelectElement
        ? HTMLSelectElement.prototype
        : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) setter.call(el, value);
  else el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

export function fillSandboxCardFields(number: string, exp: string, cvv: string): number {
  const inputs = Array.from(document.querySelectorAll<HTMLInputElement>('input')).filter(
    (el) => !el.closest('#sqa-hub-shadow-root') && !el.disabled
  );
  let filled = 0;

  for (const input of inputs) {
    const hint = `${input.name} ${input.id} ${input.placeholder} ${input.getAttribute('autocomplete') || ''}`.toLowerCase();
    if (hint.includes('cvv') || hint.includes('cvc') || hint.includes('csc') || hint.includes('security')) {
      setControlValue(input, cvv);
      filled++;
    } else if (hint.includes('exp') || hint.includes('mm/yy') || hint.includes('mm / yy')) {
      setControlValue(input, exp);
      filled++;
    } else if (hint.includes('card') || hint.includes('cc-num') || hint.includes('pan')) {
      setControlValue(input, number);
      filled++;
    }
  }
  return filled;
}

export function pasteOtpOnPageFields(otp: string): number {
  const inputs = Array.from(document.querySelectorAll<HTMLInputElement>('input')).filter(
    (el) => !el.closest('#sqa-hub-shadow-root') && !el.disabled
  );

  const otpBoxes = inputs.filter((el) => {
    const hint = `${el.name} ${el.id} ${el.placeholder} ${el.getAttribute('autocomplete') || ''}`.toLowerCase();
    return hint.includes('otp') || hint.includes('code') || hint.includes('pin') || hint.includes('one-time');
  });

  if (otpBoxes.length >= 4 && otpBoxes.every((b) => b.maxLength === 1)) {
    otp.split('').slice(0, otpBoxes.length).forEach((ch, idx) => setControlValue(otpBoxes[idx], ch));
    return Math.min(otp.length, otpBoxes.length);
  }

  const target = otpBoxes[0] ?? (document.activeElement instanceof HTMLInputElement ? document.activeElement : null);
  if (target) {
    setControlValue(target, otp);
    return 1;
  }
  return 0;
}

export function generatePomFromActivePage(
  framework: 'playwright' | 'cypress' | 'selenium'
): { code: string; flakyWarnings: string[]; elementCount: number } {
  const elements = Array.from(
    document.querySelectorAll('button, input:not([type="hidden"]), select, textarea, a[href]')
  ).filter((el) => !el.closest('#sqa-hub-shadow-root'));

  const picked = elements.slice(0, 30);
  const locators = generateLocatorsBatch(picked, document);
  const fields: PomFieldInput[] = picked.map((el, idx) => {
    const rawName =
      el.getAttribute(getTestIdAttribute()) ||
      el.getAttribute('data-testid') ||
      el.getAttribute('name') ||
      el.id ||
      el.textContent?.trim().slice(0, 24) ||
      `${el.tagName.toLowerCase()}${idx + 1}`;
    return {
      propName: toCamelIdentifier(rawName, idx + 1),
      locator: locators[idx]
    };
  });

  const out = generatePomClass(fields, framework, 'GeneratedPage');
  return { ...out, elementCount: fields.length };
}

export function runCsvRowOnActivePage(
  row: Record<string, string>,
  submitAfterFill = false
): { filled: number; submitted: boolean } {
  const controls = Array.from(
    document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
      'input, textarea, select'
    )
  ).filter((c) => !c.closest('#sqa-hub-shadow-root') && !c.disabled);

  let filled = 0;
  for (const [colKey, colVal] of Object.entries(row)) {
    const targetKey = colKey.trim().toLowerCase();
    const match = controls.find((c) => {
      const attrs = [
        c.getAttribute('data-testid'),
        c.id,
        c.getAttribute('name'),
        c.getAttribute('placeholder')
      ]
        .filter(Boolean)
        .map((s) => s!.toLowerCase());
      return attrs.some((a) => a === targetKey || a.includes(targetKey));
    });
    if (match) {
      setControlValue(match, colVal);
      filled++;
    }
  }

  let submitted = false;
  if (submitAfterFill) {
    const btn = document.querySelector<HTMLElement>(
      'button[type="submit"], input[type="submit"], [data-cy*="submit"], [data-testid*="submit"]'
    );
    if (btn && !btn.closest('#sqa-hub-shadow-root')) {
      btn.click();
      submitted = true;
    }
  }

  return { filled, submitted };
}

export function scanLayoutStability(): LayoutStabilityReport {
  const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
  const horizontalOverflowElements: LayoutStabilityReport['horizontalOverflowElements'] = [];
  const highZIndexElements: LayoutStabilityReport['highZIndexElements'] = [];
  const smallTouchTargets: LayoutStabilityReport['smallTouchTargets'] = [];

  document.querySelectorAll('*').forEach((el) => {
    if (el.closest('#sqa-hub-shadow-root')) return;
    const tag = el.tagName.toLowerCase();
    if (['html', 'head', 'script', 'style', 'meta', 'link'].includes(tag)) return;

    const cs = window.getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return;

    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    if (rect.right > viewportWidth + 1 || rect.left < -1) {
      const overflowPx = Math.round(Math.max(rect.right - viewportWidth, -rect.left));
      horizontalOverflowElements.push({
        selector: computeCssSelector(el, document),
        overflowPx,
        zIndex: cs.zIndex
      });
    }

    const zVal = Number(cs.zIndex);
    if (!Number.isNaN(zVal) && zVal >= 10) {
      highZIndexElements.push({
        selector: computeCssSelector(el, document),
        zIndex: zVal
      });
    }

    if (['button', 'a', 'input', 'select'].includes(tag)) {
      if (rect.width < 44 || rect.height < 44) {
        smallTouchTargets.push({
          selector: computeCssSelector(el, document),
          width: Math.round(rect.width),
          height: Math.round(rect.height)
        });
      }
    }
  });

  return {
    viewportWidth,
    horizontalOverflowElements: horizontalOverflowElements.slice(0, 25),
    highZIndexElements: highZIndexElements.sort((a, b) => b.zIndex - a.zIndex).slice(0, 15),
    smallTouchTargets: smallTouchTargets.slice(0, 25)
  };
}

export function getSpaLeakSnapshot(): SpaLeakSnapshot {
  const perfMem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
  return {
    url: window.location.href,
    domNodes: document.querySelectorAll('*').length,
    usedHeapMb: perfMem ? Number((perfMem.usedJSHeapSize / (1024 * 1024)).toFixed(2)) : null,
    timestamp: Date.now()
  };
}

export async function inspectSwAndCaches(): Promise<SwAndCacheInfo> {
  let swCount = 0;
  let cacheNames: string[] = [];
  if (navigator.serviceWorker?.getRegistrations) {
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      swCount = regs.length;
    } catch {
      // Ignore restricted context
    }
  }
  if (typeof caches !== 'undefined' && caches.keys) {
    try {
      cacheNames = await caches.keys();
    } catch {
      // Ignore cache error
    }
  }
  return { swCount, cacheNames };
}

export async function bustSwAndCaches(): Promise<{ unregistered: number; clearedCaches: number }> {
  let unregistered = 0;
  let clearedCaches = 0;
  if (navigator.serviceWorker?.getRegistrations) {
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      for (const r of regs) {
        if (await r.unregister()) unregistered++;
      }
    } catch {
      // Ignore error
    }
  }
  if (typeof caches !== 'undefined' && caches.keys) {
    try {
      const keys = await caches.keys();
      for (const k of keys) {
        if (await caches.delete(k)) clearedCaches++;
      }
    } catch {
      // Ignore error
    }
  }
  return { unregistered, clearedCaches };
}

const COLOR_MATRICES: Record<Exclude<VisualEmulationConfig['colorBlindness'], 'none'>, string> = {
  protanopia:
    '0.567,0.433,0,0,0 0.558,0.442,0,0,0 0,0.242,0.758,0,0 0,0,0,1,0',
  deuteranopia:
    '0.625,0.375,0,0,0 0.7,0.3,0,0,0 0,0.3,0.7,0,0 0,0,0,1,0',
  tritanopia:
    '0.95,0.05,0,0,0 0,0.433,0.567,0,0 0,0.475,0.525,0,0 0,0,0,1,0'
};

export class Phase4PageController {
  private shadowRoot: ShadowRoot;
  private flightEnabled = false;
  private deadClickEnabled = false;
  private overflowEnabled = false;

  private overflowLayer: HTMLDivElement | null = null;
  private deadToast: HTMLDivElement | null = null;
  private emulationStyle: HTMLStyleElement | null = null;
  private svgFilterEl: SVGSVGElement | null = null;
  private clickTimes = new Map<Element, { count: number; lastTs: number }>();

  private onFlightStep: (step: FlightStepEvent) => void;
  private onDeadClick: (ev: DeadClickEvent) => void;

  constructor(
    shadowRoot: ShadowRoot,
    onFlightStep: (step: FlightStepEvent) => void,
    onDeadClick: (ev: DeadClickEvent) => void
  ) {
    this.shadowRoot = shadowRoot;
    this.onFlightStep = onFlightStep;
    this.onDeadClick = onDeadClick;
  }

  public setState(opts: {
    flightEnabled: boolean;
    deadClickEnabled: boolean;
    overflowEnabled: boolean;
    visualEnabled: boolean;
    visualConfig: VisualEmulationConfig;
  }): void {
    if (this.flightEnabled !== opts.flightEnabled) {
      this.flightEnabled = opts.flightEnabled;
      if (opts.flightEnabled) this.mountFlight();
      else this.unmountFlight();
    }

    if (this.deadClickEnabled !== opts.deadClickEnabled) {
      this.deadClickEnabled = opts.deadClickEnabled;
      if (opts.deadClickEnabled) {
        document.addEventListener('click', this.onClickCheckDead, true);
      } else {
        document.removeEventListener('click', this.onClickCheckDead, true);
        this.deadToast?.remove();
        this.deadToast = null;
      }
    }

    if (this.overflowEnabled !== opts.overflowEnabled) {
      this.overflowEnabled = opts.overflowEnabled;
      if (opts.overflowEnabled) this.renderOverflowBoxes();
      else {
        this.overflowLayer?.remove();
        this.overflowLayer = null;
      }
    }

    this.applyVisualEmulation(opts.visualEnabled, opts.visualConfig);
  }

  private mountFlight(): void {
    document.addEventListener('click', this.onFlightClick, true);
    document.addEventListener('change', this.onFlightChange, true);
    window.addEventListener('hashchange', this.onFlightNav);
  }

  private unmountFlight(): void {
    document.removeEventListener('click', this.onFlightClick, true);
    document.removeEventListener('change', this.onFlightChange, true);
    window.removeEventListener('hashchange', this.onFlightNav);
  }

  private onFlightClick = (ev: MouseEvent): void => {
    const target = ev.target as Element | null;
    if (!target || target.closest('#sqa-hub-shadow-root')) return;
    this.onFlightStep({
      id: `flt-${Date.now()}`,
      action: 'click',
      target: computeCssSelector(target, document),
      detail: target.textContent?.trim().slice(0, 32) || undefined,
      timestamp: Date.now()
    });
  };

  private onFlightChange = (ev: Event): void => {
    const target = ev.target as HTMLInputElement | null;
    if (!target || target.closest('#sqa-hub-shadow-root')) return;
    const isPw = (target.type || '').toLowerCase() === 'password';
    this.onFlightStep({
      id: `flt-${Date.now()}`,
      action: 'input',
      target: computeCssSelector(target, document),
      detail: isPw ? '****' : target.value?.slice(0, 40),
      timestamp: Date.now()
    });
  };

  private onFlightNav = (): void => {
    this.onFlightStep({
      id: `flt-${Date.now()}`,
      action: 'navigate',
      target: window.location.href,
      timestamp: Date.now()
    });
  };

  private onClickCheckDead = (ev: MouseEvent): void => {
    const raw = ev.target as Element | null;
    const target = raw?.closest('button, a[href], [role="button"]');
    if (!target || target.closest('#sqa-hub-shadow-root')) return;

    const now = Date.now();
    const prev = this.clickTimes.get(target);
    const count = prev && now - prev.lastTs < 800 ? prev.count + 1 : 1;
    this.clickTimes.set(target, { count, lastTs: now });

    const selector = computeCssSelector(target, document);
    const text = target.textContent?.trim().slice(0, 40) || selector;

    if (count >= 3) {
      const rageEv: DeadClickEvent = {
        id: `dc-${now}`,
        kind: 'rage-click',
        selector,
        text,
        timestamp: now
      };
      this.onDeadClick(rageEv);
      this.showDeadBadge(`RAGE CLICK (${count}x): ${text}`);
      return;
    }

    const startHref = window.location.href;
    let domMutated = false;
    const obs = new MutationObserver((muts) => {
      if (muts.some((m) => !(m.target as Element).closest?.('#sqa-hub-shadow-root'))) {
        domMutated = true;
      }
    });
    if (document.body) {
      obs.observe(document.body, { childList: true, subtree: true, attributes: true });
    }

    setTimeout(() => {
      obs.disconnect();
      if (!domMutated && window.location.href === startHref) {
        const deadEv: DeadClickEvent = {
          id: `dc-${Date.now()}`,
          kind: 'dead-click',
          selector,
          text,
          timestamp: Date.now()
        };
        this.onDeadClick(deadEv);
        this.showDeadBadge(`DEAD CLICK: ${text}`);
      }
    }, 350);
  };

  private showDeadBadge(message: string): void {
    if (!this.deadToast) {
      this.deadToast = document.createElement('div');
      this.deadToast.setAttribute(overlayAttr.deadClickBadge, 'true');
      Object.assign(this.deadToast.style, {
        position: 'fixed',
        top: '12px',
        right: '12px',
        backgroundColor: '#7f1d1d',
        color: '#fecaca',
        border: '1px solid #ef4444',
        padding: '6px 10px',
        borderRadius: '6px',
        fontFamily: 'monospace',
        fontSize: '12px',
        fontWeight: '700',
        zIndex: '2147483647'
      });
      this.shadowRoot.appendChild(this.deadToast);
    }
    this.deadToast.textContent = message;
  }

  private renderOverflowBoxes(): void {
    this.overflowLayer?.remove();
    const report = scanLayoutStability();
    this.overflowLayer = document.createElement('div');
    this.overflowLayer.setAttribute(overlayAttr.overflowLayer, 'true');
    Object.assign(this.overflowLayer.style, {
      position: 'fixed',
      inset: '0',
      pointerEvents: 'none',
      zIndex: '2147483644'
    });

    for (const item of report.horizontalOverflowElements) {
      try {
        const el = document.querySelector(item.selector);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        const box = document.createElement('div');
        box.setAttribute('data-sqa-overflow-box', item.selector);
        Object.assign(box.style, {
          position: 'fixed',
          left: `${rect.left}px`,
          top: `${rect.top}px`,
          width: `${rect.width}px`,
          height: `${rect.height}px`,
          border: '2px solid #ef4444',
          backgroundColor: 'rgba(239,68,68,0.12)'
        });
        const label = document.createElement('span');
        label.textContent = `OVERFLOW +${item.overflowPx}px`;
        Object.assign(label.style, {
          position: 'absolute',
          top: '-16px',
          left: '0',
          backgroundColor: '#ef4444',
          color: '#fff',
          fontSize: '10px',
          fontWeight: '700',
          fontFamily: 'monospace',
          padding: '1px 4px'
        });
        box.appendChild(label);
        this.overflowLayer.appendChild(box);
      } catch {
        // Ignore query errors
      }
    }

    this.shadowRoot.appendChild(this.overflowLayer);
  }

  private applyVisualEmulation(enabled: boolean, cfg: VisualEmulationConfig): void {
    this.emulationStyle?.remove();
    this.emulationStyle = null;
    this.svgFilterEl?.remove();
    this.svgFilterEl = null;

    if (!enabled) return;

    const rules: string[] = [];
    if (cfg.reduceMotion) {
      rules.push(
        '*, *::before, *::after { animation-duration: 0.001ms !important; animation-iteration-count: 1 !important; transition-duration: 0.001ms !important; }'
      );
    }

    const htmlFilters: string[] = [];
    if (cfg.colorBlindness !== 'none') {
      const svgNS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(svgNS, 'svg');
      svg.setAttribute('width', '0');
      svg.setAttribute('height', '0');
      svg.style.position = 'absolute';
      const filter = document.createElementNS(svgNS, 'filter');
      filter.id = COLORBLIND_FILTER_ID;
      const matrix = document.createElementNS(svgNS, 'feColorMatrix');
      matrix.setAttribute('type', 'matrix');
      matrix.setAttribute('values', COLOR_MATRICES[cfg.colorBlindness]);
      filter.appendChild(matrix);
      svg.appendChild(filter);
      (document.head || document.documentElement).appendChild(svg);
      this.svgFilterEl = svg;
      htmlFilters.push(`url(#${COLORBLIND_FILTER_ID})`);
    }

    if (cfg.printPreview) {
      htmlFilters.push('grayscale(100%) contrast(1.05)');
    }
    if (cfg.darkInvert) {
      htmlFilters.push('invert(92%) hue-rotate(180deg)');
    }

    if (htmlFilters.length > 0) {
      rules.push(`html { filter: ${htmlFilters.join(' ')} !important; }`);
    }

    if (rules.length > 0) {
      const style = document.createElement('style');
      style.setAttribute(overlayAttr.visualEmuStyle, 'true');
      style.textContent = rules.join('\n');
      (document.head || document.documentElement).appendChild(style);
      this.emulationStyle = style;
    }
  }
}
