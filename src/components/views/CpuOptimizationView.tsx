import React from 'react';
import { Cpu, RotateCcw, ShieldCheck, Thermometer } from 'lucide-react';
import { MODULE_TWEAKS, type ModuleTweakDef } from '../../data/tweakModules';
import { ModuleTweakList } from '../ModuleTweakList';

interface CpuOptimizationViewProps {
  appliedTweakIds: string[];
  onToggleTweak: (tweak: ModuleTweakDef, nextState: boolean) => void;
  onRestoreTweak: (tweak: ModuleTweakDef) => void;
  onRestoreModule: (tweakIds: string[]) => void;
  dryRunMode?: boolean;
}

export const CpuOptimizationView: React.FC<CpuOptimizationViewProps> = ({
  appliedTweakIds,
  onToggleTweak,
  onRestoreTweak,
  onRestoreModule,
  dryRunMode = false,
}) => {
  const cpuTweaks = MODULE_TWEAKS.filter((t) => t.moduleId === 'cpu');

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#e5e5e5] mb-1">
            Modulo 4 · CPU Optimization (CPU)
          </p>
          <h1 className="text-2xl md:text-[30px] font-bold tracking-tight text-white">
            Piano &quot;Zeus v1 Ultimate&quot;, P-Core vs E-Core &amp; Scheduler
          </h1>
          <p className="text-sm text-[#a3a3a3] mt-1 max-w-2xl">
            Ottimizzazione specifica per architettura ibrida Raptor/Alder Lake (6 Performance Core / 12 Thread + 4 Efficiency Core) con isolazione sicura dei processi in background.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onRestoreModule(cpuTweaks.map((t) => t.id))}
          className="btn-ghost px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer self-start"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#e5e5e5]" />
          Ripristina Modulo CPU
        </button>
      </div>

      {/* CPU Topology Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="cockpit-card-violet rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-white flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#e5e5e5]" />
              6 P-Core (12 Thread · CPU 0–11) — Dedicati a Fortnite
            </span>
            <span className="text-[11px] font-mono text-emerald-300">Max Boost 4.6 GHz</span>
          </div>
          <div className="grid grid-cols-6 gap-2">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <div
                key={idx}
                className="rounded-lg bg-[#1f1f1f]/85 border border-[#ffffff]/45 p-2 text-center"
              >
                <p className="text-[11px] font-mono font-bold text-white">P{idx}</p>
                <p className="text-[9px] text-[#e5e5e5]">T{idx * 2}–{idx * 2 + 1}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="cockpit-card rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-white">
              4 E-Core (CPU 12–15) — Offload Background (0xF000)
            </span>
            <span className="text-[11px] font-mono text-[#a3a3a3]">Maschera 0xF000</span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {[12, 13, 14, 15].map((cpuId, i) => (
              <div
                key={cpuId}
                className="rounded-lg bg-white/[0.04] border border-white/10 p-2 text-center"
              >
                <p className="text-[11px] font-mono font-bold text-white">E{i}</p>
                <p className="text-[9px] text-[#737373]">CPU {cpuId}</p>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-emerald-300 flex items-center gap-1.5 mt-3">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            Esclude rigorosamente FortniteClient-Win64-Shipping.exe e EasyAntiCheat.
          </p>
        </div>
      </div>

      {/* High Temperature Warning Guard */}
      <div className="p-3.5 rounded-xl bg-gradient-to-r from-[#211118] via-[#160d16] to-[#211118] border border-red-500/35 flex items-start gap-3">
        <Thermometer className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
        <div className="text-xs space-y-1">
          <p className="font-bold text-white flex items-center gap-2">
            Controllo Termico &amp; Soglia Throttling (CPU TJMax 100°C):
            <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-amber-500/20 text-amber-300">
              Soglia &lt; 82°C · Sensori Desktop WMI
            </span>
          </p>
          <p className="text-[#d4c6e6]">
            Se la CPU supera 82°C prolungati, l'algoritmo Intel Thermal Velocity Boost riduce il clock di tutti i P-core da 4.6 GHz a 4.1 GHz, generando frametime jitter. I tweak Zeus v1 mantengono i C-states C1E/C2 e disattivano solo i C-states profondi (C6/C7/C8) per mantenere reattività istantanea senza surriscaldare il socket LGA1700.
          </p>
        </div>
      </div>

      {/* Per-Tweak Cards with Filter & Search */}
      <ModuleTweakList
        tweaks={cpuTweaks}
        appliedTweakIds={appliedTweakIds}
        onToggleTweak={onToggleTweak}
        onRestoreTweak={onRestoreTweak}
        dryRunMode={dryRunMode}
      />
    </div>
  );
};
