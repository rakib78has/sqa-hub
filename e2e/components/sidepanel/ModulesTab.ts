import type { Page } from '@playwright/test';
import { ModuleToggleList } from '../shared/ModuleToggleList';
import { SidePanelTab } from './SidePanelTab';

export class ModulesTab extends SidePanelTab {
  protected readonly tabId = 'modules' as const;

  readonly list: ModuleToggleList;

  constructor(page: Page) {
    super(page);
    this.list = new ModuleToggleList(page);
  }
}
