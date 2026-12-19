import { generateLocators } from '../../shared/utils/selectorEngine';
import { overlayAttr } from '../../shared/testids';
import type { LocatorResult } from '../../shared/types/module';
import { DEFAULT_TEST_ID_ATTRIBUTE, normalizeTestIdAttribute } from '../../shared/utils/testIdAttribute';

const COLOR = {
  live: '#38bdf8',
  locked: '#f59e0b',
  ok: '#22c55e',
  warn: '#f59e0b',
  bad: '#ef4444',
  muted: '#94a3b8'
} as const;

/**
 * Copies text. Tries the async Clipboard API first (content scripts run in an isolated world, so
 * the page cannot replace it). The execCommand fallback writes the text from our own capturing
 * copy listener, so it still works when a modal's focus trap pulls focus away, and our data wins
 * over a page listener that rewrites the clipboard. It reports success only when that listener
 * really ran: a page that swallows the copy event gets "Copy failed", never a false "Copied!".
 */
async function copyToClipboard(text: string, scratchRoot: ShadowRoot): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the legacy path (http pages, denied permission, unfocused document) */
  }

  const previousFocus = document.activeElement as HTMLElement | null;
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  Object.assign(ta.style, { position: 'fixed', top: '0', left: '0', opacity: '0' });
  scratchRoot.appendChild(ta);

  let wroteOurText = false;
  const onCopy = (ev: ClipboardEvent) => {
    if (!ev.clipboardData) return;
    ev.clipboardData.setData('text/plain', text);
    ev.preventDefault();
    // Keep later page listeners from overwriting what we just set.
    ev.stopImmediatePropagation();
    wroteOurText = true;
  };
  window.addEventListener('copy', onCopy, true);

  try {
    ta.focus({ preventScroll: true });
    ta.select();
    const ok = document.execCommand('copy');
    return ok && wroteOurText;
  } catch {
    return false;
  } finally {
    window.removeEventListener('copy', onCopy, true);
    ta.remove();
    previousFocus?.focus?.({ preventScroll: true });
  }
}

/** Header badge: is the recommended Playwright locator unique? */
function uniquenessBadge(count: number): { text: string; color: string; title: string } {
  if (count === 1) return { text: '✓ Unique', color: COLOR.ok, title: 'The Playwright locator matches only this element' };
  if (count === 0) return { text: '✗ No match', color: COLOR.bad, title: 'The Playwright locator matches nothing on this page' };
  return { text: `⚠ ${count} matches`, color: COLOR.warn, title: `The Playwright locator matches ${count} elements` };
}

function countChip(count: number | null): { text: string; color: string; title: string } {
  if (count === null) return { text: 'n/a', color: COLOR.muted, title: 'Not applicable here' };
  if (count === 1) return { text: '✓ 1', color: COLOR.ok, title: 'Matches exactly one element' };
  if (count === 0) return { text: '0', color: COLOR.bad, title: 'Matches nothing on this page' };
  return { text: `⚠ ${count}`, color: COLOR.warn, title: `Matches ${count} elements` };
}

export class LocatorOverlayController {
  private shadowRoot: ShadowRoot;
  private locatorEnabled = false;
  private testIdEnabled = false;
  private testIdAttribute = DEFAULT_TEST_ID_ATTRIBUTE;
  private locked = false;
  private lastTarget: Element | null = null;
  /** Locators of lastTarget, reused by lock/unlock so they never recompute on a large page. */
  private lastResult: LocatorResult | null = null;
  private targetDetached = false;
  /** Shadow roots around lastTarget: their scroll events do not reach window (not composed). */
  private scrollRoots: ShadowRoot[] = [];
  private detachObserver: MutationObserver | null = null;
  private pendingTarget: Element | null = null;
  private moveFrame = 0;
  private repositionFrame = 0;

  private hoverBox: HTMLDivElement | null = null;
  private tooltipCard: HTMLDivElement | null = null;
  private testIdLayer: HTMLDivElement | null = null;

  constructor(shadowRoot: ShadowRoot) {
    this.shadowRoot = shadowRoot;
  }

