import { expect, type Locator, type Page } from '@playwright/test';
import { OVERLAY_HOST_ID, overlayAttr } from '@app/shared/testids';

export type LocatorKind = 'playwright' | 'cypress' | 'css' | 'xpath';

const attr = (name: string, value?: string): string =>
  value === undefined ? `[${name}]` : `[${name}="${value}"]`;

/** The content script's shadow-DOM overlay injected into the inspected page. */
export class ShadowOverlay {
  readonly host: Locator;

  constructor(page: Page) {
    this.host = page.locator(`#${OVERLAY_HOST_ID}`);
  }

  private find(name: string, value?: string): Locator {
    return this.host.locator(attr(name, value));
  }

  // Smart locator card
  get locatorCard(): Locator {
    return this.find(overlayAttr.locatorCard, 'true');
  }
  get playwrightText(): Locator {
    return this.find(overlayAttr.locatorText('playwright'), 'true');
  }
  get cssText(): Locator {
    return this.find(overlayAttr.locatorText('css'), 'true');
  }
  get uniqueBadge(): Locator {
    return this.find(overlayAttr.locatorUnique, 'true');
  }
  get locatorFooter(): Locator {
    return this.find(overlayAttr.locatorFooter, 'true');
  }
  get locatorUnlockBtn(): Locator {
    return this.find(overlayAttr.locatorUnlock, 'true');
  }
  get locatorLockBtn(): Locator {
    return this.find(overlayAttr.locatorLock, 'true');
  }
  get locatorHoverBox(): Locator {
    return this.find(overlayAttr.locatorBox, 'true');
  }
  get locatorNotes(): Locator {
    return this.find(overlayAttr.locatorNote, 'true');
  }
  locatorText(kind: LocatorKind): Locator {
    return this.find(overlayAttr.locatorText(kind), 'true');
  }
  /** Match-count chip; its attribute value is the count ("na" when not applicable). */
  locatorCount(kind: LocatorKind): Locator {
    return this.find(overlayAttr.locatorCount(kind));
  }
  locatorCopyBtn(kind: LocatorKind): Locator {
    return this.find(overlayAttr.locatorCopy(kind), 'true');
  }

  // Test-ID highlighter
  get testIdPresentBadges(): Locator {
    return this.find(overlayAttr.testIdBadge, 'present');
  }
  get testIdMissingBadges(): Locator {
    return this.find(overlayAttr.testIdBadge, 'missing');
  }
  /** The green box whose label is this test id. */
  testIdBadge(testId: string): Locator {
    return this.testIdPresentBadges.filter({ hasText: new RegExp(`^${testId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) });
  }

  /**
   * Largest horizontal gap, in px, between `target` and the green box labelled `testId`, sampled
   * every frame for `ms`. Measured in the page so each sample reads both in the same frame.
   */
  async maxBadgeLag(testId: string, target: Locator, ms: number): Promise<number> {
    return target.evaluate(
      (el, { hostId, badgeAttr, label, duration }) => {
        const root = document.getElementById(hostId)?.shadowRoot;
        const badge = Array.from(root?.querySelectorAll<HTMLElement>(`[${badgeAttr}="present"]`) ?? []).find(
          (b) => b.textContent === label
        );
        if (!badge) return Number.POSITIVE_INFINITY;
        return new Promise<number>((resolve) => {
          let max = 0;
          const end = performance.now() + duration;
          const sample = () => {
            max = Math.max(max, Math.abs(badge.getBoundingClientRect().left - el.getBoundingClientRect().left));
            if (performance.now() < end) requestAnimationFrame(sample);
            else resolve(max);
          };
          requestAnimationFrame(sample);
        });
      },
      { hostId: OVERLAY_HOST_ID, badgeAttr: overlayAttr.testIdBadge, label: testId, duration: ms }
    );
  }

  /**
   * Waits until one of `badges` sits exactly over `target` (within 1px), e.g. after a scroll.
   * `badges` may match many boxes: "missing test-id" boxes all share one label.
   */
  async expectBadgeOver(badges: Locator, target: Locator): Promise<void> {
    const offset = async (badge: Locator): Promise<number> => {
      const [a, b] = await Promise.all([badge.boundingBox(), target.boundingBox()]);
      if (!a || !b) return Number.POSITIVE_INFINITY;
      return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.width - b.width), Math.abs(a.height - b.height));
    };
    await expect
      .poll(async () => Math.min(Number.POSITIVE_INFINITY, ...(await Promise.all((await badges.all()).map(offset)))))
      .toBeLessThanOrEqual(1);
  }

  // UI inspector
  get rulerGrid(): Locator {
    return this.find(overlayAttr.rulerGrid, 'true');
  }
  get viewportBadge(): Locator {
    return this.find(overlayAttr.viewportBadge, 'true');
  }
  get tabOrderBadges(): Locator {
    return this.find(overlayAttr.tabOrder);
  }
  get styleCard(): Locator {
    return this.find(overlayAttr.styleCard, 'true');
  }
  /** Images inside the style card: it draws none, so any here came from page data. */
  get styleCardImages(): Locator {
    return this.styleCard.locator('img');
  }

  // Recorder / boundaries / phase 4
  get recorderBadge(): Locator {
    return this.find(overlayAttr.recorderBadge, 'true');
  }
  get boundaryBadges(): Locator {
    return this.find(overlayAttr.boundaryBadge);
  }
  get deadClickBadge(): Locator {
    return this.find(overlayAttr.deadClickBadge, 'true');
  }
  get overflowLayer(): Locator {
    return this.find(overlayAttr.overflowLayer, 'true');
  }
}
