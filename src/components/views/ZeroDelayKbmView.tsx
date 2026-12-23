import React from 'react';
import { Keyboard, Mouse, RotateCcw } from 'lucide-react';
import { MODULE_TWEAKS, type ModuleTweakDef } from '../../data/tweakModules';
import type { CustomKbmDelaySettings } from '../../lib/kbmDelayConfig';
import { ModuleTweakList } from '../ModuleTweakList';

interface ZeroDelayKbmViewProps {
  appliedTweakIds: string[];
  onToggleTweak: (tweak: ModuleTweakDef, nextState: boolean) => void;
  onRestoreTweak: (tweak: ModuleTweakDef) => void;
  onRestoreModule: (tweakIds: string[]) => void;
  onOpenDelayStudio?: () => void;
  livePollingHz: number;
  rolloverPeak: number;
  kps: number;
  dryRunMode?: boolean;
  kbmDelayConfig: CustomKbmDelaySettings;
  onChangeKbmDelayConfig: (cfg: CustomKbmDelaySettings) => void;
}

export const ZeroDelayKbmView: React.FC<ZeroDelayKbmViewProps> = ({
  appliedTweakIds,
  onToggleTweak,
  onRestoreTweak,
  onRestoreModule,
  onOpenDelayStudio,
  livePollingHz,
  rolloverPeak,
  kps,
  dryRunMode = false,
  kbmDelayConfig,
  onChangeKbmDelayConfig,
}) => {
  const targetPollingHz = kbmDelayConfig.targetPollingHz;
  const dpiScalePct = kbmDelayConfig.markcScalePct;
  const setTargetPollingHz = (hz: number) =>
    onChangeKbmDelayConfig({ ...kbmDelayConfig, targetPollingHz: hz as CustomKbmDelaySettings['targetPollingHz'] });
  const setDpiScalePct = (pct: 100 | 125 | 150) =>
    onChangeKbmDelayConfig({ ...kbmDelayConfig, markcScalePct: pct });

  const kbmTweaks = MODULE_TWEAKS.filter((t) => t.moduleId === 'kbm');

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#e5e5e5] mb-1">
            Modulo 2 · Zero Delay KBM ({kbmTweaks.length} Tweaks)
          </p>
          <h1 className="text-2xl md:text-[30px] font-bold tracking-tight text-white">
            Mouse Polling, MarkC Fix &amp; Tastiera 1:1
          </h1>
          <p className="text-sm text-[#a3a3a3] mt-1 max-w-2xl">
            Elimina l’accelerazione Windows, applica la curva lineare MarkC e riduci code HID e ritardi tastiera per Tastiera e Mouse.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start shrink-0">
          {onOpenDelayStudio && (
            <button
              type="button"
              onClick={onOpenDelayStudio}
              className="btn-violet px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Keyboard className="w-3.5 h-3.5" />
              Imposta Delay Mouse &amp; Tastiera
            </button>
          )}
          <button
            type="button"
            onClick={() => onRestoreModule(kbmTweaks.map((t) => t.id))}
            className="btn-ghost px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#e5e5e5]" />
            Ripristina Modulo KBM
          </button>
        </div>
      </div>

      {/* Live Polling + Target Hz & MarkC Scale Configurator */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="cockpit-card-violet rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white flex items-center gap-1.5">
              <Mouse className="w-4 h-4 text-[#e5e5e5]" />
              Polling Mouse Attuale (Live)
            </span>
            <span className="text-[10px] font-mono text-emerald-300">HID PointerStream</span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold font-mono text-white">
              {livePollingHz > 0 ? `${livePollingHz} Hz` : 'Muovi il mouse'}
            </span>
            {livePollingHz > 0 && (
              <span className="text-xs font-mono text-[#e5e5e5]">
                ({Math.round((1000 / Math.max(1, livePollingHz)) * 100) / 100} ms)
              </span>
            )}
          </div>
          <p className="text-[11px] text-[#a3a3a3] mt-2">
            Target Dongle Mouse:
          </p>
          <div className="flex flex-wrap gap-1.5 mt-1.5">
            {[1000, 2000, 4000, 8000].map((hz) => (
              <button
                key={hz}
                type="button"
                onClick={() => setTargetPollingHz(hz)}
                className={`px-2.5 py-1 rounded-md text-xs font-mono font-bold border cursor-pointer ${
                  targetPollingHz === hz
                    ? 'bg-white border-[#e5e5e5] text-black'
                    : 'bg-white/[0.04] border-white/10 text-[#a3a3a3] hover:text-white'
                }`}
              >
                {hz >= 1000 ? `${hz / 1000}K Hz` : `${hz} Hz`}
              </button>
            ))}
          </div>
          <p className="text-[10px] text-[#737373] mt-2">
            {targetPollingHz >= 4000
              ? 'Su CPU 4000 Hz offre il miglior bilanciamento tra frame pacing e latenza; imposta il valore hardware anche nel firmware Logitech/SteelSeries.'
              : '1000–2000 Hz garantisce compatibilità universale con minimo uso CPU su USB root hub.'}
          </p>
        </div>

        <div className="cockpit-card rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white flex items-center gap-1.5">
              <Keyboard className="w-4 h-4 text-[#e5e5e5]" />
              Scala DPI Windows (MarkC Curve)
            </span>
          </div>
          <p className="text-xs text-[#a3a3a3] mt-2">
            Scegli lo scaling del tuo monitor in Windows per scrivere i 40 byte esatti di{' '}
            <span className="font-mono text-white">SmoothMouseXCurve / SmoothMouseYCurve</span>.
          </p>
          <div className="flex gap-2 mt-3">
            {([100, 125, 150] as const).map((pct) => (
              <button
                key={pct}
                type="button"
                onClick={() => setDpiScalePct(pct)}
                className={`flex-1 py-2 rounded-lg text-xs font-mono font-bold border cursor-pointer ${
                  dpiScalePct === pct
                    ? 'bg-[#1f1f1f] border-[#ffffff] text-white'
                    : 'bg-white/[0.04] border-white/10 text-[#a3a3a3] hover:text-white'
                }`}
              >
                {pct}% Scaling
              </button>
            ))}
          </div>
          <p className="text-[10px] text-[#737373] mt-2 font-mono">
            Attivo: MarkC Win10/11 {dpiScalePct}% 1-to-1 Linear
          </p>
        </div>

        <div className="cockpit-card rounded-xl p-4 flex flex-col justify-between">
          <span className="text-xs font-bold text-white">Stato Live Tastiera (Apex Pro TKL)</span>
          <div className="grid grid-cols-2 gap-3 my-3">
            <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] p-2.5">
              <p className="text-[10px] text-[#737373]">Velocità Input</p>
              <p className="text-xl font-extrabold font-mono text-white">{kps} KPS</p>
            </div>
            <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] p-2.5">
              <p className="text-[10px] text-[#737373]">Picco NKRO</p>
              <p className="text-xl font-extrabold font-mono text-[#e5e5e5]">{rolloverPeak} tasti</p>
            </div>
          </div>
          <p className="text-[11px] text-[#a3a3a3]">
            Consiglio Fortnite: WASD 0.1 mm Rapid Trigger · KeyboardDelay=0 · KeyboardSpeed=31.
          </p>
        </div>
      </div>

      {/* Per-Tweak Cards with Filter & Search */}
      <ModuleTweakList
        tweaks={kbmTweaks}
        appliedTweakIds={appliedTweakIds}
        onToggleTweak={onToggleTweak}
        onRestoreTweak={onRestoreTweak}
        dryRunMode={dryRunMode}
      />
    </div>
  );
};
