import type {
  BrokenItem,
  CapturedAnalyticsEvent,
  CapturedConsoleLog,
  CapturedNetworkLog,
  CapturedRealtimeEvent,
  DeadClickEvent,
  FlightStepEvent,
  HubState,
  RecordedAction
} from '../shared/types/module';
import { isModuleActiveForHost } from '../shared/registry/builtInModules';
import { getHubState, subscribeHubState } from '../shared/storage/hubStorage';
import { sendBgMessage, type SqaHubMessage } from '../shared/messaging/bridge';
import { auditDocumentSeo } from '../shared/utils/seoAuditor';
import { setTestIdAttribute } from '../shared/utils/selectorEngine';
import { LocatorOverlayController } from './tools/locatorOverlay';
import { fillFormsOnPage } from './tools/formFiller';
import { UiInspectorController } from './tools/uiInspector';
import { StyleAndDesignController } from './tools/styleAndDesignOverlay';
import { PseudoL10nController } from './tools/pseudoL10nController';
import { AutomationEnhancerController, scanDomBoundaries } from './tools/actionRecorderController';
import { collectWebVitals, startWebVitalsObserver } from './tools/webVitalsCollector';
import { captureFormDraftFields, restoreFormDraftFields } from './tools/phase3PageTools';
import {
  bustSwAndCaches,
  fillSandboxCardFields,
  generatePomFromActivePage,
  getSpaLeakSnapshot,
  inspectSwAndCaches,
  pasteOtpOnPageFields,
  Phase4PageController,
  runCsvRowOnActivePage,
  scanLayoutStability
} from './tools/phase4PageTools';
import {
  generateTestMatrixFromActivePage,
  runI18nAuditOnActivePage,
  runIdbAndBloatAuditOnActivePage,
  runKeyboardA11yAuditOnActivePage
} from './tools/phase5PageTools';

const SHADOW_HOST_ID = 'sqa-hub-shadow-root';

function ensureShadowRoot(): ShadowRoot {
  let host = document.getElementById(SHADOW_HOST_ID);
  if (!host) {
    host = document.createElement('div');
    host.id = SHADOW_HOST_ID;
    Object.assign(host.style, {
      position: 'fixed',
      inset: '0',
      pointerEvents: 'none',
      zIndex: '2147483642'
    });
    const parent = document.documentElement || document.body;
    parent.appendChild(host);
  }
  return host.shadowRoot ?? host.attachShadow({ mode: 'open' });
}

let locatorCtrl: LocatorOverlayController | null = null;
let uiCtrl: UiInspectorController | null = null;
let styleDesignCtrl: StyleAndDesignController | null = null;
const pseudoCtrl = new PseudoL10nController();
let autoEnhancerCtrl: AutomationEnhancerController | null = null;
let phase4Ctrl: Phase4PageController | null = null;

function pushMocksToMainWorld(state: HubState): void {
  const host = window.location.hostname;
  const enabled = isModuleActiveForHost(state.modules['api-mocker'], host);
  window.dispatchEvent(
    new CustomEvent('sqa-hub:sync-mocks', {
      detail: {
        enabled,
        rules: state.apiMocks
      }
    })
  );

  const chaosEnabled = isModuleActiveForHost(state.modules['chaos-mode'], host);
  const spoofEnabled = isModuleActiveForHost(state.modules['env-spoofer'], host);
  window.dispatchEvent(
    new CustomEvent('sqa-hub:sync-phase3', {
      detail: {
        chaosEnabled,
        chaosConfig: state.chaosConfig,
        spoofEnabled,
        spoofConfig: state.spoofConfig
      }
    })
  );

  const mediaMockEnabled = isModuleActiveForHost(state.modules['media-mocker'], host);
  window.dispatchEvent(
    new CustomEvent('sqa-hub:sync-phase4', {
      detail: {
        mediaMockEnabled
      }
    })
  );

  const wsMockEnabled = isModuleActiveForHost(state.modules['ws-mocker'], host);
  window.dispatchEvent(
    new CustomEvent('sqa-hub:sync-phase5', {
      detail: {
        wsMockEnabled,
        wsMocks: state.wsMocks
      }
    })
  );
}

