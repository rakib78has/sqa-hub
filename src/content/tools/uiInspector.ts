import type { BrokenItem, PageAuditReport } from '../../shared/types/module';
import { getFocusableElements, runDomA11yAudit } from '../../shared/utils/a11yAudit';
import { computeCssSelector } from '../../shared/utils/selectorEngine';
import { normalizeScanUrl, pickLinksToCheck } from '../../shared/utils/linkScan';
import { overlayAttr } from '../../shared/testids';

export interface FullAuditOptions {
  /** Broken Link & Image Scanner is on for this site. Off: no image check and no link request. */
  assetScan: boolean;
  /** Requests the links (in the service worker) and returns the broken ones. */
  checkLinks: (urls: string[]) => Promise<BrokenItem[]>;
}

export class UiInspectorController {
  private shadowRoot: ShadowRoot;
  private gridLayer: HTMLDivElement | null = null;
  private auditLayer: HTMLDivElement | null = null;
  private rulerEnabled = false;
  private a11yEnabled = false;

  constructor(shadowRoot: ShadowRoot) {
    this.shadowRoot = shadowRoot;
  }

  public setRulerGrid(enabled: boolean): void {
    if (this.rulerEnabled === enabled) return;
    this.rulerEnabled = enabled;
    if (enabled) {
      this.mountGrid();
    } else {
      this.unmountGrid();
    }
  }

  public setA11yOverlay(enabled: boolean): void {
    if (this.a11yEnabled === enabled) return;
    this.a11yEnabled = enabled;
    if (enabled) {
      this.renderA11yOverlays();
    } else {
      this.clearAuditLayer();
    }
  }

