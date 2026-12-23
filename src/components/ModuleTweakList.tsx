import React, { createContext, useContext, useMemo, useState } from 'react';
import { Eye, Search, Zap } from 'lucide-react';
import type { ModuleTweakDef, TweakModuleCategory } from '../data/tweakModules';
import type { LicensePlan } from '../lib/license';
import { TweakControlCard } from './TweakControlCard';

const MODULE_LABELS: Record<TweakModuleCategory, string> = {
  kbm: 'Zero Delay KBM',
  cpu: 'CPU Optimization',
  gpu: 'GPU Tuning',
  timer: 'Timer & Latenza',
  ping: 'Ping Reducer',
  process: 'Process Reducer',
  fps: 'FPS Boost & Fortnite',
  audio: 'Audio e Mic',
};

type OptimizeSectionHandler = (tweaks: ModuleTweakDef[], label: string) => void;

interface SectionContextValue {
  onOptimizeSection: OptimizeSectionHandler;
  userPlan: LicensePlan;
  onRequestUpgrade: (tweak: ModuleTweakDef) => void;
}

const OneClickSectionContext = createContext<SectionContextValue | null>(null);

export const OneClickSectionProvider: React.FC<{
  onOptimizeSection: OptimizeSectionHandler;
  userPlan?: LicensePlan;
  onRequestUpgrade?: (tweak: ModuleTweakDef) => void;
  children: React.ReactNode;
}> = ({
  onOptimizeSection,
  userPlan = 'admin',
  onRequestUpgrade = () => {},
  children,
}) => (
  <OneClickSectionContext.Provider
    value={{ onOptimizeSection, userPlan, onRequestUpgrade }}
  >
    {children}
  </OneClickSectionContext.Provider>
);

interface ModuleTweakListProps {
  tweaks: ModuleTweakDef[];
  appliedTweakIds: string[];
  onToggleTweak: (tweak: ModuleTweakDef, nextState: boolean) => void;
  onRestoreTweak: (tweak: ModuleTweakDef) => void;
  dryRunMode?: boolean;
  sectionLabel?: string;
  onOptimizeSection?: OptimizeSectionHandler;
}

type FilterMode = 'all' | 'low' | 'medium' | 'high' | 'active';

export const ModuleTweakList: React.FC<ModuleTweakListProps> = ({
  tweaks,
  appliedTweakIds,
  onToggleTweak,
  onRestoreTweak,
  dryRunMode = false,
  sectionLabel,
  onOptimizeSection,
}) => {
  const ctx = useContext(OneClickSectionContext);
  const optimizeHandler = onOptimizeSection ?? ctx?.onOptimizeSection;
  const userPlan: LicensePlan = ctx?.userPlan ?? 'admin';
  const onRequestUpgrade = ctx?.onRequestUpgrade;
  const resolvedLabel =
    sectionLabel ??
    (tweaks[0] ? MODULE_LABELS[tweaks[0].moduleId] : 'Questa sezione');

  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const lowCount = useMemo(
    () => tweaks.filter((t) => t.riskLevel === 'Basso').length,
    [tweaks]
  );
  const mediumCount = useMemo(
    () => tweaks.filter((t) => t.riskLevel === 'Medio').length,
    [tweaks]
  );
  const highCount = useMemo(
    () => tweaks.filter((t) => t.riskLevel === 'Alto').length,
    [tweaks]
  );
  const activeCount = useMemo(
    () => tweaks.filter((t) => appliedTweakIds.includes(t.id)).length,
    [tweaks, appliedTweakIds]
  );

  const visibleTweaks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tweaks.filter((t) => {
      if (filterMode === 'low' && t.riskLevel !== 'Basso') return false;
      if (filterMode === 'medium' && t.riskLevel !== 'Medio') return false;
      if (filterMode === 'high' && t.riskLevel !== 'Alto') return false;
      if (filterMode === 'active' && !appliedTweakIds.includes(t.id)) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.shortExplanation.toLowerCase().includes(q) ||
        t.registryOrCommand.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q)
      );
    });
  }, [tweaks, filterMode, searchQuery, appliedTweakIds]);

  return (
    <div className="flex flex-col gap-3">
      {dryRunMode && (
        <div className="rounded-xl border border-[#3a3a3a] bg-[#141414] px-3.5 py-2.5 flex items-center gap-2 text-xs text-neutral-200">
          <Eye className="w-4 h-4 text-white shrink-0" />
          <span>
            <strong>Dry Run attivo</strong> (impostato dalla Dashboard): i toggle mostrano le modifiche simulate senza alterare il registro o il sistema.
          </span>
        </div>
      )}

      {/* Compact Filter, Search & Section One-Click Strip */}
      <div className="flex flex-col gap-2.5 rounded-xl bg-[#111111]/92 border border-[#2a2a2a] p-2.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `Tutti (${tweaks.length})`, activeClass: 'bg-white text-black' },
                { id: 'low', label: `Sicuro (${lowCount})`, activeClass: 'bg-emerald-600 text-white' },
                { id: 'medium', label: `Competitivo (${mediumCount})`, activeClass: 'bg-[#2a2a2a] text-white border border-[#525252]' },
                { id: 'high', label: `Rischioso (${highCount})`, activeClass: 'bg-red-600 text-white' },
                { id: 'active', label: `Attivi (${activeCount})`, activeClass: 'bg-emerald-600 text-white' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  filterMode === tab.id
                    ? tab.activeClass
                    : 'bg-[#1a1a1a] text-neutral-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {optimizeHandler && tweaks.length > 0 && (
              <button
                type="button"
                onClick={() => optimizeHandler(tweaks, resolvedLabel)}
                data-testid={`optimize-section-${tweaks[0]?.moduleId ?? 'mod'}`}
                className="btn-violet px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Zap className="w-3.5 h-3.5" />
                Ottimizza questa sezione
              </button>
            )}

            <div className="flex items-center gap-2 flex-1 sm:flex-none sm:w-64">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cerca tweak o chiave..."
                  aria-label="Cerca tweak nel modulo"
                  className="w-full rounded-lg bg-black border border-[#2a2a2a] pl-8 pr-2.5 py-1.5 text-xs text-white placeholder-neutral-600 focus:outline-none focus:border-white"
                />
              </div>
              <span className="text-[11px] font-mono text-neutral-500 whitespace-nowrap shrink-0">
                {visibleTweaks.length}/{tweaks.length}
              </span>
            </div>
          </div>
        </div>
      </div>

      {visibleTweaks.length === 0 ? (
        <div className="cockpit-card rounded-xl p-6 text-center text-xs text-neutral-400">
          Nessun tweak corrisponde ai filtri selezionati ({searchQuery ? `"${searchQuery}"` : filterMode}).
        </div>
      ) : (
        visibleTweaks.map((tweak) => (
          <TweakControlCard
            key={tweak.id}
            tweak={tweak}
            applied={appliedTweakIds.includes(tweak.id)}
            onToggle={onToggleTweak}
            onRestore={onRestoreTweak}
            userPlan={userPlan}
            onRequestUpgrade={onRequestUpgrade}
          />
        ))
      )}
    </div>
  );
};
