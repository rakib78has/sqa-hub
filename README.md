# SQA Hub — All-in-One Modular SQA Web Extension

**SQA Hub** is a modular Manifest V3 Chrome & Edge browser extension built with **React 19, TypeScript, Vite, Tailwind CSS, Vitest, and Playwright POM E2E automation**. It bundles **65 modular built-in QA tools** with per-module On/Off toggles, preset profiles, site-scoped rules, a full DevTools panel, a Side Panel workspace, a Canvas screenshot annotator, and a Tab video recorder.

---

## Highlights & Shortcuts

- **Extension UI Surfaces**: Popup (`popup.html`), Persistent Side Panel (`sidepanel.html`), DevTools Tab (`devtools.html` / `panel.html`), Bug Annotator (`annotator.html`), Tab Recorder (`recorder.html`)
- **Command Palette**: `Ctrl+Shift+K` inside Popup or Side Panel for fuzzy module search & 1-click toggles
- **Global MV3 Shortcuts** (customizable at `chrome://extensions/shortcuts`):
  - `Alt+Shift+Q` — Open SQA Hub Side Panel
  - `Alt+Shift+S` — Capture Visible Tab & Open Bug Annotator

---

## Built-in Modules Overview (65 Total)

### Phase 1 — Core Inspection, Mocking & Bug Reporting (12 Modules)
- **Smart Locator Inspector** (`locator-inspector`) — Playwright, Cypress, CSS & XPath selectors with `1 of N` uniqueness verification
- **Test-ID Highlighter** (`testid-highlighter`) — Highlights `data-testid` / `data-cy` attributes and interactive elements missing test IDs
- **Smart & Edge-Case Form Autofill** (`form-autofill`) — Valid international, Bangladesh (`017...`), and SQLi/XSS/boundary payloads
- **Broken Asset & Link Scanner** (`broken-scanner`), **Ruler & Responsive Grid** (`ruler-grid`), **Accessibility & Contrast Audit** (`a11y-audit`)
- **API Response Mocker** (`api-mocker`), **Request/Response Header Manager** (`header-manager`), **DevTools Network Watch & Replay** (`devtools-network`)
- **Bug Context Collector & Annotator** (`bug-collector`), **Custom CSS/JS Hub** (`custom-scripts`), **External Extension Switcher** (`extension-manager`)

### Phase 2 — Environment, Visual Diffing, Security & Exploratory QA (14 Modules)
- `env-switcher`, `site-reset`, `qr-preview` (offline SVG QR code generator)
- `design-overlay` (Figma/mockup overlay), `style-inspector`, `pseudo-l10n` (`1.5x` text expansion & RTL toggle)
- `action-recorder`, `dom-boundary-detector` (Shadow DOM & nested `<iframe>` markers)
- `secret-scanner`, `security-audit`, `web-vitals` (`LCP`, `CLS`, `INP`, `TTFB`)
- `tab-recorder`, `dummy-file-gen`, `qa-notes`

### Phase 3 — Integrations, Contracts, Chaos & AI Assistance (12 Modules)
- `tracker-sync` (Trello, Jira, GitHub, Slack push with annotated screenshot), `ai-assistant` (local heuristic or BYOK LLM)
- `openapi-validator`, `ws-inspector`, `graphql-inspector`, `analytics-inspector` (`dataLayer` / GA4 / Pixel)
- `env-spoofer` (Date/Timezone/Geolocation), `chaos-mode` (failure rate / latency / offline), `role-switcher`
- `seo-auditor`, `snapshot-diff`, `form-draft-saver`

### Phase 4 — Automation Power Tools, Layout, Privacy & Toolbox (17 Modules)
- `command-palette`, `sandbox-cards` (Stripe/Visa/MC/3DS/SSLCommerz), `temp-inbox-otp` (disposable aliases & OTP extractor)
- `flight-recorder` (rolling repro steps embedded in bug reports), `pom-generator` (Playwright/Cypress/Selenium POM + flaky selector detector)
- `csv-form-runner`, `har-exporter` (HAR 1.2 JSON export), `overflow-zindex-finder`, `dead-click-detector`
- `third-party-blocker` (MV3 DNR blocker rules), `spa-leak-watcher`, `sw-cache-buster`, `media-mocker` (synthetic webcam/mic)
- `visual-emulation` (Protanopia/Deuteranopia/Tritanopia SVG filters, reduced-motion, print, dark invert, `<44px` touch targets)
- `api-burst-tester`, `cookie-consent-verifier` (GDPR pre-consent check), `qa-micro-toolbox` (JSON, Epoch UTC/BDT, Base64, UUID/SHA-256, Regex)

### Phase 5 — Security Fuzzing, Pixel-Diff & Triage (10 Modules)
- `api-fuzzer` (SQLi, XSS, null, boundary, auth-strip, malformed JSON fuzzer)
- `jwt-tamper` (claim tampering, `alg=none` test & Bearer replay)
- `security-header-grader` (`A–F` CSP, HSTS, X-Frame-Options, Referrer-Policy & wildcard CORS scorecard)
- `visual-regression-diff` (offline Canvas RGBA pixel-diff heatmap & mismatch `%`)
- `test-matrix-gen` (Positive/Boundary/Negative CSV & Playwright `expect()` code)
- `i18n-locale-auditor`, `ws-mocker` (virtual WebSocket auto-responder & push injector)
- `keyboard-a11y-runner`, `error-triage-pro` (1st-party vs 3rd-party console error grouping), `idb-bloat-inspector` (`>4KB` HTTP 431 cookie check)

---

## Quick Start (Local Build & Load Unpacked)

```powershell
npm install
npm run package
```

1. Open Chrome or Edge and navigate to `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select `dist/`.
4. *(Optional for Custom JS Rules on Chrome 138+)*: Open **Details** on SQA Hub and toggle **Allow User Scripts** ON.

To create an upload-ready extension archive locally, run `npm run package` — the ZIP output is saved to `release/sqa-hub-v1.0.0.zip`.

---

## Development & Automated Test Commands

| Script | Description |
| :--- | :--- |
| `npm run dev` | Watch-mode rebuild into `dist/` |
| `npm run typecheck` | Strict TypeScript type-check (`tsc --noEmit`) |
| `npm test` | Run Vitest unit & React Testing Library component suite (`tests/`) |
| `npm run build` | Type-check and compile production MV3 extension into `dist/` |
| `npm run package` | Build production `dist/` and package `release/sqa-hub-v<version>.zip` |
| `npm run test:smoke` | Run Playwright `@smoke` E2E tests |
| `npm run test:e2e` | Run full Playwright POM E2E suite against the local sandbox (`e2e/sandbox/`) |

---

## GitHub Actions CI/CD & Docs

- **CI/CD Workflow**: `.github/workflows/ci-cd.yml` runs type-check, Vitest, Vite production build, Playwright Chromium E2E tests, and `.zip` release packaging automatically on push / pull requests.
- **Privacy Policy**: See [PRIVACY.md](file:///C:/Users/USER/.gemini/antigravity/scratch/sqa-hub/PRIVACY.md).
- **Store Review Notes**: See [STORE_LISTING.md](file:///C:/Users/USER/.gemini/antigravity/scratch/sqa-hub/STORE_LISTING.md).