  private mountGrid(): void {
    this.unmountGrid();
    this.gridLayer = document.createElement('div');
    this.gridLayer.setAttribute(overlayAttr.rulerGrid, 'true');
    Object.assign(this.gridLayer.style, {
      position: 'fixed',
      inset: '0',
      pointerEvents: 'none',
      zIndex: '2147483643',
      backgroundImage:
        'linear-gradient(to right, rgba(59,130,246,0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(59,130,246,0.14) 1px, transparent 1px)',
      backgroundSize: '24px 24px'
    });

    const badge = document.createElement('div');
    badge.setAttribute(overlayAttr.viewportBadge, 'true');
    Object.assign(badge.style, {
      position: 'fixed',
      top: '12px',
      right: '12px',
      backgroundColor: '#0f172a',
      color: '#38bdf8',
      border: '1px solid #38bdf8',
      padding: '4px 10px',
      borderRadius: '6px',
      fontFamily: 'monospace',
      fontSize: '12px',
      fontWeight: '700'
    });
    const updateSize = () => {
      badge.textContent = `${window.innerWidth} x ${window.innerHeight}`;
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    (this.gridLayer as HTMLDivElement & { __onResize?: () => void }).__onResize = updateSize;

    this.gridLayer.appendChild(badge);
    this.shadowRoot.appendChild(this.gridLayer);
  }

  private unmountGrid(): void {
    if (this.gridLayer) {
      const fn = (this.gridLayer as HTMLDivElement & { __onResize?: () => void }).__onResize;
      if (fn) window.removeEventListener('resize', fn);
      this.gridLayer.remove();
      this.gridLayer = null;
    }
  }

  public async runFullAudit({ assetScan, checkLinks }: FullAuditOptions): Promise<PageAuditReport> {
    const brokenItems: BrokenItem[] = [];
    let linksFound = 0;
    let linksChecked = 0;

    if (assetScan) {
      document.querySelectorAll('img').forEach((img) => {
        if (img.closest('#sqa-hub-shadow-root')) return;
        const src = img.getAttribute('src') || '';
        const isBroken = !src || (img.complete && img.naturalWidth === 0);
        if (isBroken) {
          brokenItems.push({
            kind: 'image',
            url: img.currentSrc || src || '(empty src)',
            text: img.getAttribute('alt') || computeCssSelector(img, document),
            status: 'broken'
          });
        }
      });

      const hrefs: string[] = [];
      const linkTextMap = new Map<string, string>();
      document.querySelectorAll('a[href]').forEach((a) => {
        if (a.closest('#sqa-hub-shadow-root')) return;
        const href = (a as HTMLAnchorElement).href;
        hrefs.push(href);
        const url = normalizeScanUrl(href);
        if (url && !linkTextMap.has(url)) {
          linkTextMap.set(url, a.textContent?.trim() || url);
        }
      });

      const { unique, toCheck } = pickLinksToCheck(hrefs);
      linksFound = unique.length;
      linksChecked = toCheck.length;
      const brokenLinks = toCheck.length > 0 ? await checkLinks(toCheck) : [];
      for (const item of brokenLinks) {
        brokenItems.push({
          ...item,
          text: linkTextMap.get(item.url) || item.url
        });
      }
    }

    const a11yIssues = runDomA11yAudit(document, window);
    const focusable = getFocusableElements(document);

    this.renderAuditHighlights(brokenItems, a11yIssues.map((i) => i.selector), focusable);

    return {
      url: window.location.href,
      brokenItems,
      a11yIssues,
      focusableCount: focusable.length,
      scannedAt: Date.now(),
      assetScanEnabled: assetScan,
      linksFound,
      linksChecked
    };
  }

  private renderA11yOverlays(): void {
    const issues = runDomA11yAudit(document, window);
    const focusable = getFocusableElements(document);
    this.renderAuditHighlights([], issues.map((i) => i.selector), focusable);
  }

  private renderAuditHighlights(
    brokenItems: BrokenItem[],
    issueSelectors: string[],
    focusable: Element[]
  ): void {
    this.clearAuditLayer();
    this.auditLayer = document.createElement('div');
    this.auditLayer.setAttribute('data-sqa-audit-layer', 'true');
    Object.assign(this.auditLayer.style, {
      position: 'fixed',
      inset: '0',
      pointerEvents: 'none',
      zIndex: '2147483644'
    });

    for (const item of brokenItems) {
      if (item.kind === 'image') {
        document.querySelectorAll('img').forEach((img) => {
          if ((img.currentSrc || img.getAttribute('src')) === item.url) {
            this.drawTagBox(img.getBoundingClientRect(), '#ef4444', 'BROKEN IMG');
          }
        });
      }
    }

    for (const sel of issueSelectors.slice(0, 30)) {
      if (sel === 'html') continue;
      try {
        const el = document.querySelector(sel);
        if (el) {
          this.drawTagBox(el.getBoundingClientRect(), '#f59e0b', 'a11y');
        }
      } catch {
        // Ignore invalid selector
      }
    }

    if (this.a11yEnabled) {
      focusable.slice(0, 30).forEach((el, idx) => {
        if (el.closest('#sqa-hub-shadow-root')) return;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;
        const tabBadge = document.createElement('span');
        tabBadge.setAttribute(overlayAttr.tabOrder, String(idx + 1));
        tabBadge.textContent = String(idx + 1);
        Object.assign(tabBadge.style, {
          position: 'fixed',
          left: `${Math.max(0, rect.right - 12)}px`,
          top: `${Math.max(0, rect.top - 8)}px`,
          backgroundColor: '#6366f1',
          color: '#ffffff',
          fontSize: '10px',
          fontWeight: '700',
          fontFamily: 'monospace',
          padding: '1px 4px',
          borderRadius: '9999px'
        });
        this.auditLayer?.appendChild(tabBadge);
      });
    }

    this.shadowRoot.appendChild(this.auditLayer);
  }

  private drawTagBox(rect: DOMRect, color: string, tagText: string): void {
    if (!this.auditLayer || rect.width === 0 || rect.height === 0) return;
    const box = document.createElement('div');
    box.setAttribute('data-sqa-audit-box', tagText);
    Object.assign(box.style, {
      position: 'fixed',
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
      border: `2px dashed ${color}`,
      borderRadius: '3px'
    });
    const label = document.createElement('span');
    label.textContent = tagText;
    Object.assign(label.style, {
      position: 'absolute',
      top: '-16px',
      left: '0',
      backgroundColor: color,
      color: '#ffffff',
      fontSize: '10px',
      fontWeight: '700',
      fontFamily: 'monospace',
      padding: '1px 4px',
      borderRadius: '2px'
    });
    box.appendChild(label);
    this.auditLayer.appendChild(box);
  }

  private clearAuditLayer(): void {
    this.auditLayer?.remove();
    this.auditLayer = null;
  }

  public destroy(): void {
    this.unmountGrid();
    this.clearAuditLayer();
  }
}
