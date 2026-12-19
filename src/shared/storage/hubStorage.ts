import type { BuiltInModuleId, HubState } from '../types/module';
import { DEFAULT_HUB_STATE } from '../registry/builtInModules';
import { normalizeTestIdAttribute } from '../utils/testIdAttribute';

export const HUB_STORAGE_KEY = 'sqa_hub_state_v1';
export const SCREENSHOT_SESSION_KEY = 'sqa_hub_pending_screenshot';

function hasChromeStorage(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);
}

export function mergeWithDefaultHubState(partial: Partial<HubState> | undefined): HubState {
  if (!partial) return structuredClone(DEFAULT_HUB_STATE);
  return {
    ...DEFAULT_HUB_STATE,
    ...partial,
    modules: {
      ...DEFAULT_HUB_STATE.modules,
      ...(partial.modules ?? {})
    },
    presets: partial.presets?.length ? partial.presets : DEFAULT_HUB_STATE.presets,
    apiMocks: partial.apiMocks ?? [],
    headerRules: partial.headerRules ?? [],
    customRules: partial.customRules ?? [],
    envGroups: partial.envGroups?.length ? partial.envGroups : DEFAULT_HUB_STATE.envGroups,
    designOverlay: {
      ...DEFAULT_HUB_STATE.designOverlay,
      ...(partial.designOverlay ?? {})
    },
    pseudoL10n: {
      ...DEFAULT_HUB_STATE.pseudoL10n,
      ...(partial.pseudoL10n ?? {})
    },
    recordedActions: partial.recordedActions ?? [],
    qaNotesByDomain: partial.qaNotesByDomain ?? {},
    trackerConfig: {
      trello: {
        ...DEFAULT_HUB_STATE.trackerConfig.trello,
        ...(partial.trackerConfig?.trello ?? {})
      },
      jira: {
        ...DEFAULT_HUB_STATE.trackerConfig.jira,
        ...(partial.trackerConfig?.jira ?? {})
      },
      github: {
        ...DEFAULT_HUB_STATE.trackerConfig.github,
        ...(partial.trackerConfig?.github ?? {})
      },
      slack: {
        ...DEFAULT_HUB_STATE.trackerConfig.slack,
        ...(partial.trackerConfig?.slack ?? {})
      }
    },
    openApiSpecText: partial.openApiSpecText ?? '',
    spoofConfig: {
      ...DEFAULT_HUB_STATE.spoofConfig,
      ...(partial.spoofConfig ?? {})
    },
    chaosConfig: {
      ...DEFAULT_HUB_STATE.chaosConfig,
      ...(partial.chaosConfig ?? {})
    },
    roleSnapshots: partial.roleSnapshots ?? [],
    snapshots: partial.snapshots ?? [],
    formDrafts: partial.formDrafts ?? {},
    aiConfig: {
      ...DEFAULT_HUB_STATE.aiConfig,
      ...(partial.aiConfig ?? {})
    },
    thirdPartyBlockPatterns:
      partial.thirdPartyBlockPatterns ?? DEFAULT_HUB_STATE.thirdPartyBlockPatterns,
    visualEmulation: {
      ...DEFAULT_HUB_STATE.visualEmulation,
      ...(partial.visualEmulation ?? {})
    },
    tempEmailAlias: partial.tempEmailAlias ?? DEFAULT_HUB_STATE.tempEmailAlias,
    testIdAttribute: normalizeTestIdAttribute(partial.testIdAttribute),
    wsMocks: partial.wsMocks ?? []
  };
}

export async function getHubState(): Promise<HubState> {
  if (!hasChromeStorage()) {
    return structuredClone(DEFAULT_HUB_STATE);
  }
  const res = await chrome.storage.local.get(HUB_STORAGE_KEY);
  return mergeWithDefaultHubState(res[HUB_STORAGE_KEY] as Partial<HubState> | undefined);
}

export async function saveHubState(nextState: HubState): Promise<HubState> {
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [HUB_STORAGE_KEY]: nextState });
  }
  return nextState;
}

let updateQueue: Promise<unknown> = Promise.resolve();

export function updateHubState(
  updater: (prev: HubState) => HubState
): Promise<HubState> {
  const task = updateQueue.then(async () => {
    const prev = await getHubState();
    const next = updater(prev);
    return saveHubState(next);
  });
  updateQueue = task.catch(() => {});
  return task;
}

export async function toggleModuleEnabled(
  moduleId: BuiltInModuleId,
  enabled?: boolean
): Promise<HubState> {
  return updateHubState((prev) => {
    const current = prev.modules[moduleId];
    const nextEnabled = enabled ?? !current.enabled;
    return {
      ...prev,
      activePresetId: null,
      modules: {
        ...prev.modules,
        [moduleId]: {
          ...current,
          enabled: nextEnabled
        }
      }
    };
  });
}

export async function applyPresetById(presetId: string | null): Promise<HubState> {
  return updateHubState((prev) => {
    const preset = presetId ? prev.presets.find((p) => p.id === presetId) : undefined;
    const nextModules = { ...prev.modules };
    for (const key of Object.keys(nextModules) as BuiltInModuleId[]) {
      nextModules[key] = {
        ...nextModules[key],
        enabled: preset ? preset.moduleIds.includes(key) : false
      };
    }
    return {
      ...prev,
      activePresetId: preset ? preset.id : null,
      modules: nextModules
    };
  });
}

export function subscribeHubState(callback: (state: HubState) => void): () => void {
  if (!hasChromeStorage() || !chrome.storage.onChanged) {
    return () => {};
  }
  const listener = (
    changes: Record<string, chrome.storage.StorageChange>,
    areaName: string
  ) => {
    if (areaName === 'local' && changes[HUB_STORAGE_KEY]) {
      callback(mergeWithDefaultHubState(changes[HUB_STORAGE_KEY].newValue as Partial<HubState>));
    }
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}
