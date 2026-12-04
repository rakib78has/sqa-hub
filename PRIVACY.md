# Privacy Policy — SQA Hub

**Effective Date:** December 5, 2026

SQA Hub is a local-first browser developer and software quality assurance extension. Protecting user and organization data is core to its architecture.

## 1. Data Collection & Storage
- **No Telemetry or Tracking**: SQA Hub does **not** collect, sell, track, or transmit personal analytics, browsing history, cookies, or page contents to any developer-owned remote server.
- **Local Storage Only**: Extension configuration, module toggles, mock rules, QA notes, and temporary bug report contexts are stored exclusively on your local device via `chrome.storage.local` and `chrome.storage.session`.
- **In-Memory Tab Telemetry**: Captured network headers/payloads, console errors, WebSocket frames, and flight steps remain strictly in local browser memory per active session and are cleared when the tab navigates or closes.

## 2. Optional User-Initiated External Network Requests
SQA Hub communicates with external services **only** when explicitly configured and triggered by you:
- **Issue Tracker Integrations (`tracker-sync`)**: When you enter your own Trello, Jira, GitHub, or Slack credentials/webhook and click **Push**, the bug report and screenshot you choose are sent directly from your browser to that configured endpoint.
- **Optional BYOK AI Assistant (`ai-assistant`)**: Offline heuristics run locally by default. Requests leave your browser only if you supply your own OpenAI/Gemini/compatible API endpoint & key and trigger AI polishing.
- **API Replay / Fuzzing / Link Checker**: Requests go solely to the target URLs you explicitly inspect or test.

## 3. Permissions Used & Why
All browser permissions in `manifest.json` (`storage`, `activeTab`, `scripting`, `sidePanel`, `tabs`, `cookies`, `declarativeNetRequest`, `management`, `userScripts`, `browsingData`, and `<all_urls>`) operate locally at user discretion to inspect DOM selectors, mock APIs, inject custom test CSS/JS rules, toggle QA extensions, audit cookies/security headers, and capture bug screenshots.

## 4. Data Deletion
You can reset per-site storage from SQA Hub at any time using **Reset Site**, clear DevTools telemetry with **Clear**, or permanently remove all stored settings by uninstalling the extension.
