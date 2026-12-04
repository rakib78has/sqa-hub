import type { RecordedAction } from '../types/module';

function escapeSingle(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export function formatRecordedPlaywright(
  actions: RecordedAction[],
  startUrl = 'https://example.com'
): string {
  const lines = [
    `import { test, expect } from '@playwright/test';`,
    ``,
    `test('recorded user flow', async ({ page }) => {`,
    `  await page.goto('${escapeSingle(startUrl)}');`
  ];

  for (const act of actions) {
    if (act.type === 'click') {
      lines.push(`  await ${act.playwrightSelector}.click();`);
    } else if (act.type === 'input') {
      lines.push(`  await ${act.playwrightSelector}.fill('${escapeSingle(act.value ?? '')}');`);
    } else if (act.type === 'change') {
      lines.push(`  await ${act.playwrightSelector}.selectOption('${escapeSingle(act.value ?? '')}');`);
    } else if (act.type === 'submit') {
      lines.push(`  // Submitted form via ${act.playwrightSelector}`);
    }
  }

  lines.push(`});`);
  return lines.join('\n');
}

export function formatRecordedCypress(
  actions: RecordedAction[],
  startUrl = 'https://example.com'
): string {
  const lines = [
    `describe('Recorded user flow', () => {`,
    `  it('completes flow', () => {`,
    `    cy.visit('${escapeSingle(startUrl)}');`
  ];

  for (const act of actions) {
    if (act.type === 'click') {
      lines.push(`    ${act.cypressSelector}.click();`);
    } else if (act.type === 'input') {
      lines.push(
        `    ${act.cypressSelector}.clear().type('${escapeSingle(act.value ?? '')}');`
      );
    } else if (act.type === 'change') {
      lines.push(`    ${act.cypressSelector}.select('${escapeSingle(act.value ?? '')}');`);
    } else if (act.type === 'submit') {
      lines.push(`    // Submitted form via ${act.cypressSelector}`);
    }
  }

  lines.push(`  });`, `});`);
  return lines.join('\n');
}
