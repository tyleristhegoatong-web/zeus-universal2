import React, { useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Lock,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import type { ModuleTweakDef } from '../data/tweakModules';
import {
  canAccessTweak,
  getTweakAccessMeta,
  type LicensePlan,
} from '../lib/license';

interface TweakControlCardProps {
  tweak: ModuleTweakDef;
  applied: boolean;
  onToggle: (tweak: ModuleTweakDef, nextState: boolean) => void;
  onRestore: (tweak: ModuleTweakDef) => void;
  busy?: boolean;
  userPlan?: LicensePlan;
  onRequestUpgrade?: (tweak: ModuleTweakDef) => void;
}

const LEVEL_STYLES: Record<'Sicuro' | 'Competitivo' | 'Estremo', string> = {
  Sicuro: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35',
  Competitivo: 'bg-[#1f1f1f] text-neutral-200 border-[#3a3a3a]',
  Estremo: 'bg-red-500/15 text-red-400 border-red-500/45',
};

const TIER_STYLES: Record<'free' | 'pro' | 'admin', string> = {
  free: 'bg-[#1a1a1a] text-neutral-300 border-[#2a2a2a]',
  pro: 'bg-[#1f1f1f] text-white border-[#404040]',
  admin: 'bg-white text-black border-white',
};

export const TweakControlCard: React.FC<TweakControlCardProps> = ({
  tweak,
  applied,
  onToggle,
  onRestore,
  busy = false,
  userPlan = 'admin',
  onRequestUpgrade,
}) => {
  const [showTech, setShowTech] = useState(false);
  const access = getTweakAccessMeta(tweak);
  const unlocked = canAccessTweak(userPlan, access.tier);

  const handleToggleClick = () => {
    if (!unlocked) {
      onRequestUpgrade?.(tweak);
      return;
    }
    onToggle(tweak, !applied);
  };

  return (
    <div
      data-testid={`tweak-card-${tweak.id}`}
      onClick={!unlocked ? () => onRequestUpgrade?.(tweak) : undefined}
      className={`rounded-xl p-4 border transition-colors ${
        !unlocked
          ? 'bg-[#0e0e0e]/90 border-[#222222] opacity-85 cursor-pointer hover:border-[#404040]'
          : applied
            ? 'bg-[#141414]/95 border-emerald-500/45'
            : 'cockpit-card'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {!unlocked && <Lock className="w-3.5 h-3.5 text-neutral-400 shrink-0" />}
            <h3 className="text-sm font-bold text-white leading-snug">{tweak.title}</h3>
            <span
              className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider border ${TIER_STYLES[access.tier]}`}
            >
              {access.tier}
            </span>
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border ${LEVEL_STYLES[access.level]}`}
            >
              {access.level === 'Estremo' ? 'RISCHIOSO' : access.level}
            </span>
            {access.strongConfirm && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono bg-red-500/10 text-red-300 border border-red-500/35">
                CONFERMA FORTE
              </span>
            )}
            {tweak.requiresReboot && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono bg-[#1a1a1a] text-neutral-300 border border-[#2a2a2a]">
                Riavvio
              </span>
            )}
            {applied && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-400">
                <ShieldCheck className="w-3 h-3" />
                Applicato
              </span>
            )}
            {!applied && (
              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-500">
                <ShieldCheck className="w-3 h-3" />
                EAC Safe
              </span>
            )}
          </div>

          <p className="text-xs text-neutral-400 mt-1.5 leading-relaxed">
            {tweak.shortExplanation}
          </p>

          {tweak.warningNote && (
            <div
              className={`mt-2.5 flex items-start gap-2 rounded-lg px-2.5 py-1.5 text-[11px] border ${
                access.level === 'Estremo'
                  ? 'bg-red-500/10 border-red-500/40 text-red-300'
                  : 'bg-[#1a1a1a] border-[#333333] text-neutral-300'
              }`}
            >
              <AlertTriangle
                className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                  access.level === 'Estremo' ? 'text-red-400' : 'text-neutral-400'
                }`}
              />
              <span>{tweak.warningNote}</span>
            </div>
          )}
        </div>

        {/* Toggle ON/OFF & Individual Ripristina */}
        <div
          className="flex items-center gap-2 shrink-0 self-start"
          onClick={(e) => e.stopPropagation()}
        >
          {unlocked ? (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => onRestore(tweak)}
                aria-label={`Ripristina ${tweak.title}`}
                className="btn-ghost px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3 text-neutral-300" />
                Ripristina
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={applied}
                aria-label={`Attiva o disattiva ${tweak.title}`}
                disabled={busy}
                onClick={handleToggleClick}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap border ${
                  applied
                    ? 'bg-white border-white text-black hover:bg-neutral-200'
                    : 'bg-[#141414] border-[#2a2a2a] text-neutral-300 hover:bg-[#242424] hover:text-white'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    applied ? 'bg-emerald-500' : 'bg-neutral-600'
                  }`}
                />
                {applied ? 'ON' : 'OFF'}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onRequestUpgrade?.(tweak)}
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#1a1a1a] border border-[#3a3a3a] text-white hover:bg-white hover:text-black transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Lock className="w-3 h-3" />
              Sblocca ({access.tier.toUpperCase()})
            </button>
          )}
        </div>
      </div>

      {/* Expandable Registry Diff & Tauri Command */}
      <div
        className="mt-3 pt-2.5 border-t border-[#222222] flex flex-wrap items-center justify-between gap-2 text-[11px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center gap-2 font-mono">
          <span className="text-neutral-500">Default:</span>
          <span className="text-neutral-300">{tweak.defaultValue}</span>
          <span className="text-neutral-500">→</span>
          <span className="text-emerald-400">{tweak.targetValue}</span>
        </div>

        <button
          type="button"
          onClick={() => setShowTech((v) => !v)}
          className="text-[11px] font-mono text-neutral-400 hover:text-white flex items-center gap-1 cursor-pointer"
        >
          <span>{tweak.tauriCommand}()</span>
          {showTech ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>
      </div>

      {showTech && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="mt-2 rounded-lg bg-black border border-[#222222] p-2.5 font-mono text-[10.5px] text-neutral-300 space-y-1 overflow-x-auto"
        >
          <div>
            <span className="text-white font-semibold">Apply:</span> {tweak.registryOrCommand}
          </div>
          <div>
            <span className="text-emerald-400 font-semibold">Restore:</span> {tweak.restoreCommand}
          </div>
        </div>
      )}
    </div>
  );
};