  public setState(locatorEnabled: boolean, testIdEnabled: boolean, testIdAttribute: string = DEFAULT_TEST_ID_ATTRIBUTE): void {
    const attribute = normalizeTestIdAttribute(testIdAttribute);
    if (this.testIdAttribute !== attribute) {
      this.testIdAttribute = attribute;
      // The engine already reads the new attribute: redraw what was computed with the old one.
      if (this.testIdEnabled) this.renderTestIdHighlights();
      if (this.locatorEnabled && this.lastTarget?.isConnected && !this.targetDetached) {
        this.inspectElement(this.lastTarget);
      }
    }

    if (this.locatorEnabled !== locatorEnabled) {
      this.locatorEnabled = locatorEnabled;
      if (locatorEnabled) {
        this.mountLocator();
      } else {
        this.unmountLocator();
      }
    }

    if (this.testIdEnabled !== testIdEnabled) {
      this.testIdEnabled = testIdEnabled;
      if (testIdEnabled) {
        this.renderTestIdHighlights();
      } else {
        this.clearTestIdHighlights();
      }
    }
  }

  private mountLocator(): void {
    if (!this.hoverBox) {
      this.hoverBox = document.createElement('div');
      this.hoverBox.setAttribute(overlayAttr.locatorBox, 'true');
      Object.assign(this.hoverBox.style, {
        position: 'fixed',
        pointerEvents: 'none',
        border: `2px solid ${COLOR.live}`,
        backgroundColor: 'rgba(56, 189, 248, 0.12)',
        borderRadius: '4px',
        zIndex: '2147483645',
        display: 'none'
      });
      this.shadowRoot.appendChild(this.hoverBox);
    }

    if (!this.tooltipCard) {
      this.tooltipCard = document.createElement('div');
      this.tooltipCard.setAttribute(overlayAttr.locatorCard, 'true');
      Object.assign(this.tooltipCard.style, {
        position: 'fixed',
        bottom: '16px',
        right: '16px',
        width: '380px',
        maxWidth: 'calc(100vw - 32px)',
        backgroundColor: '#0f172a',
        color: '#e2e8f0',
        border: `1px solid ${COLOR.live}`,
        borderRadius: '10px',
        padding: '12px',
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: '12px',
        lineHeight: '1.45',
        boxShadow: '0 10px 30px rgba(0,0,0,0.45)',
        zIndex: '2147483647',
        pointerEvents: 'auto'
      });
      this.tooltipCard.innerHTML =
        '<div style="color:#38bdf8;font-weight:700;margin-bottom:4px;">SQA Hub Locator Inspector</div><div style="color:#94a3b8;">Hover any element. Alt+Click or use Lock to freeze/copy.</div>';
      this.shadowRoot.appendChild(this.tooltipCard);
    }

    document.addEventListener('mousemove', this.onMouseMove, true);
    // Pointer moving into an iframe stops mousemove in this document; mouseover still targets the <iframe>.
    document.addEventListener('mouseover', this.onMouseMove, true);
    document.addEventListener('mousedown', this.onAltMouseDown, true);
    document.addEventListener('click', this.onAltClick, true);
    document.addEventListener('keydown', this.onKeyDown, true);
    window.addEventListener('scroll', this.onViewportChange, { capture: true, passive: true });
    window.addEventListener('resize', this.onViewportChange, { passive: true });
  }

  private unmountLocator(): void {
    document.removeEventListener('mousemove', this.onMouseMove, true);
    document.removeEventListener('mouseover', this.onMouseMove, true);
    document.removeEventListener('mousedown', this.onAltMouseDown, true);
    document.removeEventListener('click', this.onAltClick, true);
    document.removeEventListener('keydown', this.onKeyDown, true);
    window.removeEventListener('scroll', this.onViewportChange, true);
    window.removeEventListener('resize', this.onViewportChange);
    cancelAnimationFrame(this.moveFrame);
    cancelAnimationFrame(this.repositionFrame);
    this.moveFrame = 0;
    this.repositionFrame = 0;
    this.pendingTarget = null;
    this.locked = false;
    this.bindScrollRoots(null);
    this.stopDetachWatch();
    this.lastTarget = null;
    this.lastResult = null;
    this.targetDetached = false;
    this.hoverBox?.remove();
    this.tooltipCard?.remove();
    this.hoverBox = null;
    this.tooltipCard = null;
  }

  /**
   * Real element under the pointer. Uses composedPath() so elements inside open shadow roots
   * are reachable, and ignores events that come from the hub's own overlay.
   */
  private resolveTarget(ev: Event): Element | null {
    const path = ev.composedPath();
    if (path.includes(this.shadowRoot.host)) return null;
    const first = path.find((n): n is Element => n instanceof Element);
    return first ?? null;
  }

