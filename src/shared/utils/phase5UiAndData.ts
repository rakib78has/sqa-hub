import type {
  GeneratedTestCaseRow,
  I18nLocaleIssue,
  TestMatrixReport
} from '../types/module';

export interface FormFieldDescriptor {
  name: string;
  type: string;
  required: boolean;
  minLength?: number;
  maxLength?: number;
  selector: string;
}

export function buildTestMatrixFromInputs(
  url: string,
  inputs: FormFieldDescriptor[]
): TestMatrixReport {
  const cases: GeneratedTestCaseRow[] = [];
  const assertions: string[] = [];

  inputs.forEach((field, idx) => {
    const lowerName = field.name.toLowerCase();
    const lowerType = field.type.toLowerCase();

    let validVal = 'ValidQAValue';
    let boundaryVal = 'A'.repeat(Math.min(field.maxLength || 256, 256));
    let invalidVal = '';

    if (lowerType === 'email' || lowerName.includes('email')) {
      validVal = 'qa.user@example.com';
      boundaryVal = `${'a'.repeat(50)}@sub.example.com`;
      invalidVal = 'invalid-email@';
    } else if (lowerType === 'tel' || lowerName.includes('phone')) {
      validVal = '+8801711223344';
      boundaryVal = '017112233445566778899';
      invalidVal = 'abc-phone-!@#';
    } else if (lowerType === 'number') {
      validVal = '42';
      boundaryVal = String(field.maxLength || 999999);
      invalidVal = '-999';
    } else if (lowerType === 'password') {
      validVal = 'SqaHub#2026!';
      boundaryVal = field.minLength ? 'a'.repeat(Math.max(1, field.minLength - 1)) : '123';
      invalidVal = '';
    }

    cases.push({
      id: `tc-${idx}-pos`,
      field: field.name,
      caseType: 'positive',
      title: `${field.name}: accepts valid ${lowerType || 'text'} value`,
      inputValue: validVal,
      expectedOutcome: 'Validation passes without inline error'
    });

    cases.push({
      id: `tc-${idx}-bnd`,
      field: field.name,
      caseType: 'boundary',
      title: `${field.name}: boundary min/max length handling`,
      inputValue: boundaryVal,
      expectedOutcome: 'Respects minLength/maxLength without UI overflow'
    });

    cases.push({
      id: `tc-${idx}-neg`,
      field: field.name,
      caseType: 'negative',
      title: `${field.name}: rejects ${field.required ? 'empty/invalid' : 'invalid format'} input`,
      inputValue: invalidVal,
      expectedOutcome: field.required
        ? 'Displays required/format validation message'
        : 'Sanitizes or rejects invalid format cleanly'
    });

    const escSel = field.selector.replace(/'/g, "\\'");
    const escValid = validVal.replace(/'/g, "\\'");
    assertions.push(
      `  await page.locator('${escSel}').fill('${escValid}');\n  await expect(page.locator('${escSel}')).toHaveValue('${escValid}');`
    );
  });

  const csvLines = [
    'id,field,caseType,title,inputValue,expectedOutcome',
    ...cases.map((c) =>
      [c.id, c.field, c.caseType, c.title, c.inputValue, c.expectedOutcome]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(',')
    )
  ];

  const playwrightSnippet = [
    `import { test, expect } from '@playwright/test';`,
    ``,
    `test('auto-generated form validation matrix', async ({ page }) => {`,
    `  await page.goto('${url.replace(/'/g, "\\'")}');`,
    ...assertions,
    `});`
  ].join('\n');

  return {
    url,
    cases,
    csvText: csvLines.join('\n'),
    playwrightSnippet
  };
}

export function diffRgbaPixels(
  bufA: Uint8ClampedArray,
  bufB: Uint8ClampedArray,
  width: number,
  height: number,
  threshold = 24
): {
  changedPixels: number;
  totalPixels: number;
  mismatchPct: number;
  diffMask: Uint8ClampedArray;
} {
  const totalPixels = Math.max(0, width * height);
  const diffMask = new Uint8ClampedArray(totalPixels * 4);
  if (totalPixels === 0) {
    return { changedPixels: 0, totalPixels: 0, mismatchPct: 0, diffMask };
  }

  let changedPixels = 0;
  for (let i = 0; i < totalPixels; i++) {
    const off = i * 4;
    const dr = Math.abs((bufA[off] ?? 0) - (bufB[off] ?? 0));
    const dg = Math.abs((bufA[off + 1] ?? 0) - (bufB[off + 1] ?? 0));
    const db = Math.abs((bufA[off + 2] ?? 0) - (bufB[off + 2] ?? 0));

    if (dr + dg + db > threshold * 2) {
      changedPixels += 1;
      // Highlight diff pixel in vivid red
      diffMask[off] = 239;
      diffMask[off + 1] = 68;
      diffMask[off + 2] = 68;
      diffMask[off + 3] = 240;
    } else {
      // Dim unchanged background pixel
      const lum = Math.round(((bufB[off] ?? 0) + (bufB[off + 1] ?? 0) + (bufB[off + 2] ?? 0)) / 6);
      diffMask[off] = lum;
      diffMask[off + 1] = lum;
      diffMask[off + 2] = lum;
      diffMask[off + 3] = 255;
    }
  }

  const mismatchPct = Number(((changedPixels / totalPixels) * 100).toFixed(2));
  return { changedPixels, totalPixels, mismatchPct, diffMask };
}

const TEMPLATE_PLACEHOLDER_RE = /\{\{[^}]{1,48}\}\}|\$\{[^}]{1,48}\}/;
const RAW_JS_VALUE_RE = /\b(undefined|NaN)\b|\[object Object\]/;
const RAW_ISO_DATE_RE = /\b20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?\b/;
const UNTRANSLATED_KEY_RE =
  /\b(?:auth|common|error|errors|nav|btn|label|title|form|checkout|dashboard|profile|validation)\.[a-z0-9_]+(?:\.[a-z0-9_]+)*\b/;

export function scanTextForI18nIssues(
  entries: Array<{ selector: string; text: string }>
): I18nLocaleIssue[] {
  const issues: I18nLocaleIssue[] = [];

  for (const item of entries) {
    const text = item.text.trim();
    if (!text) continue;

    if (RAW_JS_VALUE_RE.test(text)) {
      issues.push({
        kind: 'raw-js-value',
        selector: item.selector,
        snippet: text.slice(0, 100)
      });
    } else if (TEMPLATE_PLACEHOLDER_RE.test(text)) {
      issues.push({
        kind: 'template-placeholder',
        selector: item.selector,
        snippet: text.slice(0, 100)
      });
    } else if (UNTRANSLATED_KEY_RE.test(text) && !text.includes('@') && !/^https?:/i.test(text)) {
      issues.push({
        kind: 'untranslated-key',
        selector: item.selector,
        snippet: text.slice(0, 100)
      });
    } else if (RAW_ISO_DATE_RE.test(text)) {
      issues.push({
        kind: 'raw-iso-date',
        selector: item.selector,
        snippet: text.slice(0, 100)
      });
    }

    if (issues.length >= 40) break;
  }

  return issues;
}
