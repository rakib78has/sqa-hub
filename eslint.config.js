// @ts-check
import tseslint from 'typescript-eslint';
import playwright from 'eslint-plugin-playwright';
import globals from 'globals';

const SPEC_SELECTOR_MSG =
  'Specs must not touch selectors or the raw Page. Add a method/locator to a page object or component in e2e/pages or e2e/components.';

export default tseslint.config(
  {
    ignores: ['dist/**', 'release/**', 'node_modules/**', 'playwright-report/**', 'test-results/**']
  },

  // ── Test-id contract ──────────────────────────────────────────────
  {
    files: ['src/shared/testids/**/*.ts'],
    extends: [tseslint.configs.recommended]
  },

  // ── E2E: all files ───────────────────────────────────────────────
  {
    files: ['e2e/**/*.ts'],
    extends: [tseslint.configs.recommended, playwright.configs['flat/recommended']],
    languageOptions: {
      globals: { ...globals.node },
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname }
    },
    settings: {
      playwright: { globalAliases: { test: ['test'] } }
    },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/await-thenable': 'error',
      'playwright/missing-playwright-await': 'error',
      'playwright/no-focused-test': 'error',
      'playwright/no-skipped-test': 'warn',
      'playwright/no-wait-for-timeout': 'error',
      'playwright/no-wait-for-selector': 'error',
      'playwright/no-force-option': 'error',
      'playwright/no-page-pause': 'error',
      'playwright/no-networkidle': 'error',
      'playwright/prefer-web-first-assertions': 'error',
      'playwright/no-useless-await': 'error',
      'playwright/no-raw-locators': 'off',
      // POM assertion helpers (expectModuleOn, expectUrl, expectNoRuntimeErrors) count as assertions.
      'playwright/expect-expect': ['error', { assertFunctionPatterns: ['^expect[A-Z]'] }]
    }
  },

  // ── E2E: page objects & components may only use the TID contract ─
  {
    files: ['e2e/pages/**/*.ts', 'e2e/components/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.property.name='getByTestId'] > Literal:first-child",
          message: "Use TID from '@app/shared/testids' instead of a hard-coded test-id string."
        },
        {
          selector:
            "CallExpression[callee.property.name='getByTestId'] > TemplateLiteral:first-child",
          message: "Use a TID function (e.g. TID.sidepanel.tab(tab)) instead of a template string."
        }
      ]
    }
  },

  // ── E2E: specs are selector-free ─────────────────────────────────
  {
    files: ['e2e/specs/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@playwright/test',
              message: "Import { test, expect } from '@e2e/fixtures' so every spec gets the same fixtures."
            }
          ],
          patterns: [
            {
              group: ['**/pages/**', '**/components/**', '@e2e/pages/*', '@e2e/components/*'],
              message: 'Get page objects from fixtures, do not construct them in specs.'
            }
          ]
        }
      ],
      'no-restricted-syntax': [
        'error',
        { selector: "MemberExpression[property.name='page']", message: SPEC_SELECTOR_MSG },
        {
          selector:
            "CallExpression[callee.property.name=/^(locator|getByTestId|getByRole|getByText|getByLabel|getByPlaceholder|getByTitle|getByAltText|\\$|\\$\\$)$/]",
          message: SPEC_SELECTOR_MSG
        }
      ]
    }
  }
);
