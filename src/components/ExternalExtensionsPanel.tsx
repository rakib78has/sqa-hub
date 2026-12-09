import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import type { ExternalExtensionInfo } from '../shared/types/module';
import { sendBgMessage, type ExternalExtensionsResponse } from '../shared/messaging/bridge';
import { ToggleSwitch } from './ToggleSwitch';
import { TID } from '../shared/testids';

interface ExternalExtensionsPanelProps {
  onStatusToast?: (msg: string) => void;
}

export const ExternalExtensionsPanel: React.FC<ExternalExtensionsPanelProps> = ({
  onStatusToast
}) => {
  const [extensions, setExtensions] = useState<ExternalExtensionInfo[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadExtensions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await sendBgMessage<ExternalExtensionsResponse>({
        type: 'GET_EXTERNAL_EXTENSIONS'
      });
      setExtensions(resp?.extensions ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read extensions list.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadExtensions();
  }, [loadExtensions]);

  const handleToggle = async (ext: ExternalExtensionInfo) => {
    const next = !ext.enabled;
    try {
      await sendBgMessage({
        type: 'SET_EXTERNAL_EXTENSION_ENABLED',
        extensionId: ext.id,
        enabled: next
      });
      setExtensions((prev) =>
        prev.map((item) => (item.id === ext.id ? { ...item, enabled: next } : item))
      );
      onStatusToast?.(`${ext.name} ${next ? 'enabled' : 'disabled'}`);
    } catch (err) {
      onStatusToast?.(
        `Failed to toggle ${ext.name}: ${err instanceof Error ? err.message : 'error'}`
      );
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return extensions;
    return extensions.filter(
      (e) => e.name.toLowerCase().includes(q) || e.description.toLowerCase().includes(q)
    );
  }, [extensions, query]);

  return (
    <div className="space-y-2.5" data-testid="external-extensions-panel">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            data-testid="ext-search-input"
            placeholder="Filter installed extensions..."
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-slate-900 border border-slate-700 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>
        <button
          type="button"
          onClick={() => void loadExtensions()}
          data-testid="ext-refresh-btn"
          title="Refresh extensions"
          className="p-1.5 rounded-lg border border-slate-700 bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>

      {loading ? (
        <div className="text-xs text-slate-400 py-4 text-center">Loading installed extensions...</div>
      ) : error ? (
        <div className="text-xs text-rose-400 p-2.5 rounded-lg border border-rose-500/40 bg-rose-950/30">
          {error}
        </div>
      ) : filtered.length === 0 ? (
        <div
          data-testid="ext-empty-state"
          className="text-xs text-slate-400 p-4 text-center border border-dashed border-slate-800 rounded-lg"
        >
          No other browser extensions found.
        </div>
      ) : (
        <div className="space-y-1.5 max-h-[290px] overflow-y-auto pr-1">
          {filtered.map((ext) => (
            <div
              key={ext.id}
              data-testid={TID.extensions.row(ext.id)}
              data-ext-name={ext.name}
              className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-2"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-slate-100 truncate">{ext.name}</span>
                  <span className="text-xs font-mono text-slate-500">v{ext.version}</span>
                </div>
                {ext.description && (
                  <p className="text-xs text-slate-400 truncate mt-0.5">{ext.description}</p>
                )}
              </div>
              <ToggleSwitch
                checked={ext.enabled}
                disabled={!ext.mayDisable}
                onChange={() => void handleToggle(ext)}
                label={`Toggle ${ext.name}`}
                testId={TID.extensions.toggle(ext.name)}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
