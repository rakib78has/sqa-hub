import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { BUILT_IN_MODULES } from '../shared/registry/builtInModules';
import type { BuiltInModuleId, HubState, ModuleCategory } from '../shared/types/module';
import { ToggleSwitch } from './ToggleSwitch';
import { TID } from '../shared/testids';

interface ModuleListProps {
  state: HubState;
  currentHostname: string;
  onToggleModule: (id: BuiltInModuleId) => void;
  onToggleScope?: (id: BuiltInModuleId, hostname: string) => void;
  onApplyPreset: (presetId: string | null) => void;
  compact?: boolean;
}

const CATEGORIES: Array<'All' | ModuleCategory> = [
  'All',
  'Automation',
  'Test Data',
  'UI & a11y',
  'Network & Mock',
  'Security & Perf',
  'Environment',
  'Integrations & AI',
  'Bug Capture',
  'Hub'
];

export const ModuleList: React.FC<ModuleListProps> = ({
  state,
  currentHostname,
  onToggleModule,
  onToggleScope,
  onApplyPreset,
  compact = false
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All' | ModuleCategory>('All');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return BUILT_IN_MODULES.filter((mod) => {
      const catMatch = category === 'All' || mod.category === category;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        mod.name.toLowerCase().includes(q) ||
        mod.description.toLowerCase().includes(q) ||
        mod.category.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  return (
    <div className="space-y-2.5">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          data-testid={TID.modules.searchInput}
          placeholder="Search QA modules..."
          className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-slate-900 border border-slate-700 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
        />
      </div>

      {/* Preset Profiles */}
      <div className="flex flex-wrap gap-1.5" data-testid="presets-bar">
        {state.presets.map((preset) => {
          const active = state.activePresetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              data-testid={TID.modules.preset(preset.id)}
              onClick={() => onApplyPreset(preset.id)}
              className={`px-2 py-1 text-xs rounded-md border transition-colors cursor-pointer ${
                active
                  ? 'bg-blue-600/20 border-blue-500 text-blue-300 font-medium'
                  : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:border-slate-500'
              }`}
            >
              {preset.name}
            </button>
          );
        })}
        <button
          type="button"
          data-testid="preset-btn-off"
          onClick={() => onApplyPreset(null)}
          className="px-2 py-1 text-xs rounded-md border border-slate-700 bg-slate-900 text-slate-400 hover:text-rose-400 hover:border-rose-500/50 cursor-pointer"
        >
          All Off
        </button>
      </div>

      {/* Category Filter */}
      {!compact && (
        <div className="flex flex-wrap gap-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-2 py-0.5 text-xs rounded-full cursor-pointer ${
                category === cat
                  ? 'bg-slate-200 text-slate-900 font-medium'
                  : 'bg-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {/* Module Rows */}
      <div className={`space-y-1.5 ${compact ? 'max-h-[255px] overflow-y-auto pr-1' : ''}`}>
        {filtered.length === 0 ? (
          <div className="text-xs text-slate-500 text-center py-6 border border-dashed border-slate-800 rounded-lg">
            No matching modules found.
          </div>
        ) : (
          filtered.map((mod) => {
            const cfg = state.modules[mod.id];
            const isDomain = cfg?.scope === 'domain';
            return (
              <div
                key={mod.id}
                data-testid={TID.modules.row(mod.id)}
                className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-800 flex items-start justify-between gap-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-semibold text-slate-100">{mod.name}</span>
                    <span className="text-xs px-1.5 py-0.2 rounded bg-slate-800 text-slate-400">
                      {mod.category}
                    </span>
                    {mod.phase >= 2 && (
                      <span className="text-xs px-1.5 py-0.2 rounded bg-indigo-500/20 text-indigo-300 font-mono">
                        P{mod.phase}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5 leading-snug">{mod.description}</p>
                  {onToggleScope && currentHostname && (
                    <button
                      type="button"
                      data-testid={TID.modules.scope(mod.id)}
                      onClick={() => onToggleScope(mod.id, currentHostname)}
                      className="mt-1 text-xs font-mono text-blue-400 hover:underline cursor-pointer"
                    >
                      Scope: {isDomain ? `Domain (${cfg.allowedDomains[0] || currentHostname})` : 'Global'}
                    </button>
                  )}
                </div>
                <ToggleSwitch
                  checked={Boolean(cfg?.enabled)}
                  onChange={() => onToggleModule(mod.id)}
                  label={`Toggle ${mod.name}`}
                  testId={TID.modules.toggle(mod.id)}
                />
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
