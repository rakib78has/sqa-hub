import type { ConfigExportBundle, HubState } from '../types/module';
import { DEFAULT_HUB_STATE } from '../registry/builtInModules';
import { parseTestIdAttribute } from './testIdAttribute';

export function exportHubBundle(state: HubState): ConfigExportBundle {
  return {
    schemaVersion: 1,
    app: 'sqa-hub',
    exportedAt: new Date().toISOString(),
    state: {
      modules: state.modules,
      presets: state.presets,
      apiMocks: state.apiMocks,
      headerRules: state.headerRules,
      customRules: state.customRules,
      slowThresholdMs: state.slowThresholdMs,
      testIdAttribute: state.testIdAttribute,
      envGroups: state.envGroups,
      qaNotesByDomain: state.qaNotesByDomain
    }
  };
}

export interface BundleValidationResult {
  ok: boolean;
  bundle?: ConfigExportBundle;
  error?: string;
}

export function parseAndValidateHubBundle(rawJson: string): BundleValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Bundle must be a JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.app !== 'sqa-hub' || obj.schemaVersion !== 1) {
    return { ok: false, error: 'Unsupported bundle format or schemaVersion (expected sqa-hub v1).' };
  }

  if (!obj.state || typeof obj.state !== 'object') {
    return { ok: false, error: 'Missing "state" object inside bundle.' };
  }

  const st = obj.state as Record<string, unknown>;
  if (st.apiMocks !== undefined && !Array.isArray(st.apiMocks)) {
    return { ok: false, error: '"state.apiMocks" must be an array.' };
  }
  if (st.headerRules !== undefined && !Array.isArray(st.headerRules)) {
    return { ok: false, error: '"state.headerRules" must be an array.' };
  }
  if (st.customRules !== undefined && !Array.isArray(st.customRules)) {
    return { ok: false, error: '"state.customRules" must be an array.' };
  }
  if (st.presets !== undefined && !Array.isArray(st.presets)) {
    return { ok: false, error: '"state.presets" must be an array.' };
  }

  const mergedModules = { ...DEFAULT_HUB_STATE.modules };
  if (st.modules && typeof st.modules === 'object') {
    const rawModules = st.modules as Record<string, unknown>;
    for (const key of Object.keys(mergedModules) as Array<keyof typeof mergedModules>) {
      const candidate = rawModules[key];
      if (candidate && typeof candidate === 'object') {
        const c = candidate as Record<string, unknown>;
        mergedModules[key] = {
          enabled: typeof c.enabled === 'boolean' ? c.enabled : mergedModules[key].enabled,
          scope: c.scope === 'domain' ? 'domain' : 'global',
          allowedDomains: Array.isArray(c.allowedDomains)
            ? c.allowedDomains.filter((d): d is string => typeof d === 'string')
            : []
        };
      }
    }
  }

  // An unusable attribute name is dropped (the current setting stays) rather than failing the import.
  const importedTestIdAttribute = parseTestIdAttribute(st.testIdAttribute);

  const cleanBundle: ConfigExportBundle = {
    schemaVersion: 1,
    app: 'sqa-hub',
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    state: {
      modules: mergedModules,
      presets: Array.isArray(st.presets) ? (st.presets as HubState['presets']) : DEFAULT_HUB_STATE.presets,
      apiMocks: Array.isArray(st.apiMocks) ? (st.apiMocks as HubState['apiMocks']) : [],
      headerRules: Array.isArray(st.headerRules) ? (st.headerRules as HubState['headerRules']) : [],
      customRules: Array.isArray(st.customRules) ? (st.customRules as HubState['customRules']) : [],
      slowThresholdMs:
        typeof st.slowThresholdMs === 'number' && st.slowThresholdMs > 0
          ? st.slowThresholdMs
          : DEFAULT_HUB_STATE.slowThresholdMs,
      ...(importedTestIdAttribute ? { testIdAttribute: importedTestIdAttribute } : {}),
      ...(Array.isArray(st.envGroups) ? { envGroups: st.envGroups as HubState['envGroups'] } : {}),
      ...(st.qaNotesByDomain && typeof st.qaNotesByDomain === 'object'
        ? { qaNotesByDomain: st.qaNotesByDomain as HubState['qaNotesByDomain'] }
        : {})
    }
  };

  return { ok: true, bundle: cleanBundle };
}