  private onMouseMove = (ev: MouseEvent): void => {
    if (!this.locatorEnabled || this.locked) return;
    const target = this.resolveTarget(ev);
    if (!target) return;

    // Coalesce bursts of mousemove into one inspection per animation frame.
    this.pendingTarget = target;
    if (this.moveFrame) return;
    this.moveFrame = requestAnimationFrame(() => {
      this.moveFrame = 0;
      const next = this.pendingTarget;
      this.pendingTarget = null;
      // The page may have re-rendered the hovered node before this frame ran.
      if (!next || !next.isConnected || this.locked || !this.locatorEnabled) return;
      if (next === this.lastTarget) {
        this.positionHoverBox();
        return;
      }
      this.inspectElement(next);
    });
  };

  /** Keeps the highlight glued to its element while the page scrolls or resizes. */
  private onViewportChange = (): void => {
    if (!this.lastTarget || this.repositionFrame) return;
    this.repositionFrame = requestAnimationFrame(() => {
      this.repositionFrame = 0;
      this.positionHoverBox();
    });
  };

  private onAltMouseDown = (ev: MouseEvent): void => {
    if (!this.locatorEnabled || !ev.altKey) return;
    if (!this.resolveTarget(ev)) return;
    ev.preventDefault();
    ev.stopPropagation();
  };

  private onAltClick = (ev: MouseEvent): void => {
    if (!this.locatorEnabled || !ev.altKey) return;
    const target = this.resolveTarget(ev);
    if (!target) return;
    ev.preventDefault();
    ev.stopPropagation();
    this.locked = !this.locked;
    if (target === this.lastTarget && this.lastResult && !this.targetDetached) {
      this.refreshLockState();
    } else {
      this.inspectElement(target);
    }
  };

  private onKeyDown = (ev: KeyboardEvent): void => {
    if (!this.locatorEnabled || !this.locked || ev.key !== 'Escape') return;
    ev.preventDefault();
    this.unlockLocator();
  };

  private unlockLocator(): void {
    this.locked = false;
    this.refreshLockState();
    if (this.targetDetached) {
      // Nothing to follow any more: the next hover starts fresh.
      this.lastTarget = null;
    }
  }

  private lockLocator(): void {
    if (!this.lastTarget || this.targetDetached || !this.lastTarget.isConnected) return;
    this.locked = true;
    this.refreshLockState();
  }

  /** Re-renders the cached result for the current lock state (no locator recomputation). */
  private refreshLockState(): void {
    if (this.locked) this.startDetachWatch();
    else this.stopDetachWatch();
    this.positionHoverBox();
    if (this.lastResult && this.tooltipCard) this.renderCard(this.lastResult);
  }

  /** While locked, notice when the page removes the element so the card does not lie. */
  private startDetachWatch(): void {
    this.stopDetachWatch();
    const target = this.lastTarget;
    if (!target) return;
    const observer = new MutationObserver(() => {
      if (target.isConnected) return;
      this.markDetached();
    });
    observer.observe(document, { childList: true, subtree: true });
    for (let root = target.getRootNode(); root instanceof ShadowRoot; root = root.host.getRootNode()) {
      observer.observe(root, { childList: true, subtree: true });
    }
    this.detachObserver = observer;
  }

  private stopDetachWatch(): void {
    this.detachObserver?.disconnect();
    this.detachObserver = null;
  }

  private markDetached(): void {
    if (this.targetDetached) return;
    this.targetDetached = true;
    this.stopDetachWatch();
    this.bindScrollRoots(null);
    this.positionHoverBox();
    if (this.lastResult && this.tooltipCard) this.renderCard(this.lastResult);
  }

  /** Listens for scrolls inside the shadow roots that contain the target. */
  private bindScrollRoots(target: Element | null): void {
    for (const root of this.scrollRoots) {
      root.removeEventListener('scroll', this.onViewportChange, true);
    }
    this.scrollRoots = [];
    for (let root = target?.getRootNode(); root instanceof ShadowRoot; root = root.host.getRootNode()) {
      root.addEventListener('scroll', this.onViewportChange, { capture: true, passive: true });
      this.scrollRoots.push(root);
    }
  }

