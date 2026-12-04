import type { LocatorResult } from '../types/module';

export interface PomFieldInput {
  propName: string;
  locator: LocatorResult;
}

export function detectFlakySelector(selector: string): string | null {
  if (/#:r[a-z0-9]+:/i.test(selector) || /id=["']:r[a-z0-9]+:/i.test(selector)) {
    return 'Uses React auto-generated dynamic ID (:r...:)';
  }
  if (/\.(?:css|sc)-[a-z0-9]{5,}/i.test(selector)) {
    return 'Uses hashed CSS-in-JS class name';
  }
  const nthCount = (selector.match(/:nth-of-type\(/g) ?? []).length;
  if (nthCount >= 2) {
    return 'Deep positional :nth-of-type() chain is brittle to DOM reordering';
  }
  return null;
}

export function toCamelIdentifier(raw: string, fallbackIndex: number): string {
  const cleaned = raw
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (cleaned.length === 0) return `element${fallbackIndex}`;
  const [first, ...rest] = cleaned;
  const ident =
    first.toLowerCase() +
    rest.map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join('');
  return /^[0-9]/.test(ident) ? `el${ident}` : ident;
}

export function generatePomClass(
  fields: PomFieldInput[],
  framework: 'playwright' | 'cypress' | 'selenium',
  className = 'TargetPage'
): { code: string; flakyWarnings: string[] } {
  const flakyWarnings: string[] = [];
  const usedNames = new Set<string>();

  const uniqueFields = fields.map((f, idx) => {
    let name = f.propName;
    if (usedNames.has(name)) name = `${name}${idx + 1}`;
    usedNames.add(name);

    const flakyCss = detectFlakySelector(f.locator.css);
    if (flakyCss && f.locator.playwright.startsWith('page.locator(')) {
      flakyWarnings.push(`${name}: ${flakyCss} (${f.locator.css})`);
    }
    return { name, locator: f.locator };
  });

  if (framework === 'playwright') {
    const getters = uniqueFields.map((f) => {
      const expr = f.locator.playwright.replace(/^page\./, 'this.page.');
      return `  get ${f.name}() {\n    return ${expr};\n  }`;
    });
    return {
      code: [
        `import type { Page } from '@playwright/test';`,
        ``,
        `export class ${className} {`,
        `  constructor(private readonly page: Page) {}`,
        ``,
        ...getters,
        `}`
      ].join('\n'),
      flakyWarnings
    };
  }

  if (framework === 'cypress') {
    const methods = uniqueFields.map((f) => {
      const expr = f.locator.cypress;
      return `  ${f.name}() {\n    return ${expr};\n  }`;
    });
    return {
      code: [`export class ${className} {`, ...methods, `}`].join('\n'),
      flakyWarnings
    };
  }

  // Selenium Python
  const pyAttrs = uniqueFields.map((f) => {
    const escapedCss = f.locator.css.replace(/'/g, "\\'");
    return `    ${f.name} = (By.CSS_SELECTOR, '${escapedCss}')`;
  });
  return {
    code: [
      `from selenium.webdriver.common.by import By`,
      ``,
      `class ${className}:`,
      `    def __init__(self, driver):`,
      `        self.driver = driver`,
      ``,
      ...pyAttrs
    ].join('\n'),
    flakyWarnings
  };
}
