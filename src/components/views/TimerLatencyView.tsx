import React, { useEffect, useState } from 'react';
import { Activity, AlertTriangle, Clock, RotateCcw } from 'lucide-react';
import { MODULE_TWEAKS, type ModuleTweakDef } from '../../data/tweakModules';
import { ModuleTweakList } from '../ModuleTweakList';

interface TimerLatencyViewProps {
  appliedTweakIds: string[];
  onToggleTweak: (tweak: ModuleTweakDef, nextState: boolean) => void;
  onRestoreTweak: (tweak: ModuleTweakDef) => void;
  onRestoreModule: (tweakIds: string[]) => void;
  dryRunMode?: boolean;
}

export const TimerLatencyView: React.FC<TimerLatencyViewProps> = ({
  appliedTweakIds,
  onToggleTweak,
  onRestoreTweak,
  onRestoreModule,
  dryRunMode = false,
}) => {
  const [timerJitterMs, setTimerJitterMs] = useState<number | null>(null);
  const timerTweaks = MODULE_TWEAKS.filter((t) => t.moduleId === 'timer');
  const service05Active = appliedTweakIds.includes('timer_res_05ms_service');

  useEffect(() => {
    let mounted = true;
    let innerTimeout: number | null = null;
    const samples: number[] = [];
    const timer = window.setInterval(() => {
      const start = performance.now();
      if (innerTimeout !== null) window.clearTimeout(innerTimeout);
      innerTimeout = window.setTimeout(() => {
        if (!mounted) return;
        const delta = performance.now() - start;
        samples.push(delta);
        if (samples.length > 20) samples.shift();
        const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
        setTimerJitterMs(Math.round(avg * 100) / 100);
      }, 4);
    }, 650);

    return () => {
      mounted = false;
      window.clearInterval(timer);
      if (innerTimeout !== null) window.clearTimeout(innerTimeout);
    };
  }, []);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#e5e5e5] mb-1">
            Modulo 6 · Timer e Latenza di Sistema
          </p>
          <h1 className="text-2xl md:text-[30px] font-bold tracking-tight text-white">
            Timer Resolution 0.5 ms, Dynamic Tick, HPET &amp; DPC Latency
          </h1>
          <p className="text-sm text-[#a3a3a3] mt-1 max-w-2xl">
            Servizio leggero NtSetTimerResolution a 0.500 ms con GlobalTimerResolutionRequests=1 per Windows 11 più comandi bcdedit reversibili con avvisi di sicurezza.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onRestoreModule(timerTweaks.map((t) => t.id))}
          className="btn-ghost px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer self-start"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#e5e5e5]" />
          Ripristina Modulo Timer
        </button>
      </div>

      {/* Live Timer + DPC Status */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="cockpit-card-violet rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-[#a3a3a3]">
            <span>Risoluzione Timer Target</span>
            <Clock className="w-4 h-4 text-[#e5e5e5]" />
          </div>
          <p className="text-2xl font-extrabold font-mono text-white mt-2">
            {service05Active ? '0.500 ms' : '15.625 ms (Stock)'}
          </p>
          <p className="text-[11px] text-[#a3a3a3] mt-1 font-mono">
            {service05Active
              ? 'NtSetTimerResolution(5000, TRUE) Attivo'
              : 'Default kernel Windows'}
          </p>
        </div>

        <div className="cockpit-card rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-[#a3a3a3]">
            <span>Event-Loop Timer Callback (Live)</span>
            <Activity className="w-4 h-4 text-[#e5e5e5]" />
          </div>
          <p className="text-2xl font-extrabold font-mono text-white mt-2">
            {timerJitterMs !== null ? `${timerJitterMs} ms` : 'Calibrazione...'}
          </p>
          <p className="text-[11px] text-[#737373] mt-1">
            Misura reale setTimeout(4ms) nel browser
          </p>
        </div>

        <div className="cockpit-card rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-[#a3a3a3]">
            <span>Latenza DPC / ISR Kernel</span>
            <AlertTriangle className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-sm font-bold font-mono text-white mt-2">
            Richiede App Desktop Windows 11
          </p>
          <p className="text-[11px] text-[#737373] mt-1">
            Su desktop usa ETW / LatencyMon per verificare dxgkrnl.sys &lt; 100 µs dopo il riavvio.
          </p>
        </div>
      </div>

      <ModuleTweakList
        tweaks={timerTweaks}
        appliedTweakIds={appliedTweakIds}
        onToggleTweak={onToggleTweak}
        onRestoreTweak={onRestoreTweak}
        dryRunMode={dryRunMode}
      />
    </div>
  );
};