function applyHubStateToPage(state: HubState): void {
  pushMocksToMainWorld(state);
  // Before the early return below: the POM generator and recorder read it too.
  setTestIdAttribute(state.testIdAttribute);

  const host = window.location.hostname;
  const locatorOn = isModuleActiveForHost(state.modules['locator-inspector'], host);
  const testIdOn = isModuleActiveForHost(state.modules['testid-highlighter'], host);
  const rulerOn = isModuleActiveForHost(state.modules['ruler-grid'], host);
  const a11yOn = isModuleActiveForHost(state.modules['a11y-audit'], host);
  const styleOn = isModuleActiveForHost(state.modules['style-inspector'], host);
  const designOn = isModuleActiveForHost(state.modules['design-overlay'], host);
  const pseudoOn = isModuleActiveForHost(state.modules['pseudo-l10n'], host);
  const recorderOn = isModuleActiveForHost(state.modules['action-recorder'], host);
  const boundaryOn = isModuleActiveForHost(state.modules['dom-boundary-detector'], host);
  const flightOn = isModuleActiveForHost(state.modules['flight-recorder'], host);
  const deadClickOn = isModuleActiveForHost(state.modules['dead-click-detector'], host);
  const overflowOn = isModuleActiveForHost(state.modules['overflow-zindex-finder'], host);
  const visualOn = isModuleActiveForHost(state.modules['visual-emulation'], host);

  pseudoCtrl.apply(pseudoOn, state.pseudoL10n);

  const needsVisualOverlay =
    locatorOn ||
    testIdOn ||
    rulerOn ||
    a11yOn ||
    styleOn ||
    designOn ||
    recorderOn ||
    boundaryOn ||
    flightOn ||
    deadClickOn ||
    overflowOn ||
    visualOn;
  if (
    !needsVisualOverlay &&
    !locatorCtrl &&
    !uiCtrl &&
    !styleDesignCtrl &&
    !autoEnhancerCtrl &&
    !phase4Ctrl
  ) {
    return;
  }

  if (!document.documentElement) return;
  const shadow = ensureShadowRoot();
  if (!locatorCtrl) locatorCtrl = new LocatorOverlayController(shadow);
  if (!uiCtrl) uiCtrl = new UiInspectorController(shadow);
  if (!styleDesignCtrl) styleDesignCtrl = new StyleAndDesignController(shadow);
  if (!autoEnhancerCtrl) {
    autoEnhancerCtrl = new AutomationEnhancerController(shadow, (action: RecordedAction) => {
      void sendBgMessage({ type: 'RECORDED_ACTION_EVENT', action });
    });
  }
  if (!phase4Ctrl) {
    phase4Ctrl = new Phase4PageController(
      shadow,
      (step: FlightStepEvent) => {
        void sendBgMessage({ type: 'RECORD_FLIGHT_STEP', step });
      },
      (event: DeadClickEvent) => {
        void sendBgMessage({ type: 'RECORD_DEAD_CLICK', event });
      }
    );
  }

  locatorCtrl.setState(locatorOn, testIdOn, state.testIdAttribute);
  uiCtrl.setRulerGrid(rulerOn);
  uiCtrl.setA11yOverlay(a11yOn);
  styleDesignCtrl.setStyleInspector(styleOn);
  styleDesignCtrl.setDesignOverlay(designOn, state.designOverlay);
  autoEnhancerCtrl.setState(recorderOn, boundaryOn);
  phase4Ctrl.setState({
    flightEnabled: flightOn,
    deadClickEnabled: deadClickOn,
    overflowEnabled: overflowOn,
    visualEnabled: visualOn,
    visualConfig: state.visualEmulation
  });
}

// Relay MAIN world telemetry to background Service Worker
window.addEventListener('message', (ev) => {
  if (ev.source !== window || !ev.data || ev.data.source !== 'sqa-hub-main') return;
  if (ev.data.kind === 'network') {
    void sendBgMessage({ type: 'RECORD_NETWORK_LOG', log: ev.data.log as CapturedNetworkLog });
  } else if (ev.data.kind === 'console') {
    void sendBgMessage({ type: 'RECORD_CONSOLE_LOG', log: ev.data.log as CapturedConsoleLog });
  } else if (ev.data.kind === 'realtime') {
    void sendBgMessage({
      type: 'RECORD_REALTIME_EVENT',
      event: ev.data.event as CapturedRealtimeEvent
    });
  } else if (ev.data.kind === 'analytics') {
    void sendBgMessage({
      type: 'RECORD_ANALYTICS_EVENT',
      event: ev.data.event as CapturedAnalyticsEvent
    });
  }
});

