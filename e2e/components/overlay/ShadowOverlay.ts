import type { Locator, Page } from '@playwright/test';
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
