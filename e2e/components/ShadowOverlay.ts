import type { Locator, Page } from '@playwright/test';

export class ShadowOverlay {
  constructor(private readonly page: Page) {}

  get host(): Locator {
    return this.page.locator('#sqa-hub-shadow-root');
  }

  get locatorCard(): Locator {
    return this.host.locator('[data-sqa-locator-card="true"]');
  }

  get playwrightText(): Locator {
    return this.host.locator('[data-sqa-loc-playwright="true"]');
  }

  get cssText(): Locator {
    return this.host.locator('[data-sqa-loc-css="true"]');
  }

  get uniqueBadge(): Locator {
    return this.host.locator('[data-sqa-locator-unique="true"]');
  }

  get locatorFooter(): Locator {
    return this.host.locator('[data-sqa-locator-footer="true"]');
  }

  get locatorUnlockBtn(): Locator {
    return this.host.locator('[data-sqa-locator-unlock="true"]');
  }

  get testIdPresentBadges(): Locator {
    return this.host.locator('[data-sqa-testid-badge="present"]');
  }

  get testIdMissingBadges(): Locator {
    return this.host.locator('[data-sqa-testid-badge="missing"]');
  }

  get rulerGrid(): Locator {
    return this.host.locator('[data-sqa-ruler-grid="true"]');
  }

  get viewportBadge(): Locator {
    return this.host.locator('[data-sqa-viewport-badge="true"]');
  }

  get tabOrderBadges(): Locator {
    return this.host.locator('[data-sqa-tab-order]');
  }

  get styleCard(): Locator {
    return this.host.locator('[data-sqa-style-card="true"]');
  }

  get recorderBadge(): Locator {
    return this.host.locator('[data-sqa-recorder-badge="true"]');
  }

  get boundaryBadges(): Locator {
    return this.host.locator('[data-sqa-boundary-badge]');
  }

  get deadClickBadge(): Locator {
    return this.host.locator('[data-sqa-dead-click-badge="true"]');
  }

  get overflowLayer(): Locator {
    return this.host.locator('[data-sqa-overflow-layer="true"]');
  }
}
