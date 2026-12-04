# Chrome Web Store & Edge Add-ons Submission Guide — SQA Hub

Use this checklist and permission justification template when submitting `release/sqa-hub-v1.0.0.zip` to the Chrome Web Store or Microsoft Edge Add-ons Developer Dashboard.

---

## Single Purpose Statement
> SQA Hub provides Software Quality Assurance (SQA) engineers and web developers with a modular, local-first toolkit for element locator inspection, accessibility/layout auditing, API response mocking, security header/fuzz testing, and bug reproduction evidence capture.

---

## Permission Justifications (Copy for Store Dashboard)

| Permission | Purpose / Justification |
| :--- | :--- |
| `<all_urls>` | SQA engineers test arbitrary development, staging, preview, and production URLs across any domain. Required so content scripts can run locator overlays, API mocks, form autofill, visual/layout audits, and console/network capture on whichever application the tester is validating. |
| `storage` | Persists module On/Off states, presets, mock rules, header rules, custom CSS/JS snippets, and domain QA notes locally in `chrome.storage.local` and captures temporary screenshot contexts in `chrome.storage.session`. |
| `activeTab` & `tabs` | Resolves the active inspected web page tab for screenshots (`captureVisibleTab`), environment URL switching (`tabs.update`), SW/cache audits, and cross-surface DevTools/Side Panel telemetry correlation. |
| `scripting` | Dynamically injects and removes user-configured custom CSS rules on matching URLs (`insertCSS`/`removeCSS`) and reads page storage/computed metrics during active QA audits. |
| `sidePanel` | Hosts the persistent SQA Hub Workspace alongside the webpage under test so engineers can inspect layouts, run test matrices, diff screenshots, and convert payloads without losing page context. |
| `cookies` | Enables the DevTools Storage & JWT viewer, GDPR pre-consent tracking cookie verifier, HttpOnly cookie security audit, Cookie Bloat (`>4KB` HTTP 431) check, Multi-Role Session Snapshots, and single-origin Reset Site cleanup. |
| `declarativeNetRequest` | Powers the Header Manager (`modifyHeaders` for QA debug/CORS/auth headers) and the 3rd-Party Blocker (`block` rules to isolate app bugs from analytics/ads). |
| `management` | Powers the built-in Extension Manager tab so SQA testers can quickly enable/disable other testing extensions alongside SQA Hub profiles without navigating away to `chrome://extensions`. |
| `userScripts` | Runs user-authored custom JavaScript test helpers in the `MAIN` world on Chrome Developer/User Scripts mode (`chrome.userScripts`), safely separated from extension privileges. |
| `browsingData` | Powers the One-Click Site Reset (`site-reset`) tool to wipe cache, cookies, IndexedDB, localStorage, and Service Workers strictly scoped to the current test origin (`origins: [origin]`). |

---

## Pre-Submission Assets Checklist
- [x] Extension Icons (`public/icons/icon16.png`, `icon48.png`, `icon128.png`)
- [x] Upload Archive (`npm run package` -> `release/sqa-hub-v1.0.0.zip`)
- [x] Privacy Policy Document (`PRIVACY.md`)
- [ ] Host `PRIVACY.md` at a public URL (e.g. GitHub raw/Pages link) for the Store Privacy URL field
- [ ] Capture `1280x800` screenshots (Popup, Side Panel Tools, DevTools API Mock/Fuzz, Screenshot Annotator) and a `440x280` small promo tile before uploading to Chrome Web Store (`$5` developer fee) or Microsoft Edge Add-ons (`$0` free)
