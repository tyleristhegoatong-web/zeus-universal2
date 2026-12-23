import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Monitor, RotateCcw, Sparkles } from 'lucide-react';
import { MODULE_TWEAKS, type ModuleTweakDef } from '../../data/tweakModules';
import { detectGpuVendorFromRenderer, type GpuVendor } from '../../lib/optimizerCore';
import { ModuleTweakList } from '../ModuleTweakList';

interface GpuTuningViewProps {
  appliedTweakIds: string[];
  onToggleTweak: (tweak: ModuleTweakDef, nextState: boolean) => void;
  onRestoreTweak: (tweak: ModuleTweakDef) => void;
  onRestoreModule: (tweakIds: string[]) => void;
  dryRunMode?: boolean;
}

function readWebGlRenderer(): string {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return 'Rilevamento browser non disponibile (usa App Desktop)';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const str = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return str || 'Rilevamento browser non disponibile (usa App Desktop)';
  } catch {
    return 'Rilevamento browser non disponibile (usa App Desktop)';
  }
}

export const GpuTuningView: React.FC<GpuTuningViewProps> = ({
  appliedTweakIds,
  onToggleTweak,
  onRestoreTweak,
  onRestoreModule,
  dryRunMode = false,
}) => {
  const detectedRenderer = useMemo(() => readWebGlRenderer(), []);
  const detectedVendor = useMemo(
    () => detectGpuVendorFromRenderer(detectedRenderer),
    [detectedRenderer]
  );

  const [vendorOverride, setVendorOverride] = useState<'NVIDIA' | 'AMD'>(
    detectedVendor === 'AMD' ? 'AMD' : 'NVIDIA'
  );

  const activeVendor: GpuVendor = vendorOverride;

  const gpuTweaks = MODULE_TWEAKS.filter((t) => {
    if (t.moduleId !== 'gpu') return false;
    if (!t.vendorFilter || t.vendorFilter === 'ALL') return true;
    return t.vendorFilter === activeVendor;
  });

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#e5e5e5] mb-1">
            Modulo 5 · GPU Tuning
          </p>
          <h1 className="text-2xl md:text-[30px] font-bold tracking-tight text-white">
            HAGS, MPO OFF, Driver Tuning ({activeVendor}) &amp; Reflex
          </h1>
          <p className="text-sm text-[#a3a3a3] mt-1 max-w-2xl">
            Rilevamento GPU automatico con tweak mirati per NVIDIA GeForce (Low Latency Ultra, Prefer Maximum Performance, Shader Cache Illimitata) o AMD Radeon (Anti-Lag &amp; ULPS OFF).
          </p>
        </div>

        <button
          type="button"
          onClick={() => onRestoreModule(gpuTweaks.map((t) => t.id))}
          className="btn-ghost px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer self-start"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#e5e5e5]" />
          Ripristina Modulo GPU
        </button>
      </div>

      {/* Auto-Detected GPU + Reflex On + Boost Guide */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 cockpit-card-violet rounded-xl p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white flex items-center gap-2">
              <Monitor className="w-4 h-4 text-[#e5e5e5]" />
              GPU Rilevata: {detectedVendor === 'Unknown' ? 'Driver Browser / Virtuale' : detectedVendor}
            </span>
            <div className="flex gap-1.5">
              {(['NVIDIA', 'AMD'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVendorOverride(v)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold border cursor-pointer ${
                    vendorOverride === v
                      ? 'bg-white border-[#e5e5e5] text-black'
                      : 'bg-white/[0.04] border-white/10 text-[#a3a3a3] hover:text-white'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
          <p className="text-xs font-mono text-[#f5f5f5] truncate" title={detectedRenderer}>
            {detectedRenderer}
          </p>
          <p className="text-[11px] text-[#a3a3a3]">
            In ambiente desktop Windows 11, <span className="font-mono text-white">cmd_detect_gpu_vendor()</span> interroga <span className="font-mono">Win32_VideoController</span> e filtra automaticamente i profili NVIDIA / AMD.
          </p>
        </div>

        <div className="lg:col-span-6 cockpit-card rounded-xl p-4 flex flex-col justify-between gap-2">
          <span className="text-xs font-bold text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            Consiglio Fortnite In-Game: NVIDIA Reflex Low Latency
          </span>
          <p className="text-xs text-[#a3a3a3] leading-relaxed">
            Imposta <span className="font-bold text-white">NVIDIA Reflex = On + Boost</span> nelle impostazioni video di Fortnite. Quando Reflex è attivo in partita, ha priorità automatica sul limite Low Latency del driver e mantiene i clock della GPU reattivi anche a basso carico.
          </p>
          <p className="text-[11px] font-mono text-[#e5e5e5]">
            DirectX 12 / Performance Mode + HAGS ON + MPO OFF = Render Queue Minima
          </p>
        </div>
      </div>

      {/* Driver Version Check & DDU Safe Mode Guide */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl bg-gradient-to-r bg-[#121212] border border-white/[0.08] flex items-start gap-3">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <p className="font-bold text-white flex items-center justify-between gap-2">
              <span>Stato Driver Grafico (WHQL Consigliato)</span>
              <span className="text-[10px] font-mono text-amber-300 shrink-0">Verifica su Desktop</span>
            </p>
            <p className="text-[#a3a3a3]">
              Controlla la versione driver installata su App Desktop (NVML / Win32_VideoController). Se riscontri crash casuali dopo update di Fortnite UE5, una reinstallazione pulita tramite DDU risolve conflitti di shader cache corrotte.
            </p>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-gradient-to-r from-[#1b1222] via-[#120a17] to-[#1b1222] border border-[#2a2a2a] flex items-start gap-3">
          <AlertCircle className="w-4 h-4 text-[#e5e5e5] shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <p className="font-bold text-white">Guida Reinstallazione Pulita DDU (Safe Mode):</p>
            <p className="text-[#a3a3a3]">
              1) Scarica DDU e l'installer NVIDIA ufficiale. 2) Stacca il cavo LAN Ethernet. 3) Riavvia in Modalità Provvisoria Windows (Shift + Riavvia). 4) Esegui DDU con opzione "Pulisci e riavvia". 5) Installa solo il driver grafico senza GeForce Experience.
            </p>
          </div>
        </div>
      </div>

      <ModuleTweakList
        tweaks={gpuTweaks}
        appliedTweakIds={appliedTweakIds}
        onToggleTweak={onToggleTweak}
        onRestoreTweak={onRestoreTweak}
        dryRunMode={dryRunMode}
      />
    </div>
  );
};
