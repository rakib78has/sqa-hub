import { TID } from '@app/shared/testids';
import { DevToolsTab } from './DevToolsTab';

const C = TID.devtools.chaos;

export class ChaosTab extends DevToolsTab {
  protected readonly tabId = 'chaos' as const;

  async enableChaos(opts: { failureRatePct: number; statusCode: number }): Promise<void> {
    await this.page.getByTestId(C.rateInput).fill(String(opts.failureRatePct));
    await this.page.getByTestId(C.statusInput).fill(String(opts.statusCode));
    await this.toggleModule('chaos-mode');
  }

  async enableEnvSpoofer(opts: { date: string; timezone: string; geolocation: boolean }): Promise<void> {
    await this.page.getByTestId(C.spoofDateInput).fill(opts.date);
    await this.page.getByTestId(C.spoofTzInput).fill(opts.timezone);
    if (opts.geolocation) await this.page.getByTestId(C.spoofGeoCheckbox).check();
    await this.toggleModule('env-spoofer');
  }
}