  private positionHoverBox(): void {
    if (!this.hoverBox) return;
    const target = this.lastTarget;
    if (!target || !target.isConnected) {
      this.hoverBox.style.display = 'none';
      if (target && this.locked) this.markDetached();
      return;
    }
    const rect = target.getBoundingClientRect();
    const borderColor = this.locked ? COLOR.locked : COLOR.live;
    Object.assign(this.hoverBox.style, {
      display: 'block',
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
      border: `2px solid ${borderColor}`,
      backgroundColor: this.locked ? 'rgba(245, 158, 11, 0.14)' : 'rgba(56, 189, 248, 0.12)'
    });
  }

  private inspectElement(target: Element): void {
    if (target !== this.lastTarget) this.bindScrollRoots(target);
    this.lastTarget = target;
    this.targetDetached = false;
    this.lastResult = generateLocators(target, document);
    this.refreshLockState();
  }

  private renderCard(res: LocatorResult): void {
    const card = this.tooltipCard!;
    const borderColor = this.locked ? COLOR.locked : COLOR.live;
    card.style.borderColor = borderColor;
    card.innerHTML = '';

    // Header: tag + uniqueness of the recommended (Playwright) locator.
    const header = document.createElement('div');
    header.style.cssText =
      'display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;';
    const title = document.createElement('span');
    title.style.cssText = `color:${borderColor};font-weight:700;`;
    title.textContent = `<${res.tagName}>${res.inShadowDom ? ' (shadow DOM)' : ''} ${this.locked ? '[LOCKED]' : ''}${this.targetDetached ? ' [REMOVED]' : ''}`;
    const badgeInfo = uniquenessBadge(res.counts.playwright);
    const badge = document.createElement('span');
    badge.setAttribute(overlayAttr.locatorUnique, 'true');
    badge.title = badgeInfo.title;
    badge.style.cssText = `color:${badgeInfo.color};font-weight:700;white-space:nowrap;`;
    badge.textContent = badgeInfo.text;
    header.append(title, badge);
    card.appendChild(header);

    const rows: Array<[string, string, number | null]> = [
      ['Playwright', res.playwright, res.counts.playwright],
      ['Cypress', res.cypress, res.counts.cypress],
      ['CSS', res.css, res.counts.css],
      ['XPath', res.xpath, res.counts.xpath]
    ];

    for (const [label, val, count] of rows) {
      const row = document.createElement('div');
      row.style.cssText =
        'display:flex;justify-content:space-between;gap:6px;align-items:center;margin-top:4px;background:#1e293b;padding:4px 6px;border-radius:4px;';

      const text = document.createElement('span');
      text.setAttribute(overlayAttr.locatorText(label), 'true');
      text.title = val;
      text.style.cssText =
        'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;color:#f8fafc;';
      text.textContent = `${label}: ${val}`;

      const chipInfo = countChip(count);
      const chip = document.createElement('span');
      chip.setAttribute(overlayAttr.locatorCount(label), String(count ?? 'na'));
      chip.title = chipInfo.title;
      chip.style.cssText = `color:${chipInfo.color};font-weight:700;font-size:11px;white-space:nowrap;`;
      chip.textContent = chipInfo.text;

      const btn = document.createElement('button');
      btn.setAttribute(overlayAttr.locatorCopy(label), 'true');
      btn.textContent = 'Copy';
      btn.style.cssText =
        'background:#334155;color:#e2e8f0;border:none;border-radius:4px;padding:2px 6px;cursor:pointer;font-size:11px;';
      if (count === null) {
        btn.disabled = true;
        btn.style.opacity = '0.4';
        btn.style.cursor = 'not-allowed';
      }
      btn.addEventListener('click', () => {
        void copyToClipboard(val, this.shadowRoot).then((ok) => {
          btn.textContent = ok ? 'Copied!' : 'Copy failed';
          btn.style.color = ok ? COLOR.ok : COLOR.bad;
          setTimeout(() => {
            btn.textContent = 'Copy';
            btn.style.color = '#e2e8f0';
          }, 1500);
        });
      });

      row.append(text, chip, btn);
      card.appendChild(row);
    }

    const notes = this.targetDetached
      ? ['This element is no longer in the page. The locators show its last known state and may not match anything now.', ...res.notes]
      : res.notes;
    for (const note of notes) {
      const noteEl = document.createElement('div');
      noteEl.setAttribute(overlayAttr.locatorNote, 'true');
      noteEl.style.cssText = `margin-top:6px;color:${COLOR.warn};font-size:11px;white-space:normal;`;
      noteEl.textContent = `⚠ ${note}`;
      card.appendChild(noteEl);
    }

    const footer = document.createElement('div');
    footer.setAttribute(overlayAttr.locatorFooter, 'true');
    footer.style.cssText =
      'display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:8px;padding-top:6px;border-top:1px solid #1e293b;font-size:11px;color:#94a3b8;';
    const hint = document.createElement('span');
    hint.textContent = this.locked
      ? 'Locked • Alt+Click or Esc to unlock'
      : 'Alt+Click or Lock to freeze/copy';
    footer.appendChild(hint);

    if (this.locked) {
      const unlockBtn = document.createElement('button');
      unlockBtn.setAttribute(overlayAttr.locatorUnlock, 'true');
      unlockBtn.textContent = 'Unlock';
      unlockBtn.style.cssText =
        'background:#f59e0b;color:#0f172a;font-weight:700;border:none;border-radius:4px;padding:2px 8px;cursor:pointer;font-size:11px;';
      unlockBtn.addEventListener('click', () => this.unlockLocator());
      footer.appendChild(unlockBtn);
    } else if (this.lastTarget?.isConnected && !this.targetDetached) {
      const lockBtn = document.createElement('button');
      lockBtn.setAttribute(overlayAttr.locatorLock, 'true');
      lockBtn.textContent = 'Lock';
      lockBtn.style.cssText =
        'background:#38bdf8;color:#0f172a;font-weight:700;border:none;border-radius:4px;padding:2px 8px;cursor:pointer;font-size:11px;';
      lockBtn.addEventListener('click', () => this.lockLocator());
      footer.appendChild(lockBtn);
    }

    card.appendChild(footer);
  }

