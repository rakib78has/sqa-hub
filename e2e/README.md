# SQA Hub E2E (Playwright + TypeScript, POM)

End-to-end tests for the SQA Hub MV3 extension. Each test launches Chromium with the built
extension (`dist/`) and drives the popup, side panel, DevTools panel and annotator against a
local sandbox site.

## Run

```bash
npm run build            # tests load dist/, so build first
npm run test:e2e         # full suite
npm run test:smoke       # @smoke only (runs on every PR)
SQA_E2E_HEADED=1 npm run test:e2e   # watch it in a real window
npm run lint             # POM + test-id rules (CI fails on any error)
```

## Folder structure

```
e2e/
├── playwright.config.ts
├── fixtures/            setup layer: specs import { test, expect } from '@e2e/fixtures'
│   ├── extension.fixture.ts   browser context with the extension + extensionId
│   ├── pages.fixture.ts       one fixture per page object
│   └── index.ts
├── pages/               one class per screen/route
│   ├── base/BaseExtensionPage.ts
│   ├── extension/       SidePanelPage, PopupPage, DevToolsPanelPage, AnnotatorPage, RecorderPage
│   └── sandbox/QaSandboxPage.ts
├── components/          reusable parts inside a page
│   ├── sidepanel/       one class per side panel tab (ToolsTab, EnvTab, Phase4LayoutToolboxTab, ...)
│   ├── devtools/        one class per DevTools sub-tab (MocksTab, ReplayTab, SecurityFuzzTab, ...)
│   ├── overlay/         ShadowOverlay (content-script overlay on the inspected page)
│   └── shared/          ModuleToggleList, CommandPalette
├── specs/               test logic only, no selectors
│   ├── smoke/
│   ├── core/
│   └── tools/
├── data/                test data and builders
├── utils/               non-UI helpers (clipboard, storage)
└── sandbox/             local fake site + its own SANDBOX_TID
```

## Rules

```
specs ──▶ fixtures ──▶ pages ──▶ components ──▶ src/shared/testids (TID)
                                                     ▲
                                  app components ────┘
```

1. **Test-ids come from one place.** `src/shared/testids` exports `TID`. App components render
   `data-testid={TID.sidepanel.tools.auditResultsBox}` and page objects use
   `getByTestId(TID.sidepanel.tools.auditResultsBox)`. Rename an id there and both sides follow.
   Delete one and `tsc` fails, instead of a test failing at runtime.
2. **Locators live only in `pages/` and `components/`.** Specs call page-object methods and assert
   on page-object locators. ESLint blocks `.page`, `locator()`, `getBy*()` in specs.
3. **Prefer role/label locators** for real UI (`getByRole`, `getByLabel`), use `TID` for
   everything else. Never a hand-written CSS selector or test-id string.
4. **Web-first assertions only.** `await expect(locator).toBeVisible()`, not
   `expect(await locator.count())`. For values that are not on a locator, use `expect.poll`.
5. **No sleeps.** `waitForTimeout`, `test.only` and `force: true` are lint errors.
6. **Tags:** `@smoke` runs on every PR, `@regression` runs on main. Use the `tag` option:
   `test.describe('...', { tag: '@regression' }, ...)`.

## Adding a test

1. Feature has a new control? Add its id to `src/shared/testids/<area>.ts` and use it in the component.
2. Add a locator or method to the tab/page class (`components/sidepanel/XxxTab.ts`).
3. Put fixed inputs in `data/`.
4. Write the spec in `specs/<group>/` using only fixtures, page objects and `expect`.
5. `npm run lint && npm run typecheck && npm run test:e2e`.

## When the UI changes

| Change | Where you edit |
| --- | --- |
| Test-id renamed | `src/shared/testids` only |
| Control moved to another tab | that tab's component class |
| Flow changed (extra step) | the page/component method |
| Expected behaviour changed | the spec |