chrome.runtime.onMessage.addListener(
  (msg: SqaHubMessage | { type: 'CONTENT_PING' }, _sender, sendResponse) => {
    if (msg.type === 'CONTENT_PING') {
      sendResponse({ ok: true });
      return;
    }

    // The module toggles are checked here, on the page itself, so a domain-scoped toggle
    // follows the site the tab is on now, whatever the side panel last saw.
    if (msg.type === 'RUN_FORM_AUTOFILL') {
      getHubState()
        .then((state) => {
          if (!isModuleActiveForHost(state.modules['form-autofill'], window.location.hostname)) {
            sendResponse({
              ok: false,
              error: 'Form & Edge-Case Autofill is off for this site. Turn it on, then retry.'
            });
            return;
          }
          sendResponse({ ok: true, ...fillFormsOnPage(msg.mode) });
        })
        .catch((err) => sendResponse({ ok: false, error: String(err) }));
      return true;
    }

    if (msg.type === 'RUN_PAGE_AUDIT') {
      const shadow = ensureShadowRoot();
      if (!uiCtrl) uiCtrl = new UiInspectorController(shadow);
      const ctrl = uiCtrl;
      getHubState()
        .then((state) =>
          ctrl.runFullAudit({
            assetScan: isModuleActiveForHost(state.modules['broken-scanner'], window.location.hostname),
            checkLinks: (urls) => sendBgMessage<BrokenItem[]>({ type: 'CHECK_LINKS_STATUS', urls })
          })
        )
        .then((report) => sendResponse(report))
        .catch((err) => sendResponse({ ok: false, error: String(err) }));
      return true;
    }

    if (msg.type === 'GET_WEB_VITALS') {
      sendResponse(collectWebVitals());
      return;
    }

    if (msg.type === 'GET_DOM_BOUNDARIES') {
      sendResponse(scanDomBoundaries(document));
      return;
    }

    if (msg.type === 'RUN_SEO_AUDIT') {
      sendResponse(auditDocumentSeo(document, window.location.href));
      return;
    }

    if (msg.type === 'CAPTURE_DOM_SNAPSHOT') {
      sendResponse({ html: document.documentElement?.outerHTML.slice(0, 80000) || '' });
      return;
    }

    if (msg.type === 'CAPTURE_FORM_DRAFT') {
      const urlKey = `${window.location.origin}${window.location.pathname}`;
      sendResponse({ urlKey, fields: captureFormDraftFields(), savedAt: Date.now() });
      return;
    }

    if (msg.type === 'RESTORE_FORM_DRAFT') {
      sendResponse({ ok: true, restoredCount: restoreFormDraftFields(msg.fields) });
      return;
    }

    if (msg.type === 'SEND_WS_FRAME') {
      window.dispatchEvent(
        new CustomEvent('sqa-hub:send-ws', {
          detail: { urlFilter: msg.urlFilter, payload: msg.payload }
        })
      );
      sendResponse({ ok: true });
      return;
    }

    if (msg.type === 'FILL_SANDBOX_CARD') {
      sendResponse({
        ok: true,
        filledCount: fillSandboxCardFields(msg.cardNumber, msg.exp, msg.cvv)
      });
      return;
    }

    if (msg.type === 'PASTE_OTP_ON_PAGE') {
      sendResponse({
        ok: true,
        pastedCount: pasteOtpOnPageFields(msg.otp)
      });
      return;
    }

    if (msg.type === 'GENERATE_POM_FOR_PAGE') {
      sendResponse(generatePomFromActivePage(msg.framework));
      return;
    }

    if (msg.type === 'RUN_CSV_ROW_ON_PAGE') {
      sendResponse(runCsvRowOnActivePage(msg.row, msg.submitAfterFill));
      return;
    }

    if (msg.type === 'SCAN_LAYOUT_STABILITY') {
      sendResponse(scanLayoutStability());
      return;
    }

    if (msg.type === 'GET_SPA_LEAK_SNAPSHOT') {
      sendResponse(getSpaLeakSnapshot());
      return;
    }

    if (msg.type === 'INSPECT_SW_AND_CACHES') {
      inspectSwAndCaches()
        .then((info) => sendResponse(info))
        .catch((err) => sendResponse({ swCount: 0, cacheNames: [], error: String(err) }));
      return true;
    }

    if (msg.type === 'BUST_SW_AND_CACHES') {
      bustSwAndCaches()
        .then((res) => sendResponse(res))
        .catch((err) => sendResponse({ unregistered: 0, clearedCaches: 0, error: String(err) }));
      return true;
    }

    if (msg.type === 'GET_PAGE_TEXT_FOR_REGEX') {
      sendResponse({
        text: (document.body?.innerText || '').slice(0, 60000)
      });
      return;
    }

    if (msg.type === 'GENERATE_TEST_MATRIX') {
      sendResponse(generateTestMatrixFromActivePage());
      return;
    }

    if (msg.type === 'RUN_I18N_AUDIT') {
      sendResponse(runI18nAuditOnActivePage());
      return;
    }

    if (msg.type === 'RUN_KEYBOARD_A11Y_AUDIT') {
      sendResponse(runKeyboardA11yAuditOnActivePage());
      return;
    }

    if (msg.type === 'RUN_IDB_BLOAT_AUDIT') {
      runIdbAndBloatAuditOnActivePage()
        .then((res) => sendResponse(res))
        .catch((err) => sendResponse({ error: String(err) }));
      return true;
    }

    if (msg.type === 'PUSH_FAKE_WS_EVENT') {
      window.dispatchEvent(
        new CustomEvent('sqa-hub:push-fake-ws', {
          detail: {
            urlFilter: msg.urlFilter,
            payload: msg.payload,
            protocol: msg.protocol
          }
        })
      );
      sendResponse({ ok: true });
      return;
    }
  }
);

async function bootstrapContent(): Promise<void> {
  startWebVitalsObserver();
  const state = await getHubState();
  applyHubStateToPage(state);
  subscribeHubState((next) => applyHubStateToPage(next));
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    void bootstrapContent();
  });
} else {
  void bootstrapContent();
}

// Immediately push cached mocks even before DOMContentLoaded
void getHubState().then((s) => pushMocksToMainWorld(s));
