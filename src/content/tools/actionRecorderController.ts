import type { DomBoundaryInfo, RecordedAction } from '../../shared/types/module';
import { computeCssSelector, generateLocators } from '../../shared/utils/selectorEngine';
import { overlayAttr } from '../../shared/testids';

export function scanDomBoundaries(doc: Document = document): DomBoundaryInfo {
  const boundaries: DomBoundaryInfo['boundaries'] = [];
  let iframeCount = 0;
  let shadowHostCount = 0;

  doc.querySelectorAll('iframe').forEach((frame) => {
    if (frame.closest('#sqa-hub-shadow-root')) return;
    iframeCount++;
    boundaries.push({
      kind: 'iframe',
      selector: computeCssSelector(frame, doc),
      detail: frame.getAttribute('src') || frame.getAttribute('name') || 'inline iframe'
    });
  });

  doc.querySelectorAll('*').forEach((el) => {
    if (el.id === 'sqa-hub-shadow-root' || el.closest('#sqa-hub-shadow-root')) return;
    if (el.shadowRoot) {
      shadowHostCount++;
      boundaries.push({
        kind: 'shadow-root',
        selector: computeCssSelector(el, doc),
        detail: `${el.shadowRoot.children.length} shadow root children`
      });
    }
  });

  return { iframeCount, shadowHostCount, boundaries };
}

export class AutomationEnhancerController {
  private shadowRoot: ShadowRoot;
  private recorderEnabled = false;
  private boundaryEnabled = false;
  private boundaryLayer: HTMLDivElement | null = null;
  private recorderBadge: HTMLDivElement | null = null;
  private onActionRecorded: (action: RecordedAction) => void;

  constructor(shadowRoot: ShadowRoot, onActionRecorded: (action: RecordedAction) => void) {
    this.shadowRoot = shadowRoot;
    this.onActionRecorded = onActionRecorded;
  }

  public setState(recorderEnabled: boolean, boundaryEnabled: boolean): void {
    if (this.recorderEnabled !== recorderEnabled) {
      this.recorderEnabled = recorderEnabled;
      if (recorderEnabled) {
        this.mountRecorder();
      } else {
        this.unmountRecorder();
      }
    }

    if (this.boundaryEnabled !== boundaryEnabled) {
      this.boundaryEnabled = boundaryEnabled;
      if (boundaryEnabled) {
        this.renderBoundaries();
      } else {
        this.clearBoundaries();
      }
    }
  }

  private mountRecorder(): void {
    if (!this.recorderBadge) {
      this.recorderBadge = document.createElement('div');
      this.recorderBadge.setAttribute(overlayAttr.recorderBadge, 'true');
      Object.assign(this.recorderBadge.style, {
        position: 'fixed',
        top: '12px',
        left: '12px',
        backgroundColor: '#7f1d1d',
        color: '#fecaca',
        border: '1px solid #ef4444',
        borderRadius: '9999px',
        padding: '4px 10px',
        fontFamily: 'monospace',
        fontSize: '12px',
        fontWeight: '700',
        zIndex: '2147483647'
      });
      this.recorderBadge.textContent = 'REC: Recording Actions...';
      this.shadowRoot.appendChild(this.recorderBadge);
    }

    document.addEventListener('click', this.onClick, true);
    document.addEventListener('change', this.onChange, true);
    document.addEventListener('submit', this.onSubmit, true);
  }

  private unmountRecorder(): void {
    document.removeEventListener('click', this.onClick, true);
    document.removeEventListener('change', this.onChange, true);
    document.removeEventListener('submit', this.onSubmit, true);
    this.recorderBadge?.remove();
    this.recorderBadge = null;
  }

  private record(
    type: RecordedAction['type'],
    el: Element,
    value?: string
  ): void {
    const loc = generateLocators(el, document);
    this.onActionRecorded({
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type,
      playwrightSelector: loc.playwright,
      cypressSelector: loc.cypress,
      value,
      timestamp: Date.now()
    });
  }

  private onClick = (ev: MouseEvent): void => {
    if (!this.recorderEnabled) return;
    const target = ev.target as Element | null;
    if (!target || target.closest('#sqa-hub-shadow-root')) return;
    const tag = target.tagName.toLowerCase();
    if (['input', 'textarea', 'select'].includes(tag)) return;
    this.record('click', target);
  };

  private onChange = (ev: Event): void => {
    if (!this.recorderEnabled) return;
    const target = ev.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null;
    if (!target || target.closest('#sqa-hub-shadow-root')) return;
    const type = (target.getAttribute('type') || '').toLowerCase();
    const val = type === 'password' ? '****' : target.value;
    const actionType = target instanceof HTMLSelectElement ? 'change' : 'input';
    this.record(actionType, target, val);
  };

  private onSubmit = (ev: Event): void => {
    if (!this.recorderEnabled) return;
    const target = ev.target as Element | null;
    if (!target || target.closest('#sqa-hub-shadow-root')) return;
    this.record('submit', target);
  };

  private renderBoundaries(): void {
    this.clearBoundaries();
    const info = scanDomBoundaries(document);
    this.boundaryLayer = document.createElement('div');
    this.boundaryLayer.setAttribute('data-sqa-boundary-layer', 'true');
    Object.assign(this.boundaryLayer.style, {
      position: 'fixed',
      inset: '0',
      pointerEvents: 'none',
      zIndex: '2147483644'
    });

    for (const item of info.boundaries) {
      try {
        const el = document.querySelector(item.selector);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;

        const box = document.createElement('div');
        box.setAttribute(overlayAttr.boundaryBadge, item.kind);
        const color = item.kind === 'iframe' ? '#06b6d4' : '#ec4899';
        Object.assign(box.style, {
          position: 'fixed',
          left: `${rect.left}px`,
          top: `${rect.top}px`,
          width: `${rect.width}px`,
          height: `${rect.height}px`,
          border: `2px dashed ${color}`
        });

        const tag = document.createElement('span');
        tag.textContent = item.kind === 'iframe' ? 'IFRAME' : 'SHADOW ROOT';
        Object.assign(tag.style, {
          position: 'absolute',
          top: '-16px',
          left: '0',
          backgroundColor: color,
          color: '#0f172a',
          fontSize: '10px',
          fontWeight: '700',
          fontFamily: 'monospace',
          padding: '1px 5px',
          borderRadius: '2px'
        });
        box.appendChild(tag);
        this.boundaryLayer.appendChild(box);
      } catch {
        // Ignore non-queryable node
      }
    }

    this.shadowRoot.appendChild(this.boundaryLayer);
  }

  private clearBoundaries(): void {
    this.boundaryLayer?.remove();
    this.boundaryLayer = null;
  }

  public destroy(): void {
    this.unmountRecorder();
    this.clearBoundaries();
  }
}
