import { afterEach, describe, expect, it, vi } from 'vitest';
import { StyleAndDesignController } from '../src/content/tools/styleAndDesignOverlay';
import { overlayAttr } from '../src/shared/testids';

const PAYLOAD = '<img src=x onerror=window.__sqaStyleXss=1>';

describe('Style Inspector card: page CSS is shown as text, never parsed as HTML', () => {
  let controller: StyleAndDesignController | null = null;

  afterEach(() => {
    controller?.destroy();
    controller = null;
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  const mountCard = (): HTMLElement => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = host.attachShadow({ mode: 'open' });
    controller = new StyleAndDesignController(root);
    controller.setStyleInspector(true);
    return root.querySelector<HTMLElement>(`[${overlayAttr.styleCard}]`)!;
  };

  const hover = (el: Element) => el.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }));

  it('keeps a font-family name that holds markup as plain text', () => {
    const card = mountCard();
    const target = document.createElement('p');
    target.style.fontFamily = `"${PAYLOAD}", serif`;
    document.body.appendChild(target);

    hover(target);

    expect(card.querySelector('img')).toBeNull();
    expect(card.textContent).toContain('<p>');
    expect(card.textContent).toContain(PAYLOAD);
  });

  it('keeps every computed value out of the markup, colors included', () => {
    const card = mountCard();
    const target = document.createElement('div');
    document.body.appendChild(target);
    // A real browser normalizes most of these; the card must not depend on that.
    const hostile = `x"><img src=x onerror=window.__sqaStyleXss=1>`;
    vi.spyOn(window, 'getComputedStyle').mockReturnValue({
      fontFamily: hostile,
      fontSize: hostile,
      lineHeight: hostile,
      fontWeight: hostile,
      color: hostile,
      backgroundColor: hostile,
      padding: hostile,
      margin: hostile
    } as unknown as CSSStyleDeclaration);

    hover(target);

    expect(card.querySelector('img')).toBeNull();
    // Five lines; the only elements besides them are the font value and the two color swatches.
    expect(card.children).toHaveLength(5);
    expect(card.querySelectorAll('span')).toHaveLength(3);
    expect(card.textContent).toContain(`Pad: ${hostile} | Margin: ${hostile}`);
    for (const swatch of Array.from(card.querySelectorAll('span')).slice(1)) {
      expect(swatch.style.background).not.toContain('<');
    }
  });
});
