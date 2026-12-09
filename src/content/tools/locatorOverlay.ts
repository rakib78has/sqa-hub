import { generateLocators } from '../../shared/utils/selectorEngine';
import { overlayAttr } from '../../shared/testids';

export class LocatorOverlayController {
  private shadowRoot: ShadowRoot;
  private locatorEnabled = false;
  private testIdEnabled = false;
  private locked = false;
  private lastTarget: Element | null = null;

  private hoverBox: HTMLDivElement | null = null;
  private tooltipCard: HTMLDivElement | null = null;
  private testIdLayer: HTMLDivElement | null = null;

  constructor(shadowRoot: ShadowRoot) {
    this.shadowRoot = shadowRoot;
  }

  public setState(locatorEnabled: boolean, testIdEnabled: boolean): void {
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
      this.hoverBox.setAttribute('data-sqa-locator-box', 'true');
      Object.assign(this.hoverBox.style, {
        position: 'fixed',
        pointerEvents: 'none',
        border: '2px solid #38bdf8',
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
        width: '360px',
        maxWidth: 'calc(100vw - 32px)',
        backgroundColor: '#0f172a',
        color: '#e2e8f0',
        border: '1px solid #38bdf8',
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
    document.addEventListener('mousedown', this.onAltMouseDown, true);
    document.addEventListener('click', this.onAltClick, true);
    document.addEventListener('keydown', this.onKeyDown, true);
  }

  private unmountLocator(): void {
    document.removeEventListener('mousemove', this.onMouseMove, true);
    document.removeEventListener('mousedown', this.onAltMouseDown, true);
    document.removeEventListener('click', this.onAltClick, true);
    document.removeEventListener('keydown', this.onKeyDown, true);
    this.locked = false;
    this.lastTarget = null;
    this.hoverBox?.remove();
    this.tooltipCard?.remove();
    this.hoverBox = null;
    this.tooltipCard = null;
  }

  private onMouseMove = (ev: MouseEvent): void => {
    if (!this.locatorEnabled || this.locked) return;
    const target = ev.target as Element | null;
    if (!target || target.closest('#sqa-hub-shadow-root')) return;

    this.inspectElement(target);
  };

  private onAltMouseDown = (ev: MouseEvent): void => {
    if (!this.locatorEnabled || !ev.altKey) return;
    const target = ev.target as Element | null;
    if (!target || target.closest('#sqa-hub-shadow-root')) return;
    ev.preventDefault();
    ev.stopPropagation();
  };

  private onAltClick = (ev: MouseEvent): void => {
    if (!this.locatorEnabled || !ev.altKey) return;
    const target = ev.target as Element | null;
    if (!target || target.closest('#sqa-hub-shadow-root')) return;
    ev.preventDefault();
    ev.stopPropagation();
    this.locked = !this.locked;
    this.inspectElement(target);
  };

  private onKeyDown = (ev: KeyboardEvent): void => {
    if (!this.locatorEnabled || !this.locked || ev.key !== 'Escape') return;
    ev.preventDefault();
    this.unlockLocator();
  };

  private unlockLocator(): void {
    this.locked = false;
    if (this.lastTarget && this.lastTarget.isConnected) {
      this.inspectElement(this.lastTarget);
    }
  }

  private lockLocator(): void {
    if (!this.lastTarget || !this.lastTarget.isConnected) return;
    this.locked = true;
    this.inspectElement(this.lastTarget);
  }

  private inspectElement(target: Element): void {
    this.lastTarget = target;
    const rect = target.getBoundingClientRect();
    const borderColor = this.locked ? '#f59e0b' : '#38bdf8';
    const boxBg = this.locked ? 'rgba(245, 158, 11, 0.14)' : 'rgba(56, 189, 248, 0.12)';

    if (this.hoverBox) {
      Object.assign(this.hoverBox.style, {
        display: 'block',
        left: `${rect.left}px`,
        top: `${rect.top}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
        border: `2px solid ${borderColor}`,
        backgroundColor: boxBg
      });
    }

    const res = generateLocators(target, document);
    if (!this.tooltipCard) return;

    this.tooltipCard.style.borderColor = borderColor;

    const uniqColor = res.matchCount === 1 ? '#22c55e' : '#f59e0b';
    this.tooltipCard.innerHTML = '';

    const header = document.createElement('div');
    header.style.cssText =
      'display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;';
    const title = document.createElement('span');
    title.style.cssText = `color:${borderColor};font-weight:700;`;
    title.textContent = `<${res.tagName}> ${this.locked ? '[LOCKED]' : ''}`;
    const badge = document.createElement('span');
    badge.setAttribute(overlayAttr.locatorUnique, 'true');
    badge.style.cssText = `color:${uniqColor};font-weight:700;`;
    badge.textContent = `1 of ${res.matchCount}`;
    header.append(title, badge);
    this.tooltipCard.appendChild(header);

    const rows: Array<[string, string]> = [
      ['Playwright', res.playwright],
      ['Cypress', res.cypress],
      ['CSS', res.css],
      ['XPath', res.xpath]
    ];

    for (const [label, val] of rows) {
      const row = document.createElement('div');
      row.style.cssText =
        'display:flex;justify-content:space-between;gap:8px;align-items:center;margin-top:4px;background:#1e293b;padding:4px 6px;border-radius:4px;';
      const text = document.createElement('span');
      text.setAttribute(overlayAttr.locatorText(label), 'true');
      text.style.cssText =
        'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;color:#f8fafc;';
      text.textContent = `${label}: ${val}`;
      const btn = document.createElement('button');
      btn.textContent = 'Copy';
      btn.style.cssText =
        'background:#334155;color:#e2e8f0;border:none;border-radius:4px;padding:2px 6px;cursor:pointer;font-size:11px;';
      btn.addEventListener('click', () => {
        void navigator.clipboard?.writeText(val);
        btn.textContent = 'Copied!';
        setTimeout(() => {
          btn.textContent = 'Copy';
        }, 1200);
      });
      row.append(text, btn);
      this.tooltipCard.appendChild(row);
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
    } else if (this.lastTarget?.isConnected) {
      const lockBtn = document.createElement('button');
      lockBtn.setAttribute('data-sqa-locator-lock', 'true');
      lockBtn.textContent = 'Lock';
      lockBtn.style.cssText =
        'background:#38bdf8;color:#0f172a;font-weight:700;border:none;border-radius:4px;padding:2px 8px;cursor:pointer;font-size:11px;';
      lockBtn.addEventListener('click', () => this.lockLocator());
      footer.appendChild(lockBtn);
    }

    this.tooltipCard.appendChild(footer);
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

    const withIds = document.querySelectorAll('[data-testid], [data-cy], [data-test]');
    withIds.forEach((el) => {
      if (el.closest('#sqa-hub-shadow-root')) return;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const val =
        el.getAttribute('data-testid') ||
        el.getAttribute('data-cy') ||
        el.getAttribute('data-test') ||
        '';
      this.addBadgeBox(rect, '#22c55e', val, 'present');
    });

    const interactive = document.querySelectorAll('button, a[href], input, select, textarea');
    interactive.forEach((el) => {
      if (
        el.closest('#sqa-hub-shadow-root') ||
        el.hasAttribute('data-testid') ||
        el.hasAttribute('data-cy') ||
        el.hasAttribute('data-test')
      ) {
        return;
      }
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
