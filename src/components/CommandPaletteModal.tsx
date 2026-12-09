import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Command, Search, X } from 'lucide-react';
import { BUILT_IN_MODULES } from '../shared/registry/builtInModules';
import type { BuiltInModuleId, HubState } from '../shared/types/module';
import { TID } from '../shared/testids';

export interface CommandPaletteQuickAction {
  id: string;
  label: string;
  hint: string;
  onRun: () => void;
}

interface CommandPaletteModalProps {
  open: boolean;
  state: HubState;
  onClose: () => void;
  onToggleModule: (id: BuiltInModuleId) => Promise<void> | void;
  quickActions?: CommandPaletteQuickAction[];
}

function fuzzyScore(query: string, target: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  const hay = target.toLowerCase();
  const idx = hay.indexOf(q);
  if (idx >= 0) return 100 - idx;

  // Ordered subsequence match
  let qi = 0;
  for (let i = 0; i < hay.length && qi < q.length; i++) {
    if (hay[i] === q[qi]) qi++;
  }
  return qi === q.length ? 10 : 0;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  open,
  state,
  onClose,
  onToggleModule,
  quickActions = []
}) => {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const items = useMemo(() => {
    const actionEntries = quickActions
      .map((a) => ({
        kind: 'action' as const,
        key: `action:${a.id}`,
        title: a.label,
        subtitle: a.hint,
        score: fuzzyScore(query, `${a.label} ${a.hint}`),
        action: a
      }))
      .filter((x) => x.score > 0);

    const moduleEntries = BUILT_IN_MODULES.map((m) => ({
      kind: 'module' as const,
      key: `module:${m.id}`,
      title: m.name,
      subtitle: `${m.category} • ${m.description}`,
      score: fuzzyScore(query, `${m.name} ${m.id} ${m.category} ${m.description}`),
      module: m
    })).filter((x) => x.score > 0);

    return [...actionEntries, ...moduleEntries].sort((a, b) => b.score - a.score);
  }, [query, quickActions]);

  useEffect(() => {
    if (activeIdx >= items.length) {
      setActiveIdx(Math.max(0, items.length - 1));
    }
  }, [items.length, activeIdx]);

  if (!open) return null;

  const triggerItem = (item: (typeof items)[number] | undefined) => {
    if (!item) return;
    if (item.kind === 'module') {
      void onToggleModule(item.module.id);
    } else {
      item.action.onRun();
      onClose();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((prev) => (items.length ? (prev + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      triggerItem(items[activeIdx]);
    }
  };

  return (
    <div
      role="dialog"
      aria-label="SQA Hub Command Palette"
      data-testid={TID.commandPalette.modal}
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-start justify-center pt-10 px-3"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={handleKeyDown}
    >
      <div className="w-full max-w-lg rounded-xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden text-xs">
        <div className="px-3 py-2.5 border-b border-slate-800 flex items-center gap-2">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            data-testid={TID.commandPalette.input}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            placeholder="Search SQA modules, actions, tools... (Ctrl+Shift+K)"
            className="flex-1 bg-transparent text-slate-100 placeholder:text-slate-500 outline-none text-xs"
          />
          <button
            type="button"
            data-testid={TID.commandPalette.closeBtn}
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="max-h-72 overflow-y-auto divide-y divide-slate-800/70">
          {items.length === 0 ? (
            <div className="p-6 text-center text-slate-500">
              No matching SQA module or action.
            </div>
          ) : (
            items.map((item, idx) => {
              const isSelected = idx === activeIdx;
              const isEnabled =
                item.kind === 'module' ? Boolean(state.modules[item.module.id]?.enabled) : false;

              return (
                <button
                  key={item.key}
                  type="button"
                  data-testid={
                    item.kind === 'module'
                      ? TID.commandPalette.item(item.module.id)
                      : `cmd-action-${item.action.id}`
                  }
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => triggerItem(item)}
                  className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    isSelected ? 'bg-blue-600/20' : 'hover:bg-slate-800/60'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-100 truncate flex items-center gap-1.5">
                      <Command className="w-3 h-3 text-blue-400 shrink-0" />
                      <span>{item.title}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">{item.subtitle}</div>
                  </div>
                  {item.kind === 'module' ? (
                    <span
                      className={`px-2 py-0.5 rounded font-mono shrink-0 text-[10px] font-semibold ${
                        isEnabled
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-800 text-slate-400 border border-slate-700'
                      }`}
                    >
                      {isEnabled ? 'ON' : 'OFF'}
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 shrink-0 text-[10px]">
                      Action
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>

        <div className="px-3 py-1.5 bg-slate-950/70 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-500">
          <span>↑↓ Navigate • Enter Toggle/Run</span>
          <span>Ctrl+Shift+K • Esc Close</span>
        </div>
      </div>
    </div>
  );
};
