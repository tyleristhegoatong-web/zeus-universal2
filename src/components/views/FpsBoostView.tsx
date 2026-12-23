import React, { useMemo, useState } from 'react';
import { Check, Copy, Cpu, Download, FileCode2, Flame, HardDrive, RotateCcw } from 'lucide-react';
import { MODULE_TWEAKS, type ModuleTweakDef } from '../../data/tweakModules';
import { FORTNITE_INI_PRESETS } from '../../lib/fortniteProfiles';
import { updateIniValues } from '../../lib/iniParser';
import { ModuleTweakList } from '../ModuleTweakList';

interface FpsBoostViewProps {
  appliedTweakIds: string[];
  onToggleTweak: (tweak: ModuleTweakDef, nextState: boolean) => void;
  onRestoreTweak: (tweak: ModuleTweakDef) => void;
  onRestoreModule: (tweakIds: string[]) => void;
  dryRunMode?: boolean;
}

const DEFAULT_BASE_INI = `[/Script/FortniteGame.FortGameUserSettings]
bMotionBlur=True
bShowFPS=False
bPreferPerformanceMode=False
FrameRateLimit=0.000000

[ScalabilityGroups]
sg.ResolutionQuality=100.000000
sg.ViewDistanceQuality=3
sg.ShadowQuality=2
sg.PostProcessQuality=2
sg.TextureQuality=2
sg.EffectsQuality=2
`;

export const FpsBoostView: React.FC<FpsBoostViewProps> = ({
  appliedTweakIds,
  onToggleTweak,
  onRestoreTweak,
  onRestoreModule,
  dryRunMode = false,
}) => {
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    FORTNITE_INI_PRESETS[0]?.id ?? 'cash_cup_max_fps'
  );
  const [copiedIni, setCopiedIni] = useState(false);

  const fpsTweaks = MODULE_TWEAKS.filter((t) => t.moduleId === 'fps');

  const activePreset = useMemo(
    () =>
      FORTNITE_INI_PRESETS.find((p) => p.id === selectedPresetId) ??
      FORTNITE_INI_PRESETS[0],
    [selectedPresetId]
  );

  const generatedIni = useMemo(() => {
    const engineKeys: Record<string, string> = {};
    const scalabilityKeys: Record<string, string> = {};

    for (const [k, v] of Object.entries(activePreset.settings)) {
      if (k.startsWith('sg.') || k === 'MeshQuality') {
        scalabilityKeys[k] = v;
      } else {
        engineKeys[k] = v;
      }
    }

    let text = updateIniValues(
      DEFAULT_BASE_INI,
      engineKeys,
      '/Script/FortniteGame.FortGameUserSettings'
    );
    text = updateIniValues(text, scalabilityKeys, 'ScalabilityGroups');
    return text;
  }, [activePreset]);

  const handleCopyIni = async () => {
    try {
      await navigator.clipboard.writeText(generatedIni);
      setCopiedIni(true);
      window.setTimeout(() => setCopiedIni(false), 1600);
    } catch {
      setCopiedIni(false);
    }
  };

  const handleDownloadIni = () => {
    const blob = new Blob([generatedIni], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'GameUserSettings_ApexPulse.ini';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#e5e5e5] mb-1">
            Modulo 9 · FPS Boost
          </p>
          <h1 className="text-2xl md:text-[30px] font-bold tracking-tight text-white">
            Pulizia Cache Shader, Fullscreen Optimizations &amp; GameUserSettings.ini
          </h1>
          <p className="text-sm text-[#a3a3a3] mt-1 max-w-2xl">
            Libera spazio ed elimina vecchie shader corrotte, disattiva FSO + imposta "Prestazioni Elevate" per FortniteClient-Win64-Shipping.exe e applica il preset Performance sicuro con backup automatico <span className="font-mono text-white">.bak</span>.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onRestoreModule(fpsTweaks.map((t) => t.id))}
          className="btn-ghost px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer self-start"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#e5e5e5]" />
          Ripristina Modulo FPS
        </button>
      </div>

      {/* RAM XMP / EXPO & Resizable BAR Hardware Diagnostics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl bg-gradient-to-r bg-[#121212] border border-white/[0.08] flex items-start gap-3">
          <HardDrive className="w-4 h-4 text-[#e5e5e5] shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <p className="font-bold text-white flex items-center justify-between gap-2">
              <span>Profilo RAM XMP 2.0 / 3.0 (16 GB DDR4)</span>
              <span className="text-[10px] font-mono text-amber-300 shrink-0">Verifica nel BIOS</span>
            </p>
            <p className="text-[#a3a3a3]">
              Assicurati che XMP sia impostato su Profile 1 nel BIOS della scheda madre. Se disattivato, la RAM opera a frequenza base JEDEC 2133 MHz, raddoppiando la latenza di caricamento delle texture e aumentando i drop 1% low.
            </p>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-gradient-to-r bg-[#121212] border border-white/[0.08] flex items-start gap-3">
          <Cpu className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <p className="font-bold text-white flex items-center justify-between gap-2">
              <span>Resizable BAR (GPU + CPU)</span>
              <span className="text-[10px] font-mono text-amber-300 shrink-0">Verifica BIOS / NVCP</span>
            </p>
            <p className="text-[#a3a3a3]">
              Consente al processore di accedere contemporaneamente all'intero buffer VRAM da 8 GB su bus PCIe 4.0 x8 invece che a blocchi da 256 MB, stabilizzando il frametime nei combattimenti caotici di Fortnite.
            </p>
          </div>
        </div>
      </div>

      {/* Per-Tweak Controls with Filter & Search */}
      <ModuleTweakList
        tweaks={fpsTweaks}
        appliedTweakIds={appliedTweakIds}
        onToggleTweak={onToggleTweak}
        onRestoreTweak={onRestoreTweak}
        dryRunMode={dryRunMode}
      />

      {/* GameUserSettings.ini Recommended Competitive Preset Builder */}
      <div className="cockpit-card-violet rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <FileCode2 className="w-4 h-4 text-[#e5e5e5]" />
              Preset Consigliato GameUserSettings.ini
            </h2>
            <p className="text-xs text-[#a3a3a3] mt-0.5">
              Zero file di gioco toccati, 100% compatibile EAC. Crea automaticamente <span className="font-mono text-white">GameUserSettings.ini.bak</span> prima di scrivere.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleCopyIni}
              className="btn-ghost px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              {copiedIni ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-[#e5e5e5]" />}
              {copiedIni ? 'Copiato' : 'Copia INI'}
            </button>
            <button
              type="button"
              onClick={handleDownloadIni}
              className="btn-violet px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Scarica Preset
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {FORTNITE_INI_PRESETS.slice(0, 3).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelectedPresetId(p.id)}
              className={`rounded-xl p-3 border text-left cursor-pointer ${
                selectedPresetId === p.id
                  ? 'bg-[#1f1f1f] border-[#ffffff] text-white'
                  : 'bg-[#0a0a0a] border-white/10 text-[#a3a3a3] hover:text-white'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <Flame className="w-3.5 h-3.5 text-[#e5e5e5]" />
                {p.name}
              </div>
              <p className="text-[11px] font-mono text-[#e5e5e5] mt-1">{p.subtitle}</p>
              <p className="text-[11px] text-[#a3a3a3] mt-1 leading-relaxed">{p.description}</p>
            </button>
          ))}
        </div>

        <pre className="rounded-xl bg-[#000000] border border-white/10 p-3.5 font-mono text-[11px] text-[#d4d4d4] overflow-x-auto max-h-60">
          {generatedIni}
        </pre>
      </div>
    </div>
  );
};