  private renderTestIdHighlights(): void {
    this.clearTestIdHighlights();
    this.testIdLayer = document.createElement('div');
    this.testIdLayer.setAttribute(overlayAttr.testIdLayer, 'true');
    Object.assign(this.testIdLayer.style, {
      position: 'fixed',
      inset: '0',
      pointerEvents: 'none',
      zIndex: '2147483644'
    });

    // The configured attribute first, so its value is the label shown.
    const attrs = Array.from(new Set([this.testIdAttribute, 'data-testid', 'data-cy', 'data-test']));
    const hasTestId = (el: Element) => attrs.some((a) => el.hasAttribute(a));

    const withIds = document.querySelectorAll(attrs.map((a) => `[${a}]`).join(', '));
    withIds.forEach((el) => {
      if (el.closest('#sqa-hub-shadow-root')) return;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const val = attrs.map((a) => el.getAttribute(a)).find(Boolean) ?? '';
      this.addBadgeBox(rect, '#22c55e', val, 'present');
    });

    const interactive = document.querySelectorAll('button, a[href], input, select, textarea');
    interactive.forEach((el) => {
      if (el.closest('#sqa-hub-shadow-root') || hasTestId(el)) return;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      this.addBadgeBox(rect, '#f59e0b', 'missing test-id', 'missing');
    });

    this.shadowRoot.appendChild(this.testIdLayer);
  }

  private addBadgeBox(
    rect: DOMRect,
    color: string,
    label: string,
    kind: 'present' | 'missing'
  ): void {
    if (!this.testIdLayer) return;
    const box = document.createElement('div');
    box.setAttribute(overlayAttr.testIdBadge, kind);
    Object.assign(box.style, {
      position: 'fixed',
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
      border: `1.5px ${kind === 'present' ? 'solid' : 'dashed'} ${color}`,
      borderRadius: '3px',
      boxSizing: 'border-box'
    });

    const tag = document.createElement('span');
    tag.textContent = label;
    Object.assign(tag.style, {
      position: 'absolute',
      top: '-16px',
      left: '0',
      backgroundColor: color,
      color: '#0f172a',
      fontSize: '10px',
      fontWeight: '700',
      fontFamily: 'monospace',
      padding: '1px 4px',
      borderRadius: '2px',
      whiteSpace: 'nowrap'
    });
    box.appendChild(tag);
    this.testIdLayer.appendChild(box);
  }

  private clearTestIdHighlights(): void {
    this.testIdLayer?.remove();
    this.testIdLayer = null;
  }

  public destroy(): void {
    this.unmountLocator();
    this.clearTestIdHighlights();
  }
}
