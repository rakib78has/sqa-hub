import type { DesignOverlayConfig } from '../../shared/types/module';
import { rgbStringToHex } from '../../shared/utils/styleInspector';
import { overlayAttr } from '../../shared/testids';

export class StyleAndDesignController {
  private shadowRoot: ShadowRoot;
  private styleEnabled = false;
  private styleLocked = false;
  private styleBox: HTMLDivElement | null = null;
  private styleCard: HTMLDivElement | null = null;
  private designLayer: HTMLDivElement | null = null;

  constructor(shadowRoot: ShadowRoot) {
    this.shadowRoot = shadowRoot;
  }

  public setStyleInspector(enabled: boolean): void {
    if (this.styleEnabled === enabled) return;
    this.styleEnabled = enabled;
    if (enabled) {
      this.mountStyleInspector();
    } else {
      this.unmountStyleInspector();
    }
  }

  public setDesignOverlay(enabled: boolean, cfg: DesignOverlayConfig): void {
    if (!enabled || !cfg.imageDataUrl) {
      this.designLayer?.remove();
      this.designLayer = null;
      return;
    }

    if (!this.designLayer) {
      this.designLayer = document.createElement('div');
      this.designLayer.setAttribute('data-sqa-design-overlay', 'true');
      Object.assign(this.designLayer.style, {
        position: 'fixed',
        inset: '0',
        pointerEvents: 'none',
        zIndex: '2147483641',
        overflow: 'hidden'
      });
      this.shadowRoot.appendChild(this.designLayer);
    }

    this.designLayer.innerHTML = '';
    const img = document.createElement('img');
    img.src = cfg.imageDataUrl;
    Object.assign(img.style, {
      position: 'absolute',
      top: `${cfg.offsetY}px`,
      left: `${cfg.offsetX}px`,
      opacity: String(cfg.opacity),
      mixBlendMode: cfg.blendMode,
      maxWidth: 'none',
      pointerEvents: 'none'
    });
    this.designLayer.appendChild(img);
  }

  private mountStyleInspector(): void {
    if (!this.styleBox) {
      this.styleBox = document.createElement('div');
      Object.assign(this.styleBox.style, {
        position: 'fixed',
        pointerEvents: 'none',
        border: '2px solid #a855f7',
        backgroundColor: 'rgba(168, 85, 247, 0.10)',
        borderRadius: '4px',
        zIndex: '2147483645',
        display: 'none'
      });
      this.shadowRoot.appendChild(this.styleBox);
    }

    if (!this.styleCard) {
      this.styleCard = document.createElement('div');
      this.styleCard.setAttribute(overlayAttr.styleCard, 'true');
      Object.assign(this.styleCard.style, {
        position: 'fixed',
        bottom: '16px',
        left: '16px',
        width: '320px',
        backgroundColor: '#0f172a',
        color: '#e2e8f0',
        border: '1px solid #a855f7',
        borderRadius: '10px',
        padding: '10px 12px',
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: '12px',
        lineHeight: '1.45',
        boxShadow: '0 10px 30px rgba(0,0,0,0.45)',
        zIndex: '2147483647'
      });
      this.styleCard.innerHTML =
        '<div style="color:#c084fc;font-weight:700;">Style & Typography Inspector</div><div style="color:#94a3b8;">Hover any element to inspect font, colors & spacing.</div>';
      this.shadowRoot.appendChild(this.styleCard);
    }

    document.addEventListener('mousemove', this.onMouseMove, true);
    document.addEventListener('click', this.onAltClick, true);
  }

  private unmountStyleInspector(): void {
    document.removeEventListener('mousemove', this.onMouseMove, true);
    document.removeEventListener('click', this.onAltClick, true);
    this.styleLocked = false;
    this.styleBox?.remove();
    this.styleCard?.remove();
    this.styleBox = null;
    this.styleCard = null;
  }

  private onMouseMove = (ev: MouseEvent): void => {
    if (!this.styleEnabled || this.styleLocked) return;
    const target = ev.target as Element | null;
    if (!target || target.closest('#sqa-hub-shadow-root')) return;
    this.inspect(target);
  };

  private onAltClick = (ev: MouseEvent): void => {
    if (!this.styleEnabled || !ev.altKey) return;
    const target = ev.target as Element | null;
    if (!target || target.closest('#sqa-hub-shadow-root')) return;
    ev.preventDefault();
    ev.stopPropagation();
    this.styleLocked = !this.styleLocked;
    this.inspect(target);
  };

  private inspect(el: Element): void {
    const rect = el.getBoundingClientRect();
    if (this.styleBox) {
      Object.assign(this.styleBox.style, {
        display: 'block',
        left: `${rect.left}px`,
        top: `${rect.top}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`
      });
    }

    if (!this.styleCard) return;
    const cs = window.getComputedStyle(el);
    const fgHex = rgbStringToHex(cs.color);
    const bgHex = rgbStringToHex(cs.backgroundColor);
    const fontFamily = cs.fontFamily.split(',')[0].replace(/['"]/g, '').trim();

    this.styleCard.innerHTML = `
      <div style="color:#c084fc;font-weight:700;margin-bottom:4px;">&lt;${el.tagName.toLowerCase()}&gt; ${Math.round(rect.width)}x${Math.round(rect.height)}px</div>
      <div>Font: <span style="color:#f8fafc;">${fontFamily} ${cs.fontSize} / ${cs.lineHeight} (${cs.fontWeight})</span></div>
      <div>Color: <span style="display:inline-block;width:10px;height:10px;background:${fgHex};border:1px solid #475569;vertical-align:middle;"></span> ${fgHex}</div>
      <div>Bg: <span style="display:inline-block;width:10px;height:10px;background:${bgHex};border:1px solid #475569;vertical-align:middle;"></span> ${bgHex}</div>
      <div>Pad: ${cs.padding} | Margin: ${cs.margin}</div>
    `;
  }

  public destroy(): void {
    this.unmountStyleInspector();
    this.designLayer?.remove();
    this.designLayer = null;
  }
}
