import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Cpu,
  Download,
  FileCode2,
  FolderOpen,
  Keyboard,
  ShieldAlert,
  Terminal,
} from 'lucide-react';
import {
  DEFAULT_FORTNITE_INI,
  FORTNITE_CHECKLIST,
  SHADER_CACHE_PATHS,
} from '../../data/suiteData';
import { diffIniContent, getIniValue, updateIniValues } from '../../lib/iniParser';
import {
  APEX_PRO_BIND_MATRIX,
  EPIC_LAUNCH_ARGS,
  FORTNITE_INI_PRESETS,
  RTX_4060_NIP_SETTINGS,
  buildEpicLaunchArgsString,
  generateNvidiaNipXml,
} from '../../lib/fortniteProfiles';

function downloadText(filename: string, text: string) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const SECTION = '/Script/FortniteGame.FortGameUserSettings';
type SubTab = 'ini' | 'launch' | 'nip' | 'binds';

export const FortniteConfigView: React.FC = () => {
  const [subTab, setSubTab] = useState<SubTab>('ini');
  const [iniText, setIniText] = useState(DEFAULT_FORTNITE_INI);
  const [readOnlyFlag, setReadOnlyFlag] = useState(true);
  const [checkedIds, setCheckedIds] = useState<string[]>(['chk-perf', 'chk-reflex', 'chk-fps']);
  const [activePresetId, setActivePresetId] = useState<string>('cash_cup_max_fps');
  const [selectedFlags, setSelectedFlags] = useState<string[]>(() =>
    EPIC_LAUNCH_ARGS.filter((f) => f.defaultEnabled).map((f) => f.flag)
  );
  const [copiedArgs, setCopiedArgs] = useState(false);
  const [bakNotice, setBakNotice] = useState<string | null>(null);

  const diffs = useMemo(() => diffIniContent(DEFAULT_FORTNITE_INI, iniText), [iniText]);
  const launchString = useMemo(() => buildEpicLaunchArgsString(selectedFlags), [selectedFlags]);
  const nipXml = useMemo(() => generateNvidiaNipXml('Fortnite'), []);

  const fpsLimit = getIniValue(iniText, SECTION, 'FrameRateLimit', '240.000000');
  const resX = getIniValue(iniText, SECTION, 'ResolutionSizeX', '1920');
  const resY = getIniValue(iniText, SECTION, 'ResolutionSizeY', '1080');
  const featureLevel = getIniValue(iniText, SECTION, 'PreferredFeatureLevel', 'SM5');
  const perfMode = getIniValue(iniText, SECTION, 'bPreferPerformanceMode', 'True') === 'True';
  const viewDist = getIniValue(iniText, SECTION, 'sg.ViewDistanceQuality', '3');
  const shadows = getIniValue(iniText, SECTION, 'sg.ShadowQuality', '0');

  const applyField = (updates: Record<string, string>) => {
    setIniText((prev) => updateIniValues(prev, updates, SECTION));
  };

  const handleApplyPreset = (presetId: string) => {
    const preset = FORTNITE_INI_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePresetId(presetId);
    setIniText((prev) => updateIniValues(prev, preset.settings, SECTION));
    setBakNotice(`Preset "${preset.name}" caricato in anteprima (${preset.resolutionX}x${preset.resolutionY} · ${preset.fpsTarget} FPS).`);
  };

  const handleSaveWithBak = () => {
    downloadText('GameUserSettings.ini.bak', DEFAULT_FORTNITE_INI);
    downloadText('GameUserSettings.ini', iniText);
    setBakNotice(
      `Backup GameUserSettings.ini.bak + nuovo file esportati (${readOnlyFlag ? 'flag Sola Lettura consigliato' : 'scrittura abilitata'}).`
    );
  };

  const toggleFlag = (flag: string) => {
    setSelectedFlags((prev) =>
      prev.includes(flag) ? prev.filter((f) => f !== flag) : [...prev, flag]
    );
  };

  const handleCopyLaunchArgs = async () => {
    try {
      await navigator.clipboard.writeText(launchString);
    } catch {
      // Clipboard fallback ignored
    }
    setCopiedArgs(true);
    setBakNotice('Parametri Epic Games Launcher copiati negli appunti.');
    window.setTimeout(() => setCopiedArgs(false), 1800);
  };

  const toggleChecklist = (id: string) => {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FF2A4A] mb-1">
            Fortnite Config &amp; Files · CPU / GPU
          </p>
          <h1 className="text-2xl md:text-[30px] font-bold tracking-tight text-[#F6F1F2]">
            Fortnite Competitive Engine
          </h1>
          <p className="text-sm text-[#9e8f93] mt-1 max-w-2xl">
            5 preset <span className="font-mono text-[#F6F1F2]">GameUserSettings.ini</span>, builder argomenti Epic Launcher, profilo NVIDIA Profile Inspector <span className="font-mono text-[#F6F1F2]">.nip</span> e matrice Tastiera.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              downloadText('ApexPulse_Fortnite_GPU.nip', nipXml);
              setBakNotice('Profilo NVIDIA Profile Inspector esportato: ApexPulse_Fortnite_GPU.nip');
            }}
            className="btn-ghost px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#FF2A4A]" />
            Esporta .nip GPU
          </button>
          <button
            type="button"
            onClick={handleSaveWithBak}
            className="btn-crimson px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <FileCode2 className="w-3.5 h-3.5" />
            Backup .bak &amp; Esporta INI
          </button>
        </div>
      </div>

      {bakNotice && (
        <p className="text-xs text-emerald-300 bg-emerald-950/40 border border-emerald-500/30 rounded-lg px-4 py-2">
          {bakNotice}
        </p>
      )}

      {/* Sub-view navigation tabs */}
      <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-[#140d0f] border border-white/[0.07] w-fit">
        {[
          { id: 'ini' as SubTab, label: 'GameUserSettings.ini', icon: FileCode2 },
          { id: 'launch' as SubTab, label: 'Launch Args Builder', icon: Terminal },
          { id: 'nip' as SubTab, label: 'GPU .nip Profile', icon: Cpu },
          { id: 'binds' as SubTab, label: 'Apex Pro & S2 Binds', icon: Keyboard },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                subTab === tab.id ? 'bg-[#E11D48] text-white' : 'text-[#a39397] hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {subTab === 'ini' && (
        <>
          {/* 5 One-Click Competitive Presets */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
            {FORTNITE_INI_PRESETS.map((preset) => {
              const active = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleApplyPreset(preset.id)}
                  className={`rounded-xl p-3.5 text-left transition-all cursor-pointer ${
                    active ? 'cockpit-card-crimson' : 'cockpit-card hover:border-[#E11D48]/35'
                  }`}
                >
                  <p className="text-[10px] font-mono uppercase tracking-[0.1em] text-[#FF2A4A]">
                    {preset.fpsTarget} FPS · {preset.resolutionX}x{preset.resolutionY}
                  </p>
                  <p className="text-xs font-bold text-[#F6F1F2] mt-1">{preset.name}</p>
                  <p className="text-[11px] text-[#9e8f93] mt-1 line-clamp-2">{preset.description}</p>
                </button>
              );
            })}
          </div>

          {/* Guided Editor + Live Raw Diff */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-5 cockpit-card rounded-xl p-5 flex flex-col gap-4 text-xs">
              <h2 className="text-sm font-semibold text-[#F6F1F2]">Editor Guidato Competitivo</h2>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="fn-fps" className="block text-[#8d7d81] mb-1">FrameRateLimit</label>
                  <select
                    id="fn-fps"
                    value={fpsLimit}
                    onChange={(e) => applyField({ FrameRateLimit: e.target.value })}
                    className="w-full rounded-lg bg-black/70 border border-white/15 px-2.5 py-1.5 font-mono text-white"
                  >
                    <option value="144.000000">144 FPS</option>
                    <option value="165.000000">165 FPS</option>
                    <option value="240.000000">240 FPS (Consigliato)</option>
                    <option value="360.000000">360 FPS</option>
                    <option value="0.000000">Unlimited</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="fn-mode" className="block text-[#8d7d81] mb-1">Rendering Mode</label>
                  <select
                    id="fn-mode"
                    value={perfMode ? 'perf' : featureLevel}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === 'perf') {
                        applyField({ bPreferPerformanceMode: 'True', bPreferFeatureLevelES31: 'True', PreferredFeatureLevel: 'SM5' });
                      } else if (val === 'SM6') {
                        applyField({ bPreferPerformanceMode: 'False', bPreferFeatureLevelES31: 'False', PreferredFeatureLevel: 'SM6' });
                      } else {
                        applyField({ bPreferPerformanceMode: 'False', bPreferFeatureLevelES31: 'False', PreferredFeatureLevel: 'SM5' });
                      }
                    }}
                    className="w-full rounded-lg bg-black/70 border border-white/15 px-2.5 py-1.5 font-mono text-white"
                  >
                    <option value="perf">Performance Mode</option>
                    <option value="SM6">DirectX 12 (SM6)</option>
                    <option value="SM5">DirectX 11 (SM5)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="fn-res" className="block text-[#8d7d81] mb-1">Risoluzione</label>
                  <select
                    id="fn-res"
                    value={`${resX}x${resY}`}
                    onChange={(e) => {
                      const [x, y] = e.target.value.split('x');
                      applyField({
                        ResolutionSizeX: x,
                        ResolutionSizeY: y,
                        LastUserConfirmedResolutionSizeX: x,
                        LastUserConfirmedResolutionSizeY: y,
                        DesiredScreenWidth: x,
                        DesiredScreenHeight: y,
                      });
                    }}
                    className="w-full rounded-lg bg-black/70 border border-white/15 px-2.5 py-1.5 font-mono text-white"
                  >
                    <option value="1920x1080">1920x1080 (Nativa)</option>
                    <option value="1680x1080">1680x1080 (Stretched)</option>
                    <option value="1440x1080">1440x1080 (4:3)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="fn-vd" className="block text-[#8d7d81] mb-1">View Distance</label>
                  <select
                    id="fn-vd"
                    value={viewDist}
                    onChange={(e) => applyField({ 'sg.ViewDistanceQuality': e.target.value })}
                    className="w-full rounded-lg bg-black/70 border border-white/15 px-2.5 py-1.5 font-mono text-white"
                  >
                    <option value="0">Near (0)</option>
                    <option value="1">Medium (1)</option>
                    <option value="2">Far (2)</option>
                    <option value="3">Epic (3)</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-4 pt-2 border-t border-white/[0.06]">
                <label className="flex items-center gap-2 cursor-pointer text-[#e8dde0]">
                  <input
                    type="checkbox"
                    checked={shadows === '0'}
                    onChange={(e) => applyField({ 'sg.ShadowQuality': e.target.checked ? '0' : '1' })}
                    className="accent-[#E11D48]"
                  />
                  Ombre Off (Max FPS)
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-[#e8dde0]">
                  <input
                    type="checkbox"
                    checked={readOnlyFlag}
                    onChange={(e) => setReadOnlyFlag(e.target.checked)}
                    className="accent-[#E11D48]"
                  />
                  Flag Sola Lettura (.ini)
                </label>
              </div>

              <div className="pt-2 border-t border-white/[0.06]">
                <p className="text-[11px] font-semibold text-[#b7a9ad] mb-2">
                  Modifiche rilevate ({diffs.length})
                </p>
                {diffs.length === 0 ? (
                  <p className="text-[11px] text-[#756569]">Nessuna differenza rispetto al template base competitivo.</p>
                ) : (
                  <ul className="font-mono text-[11px] flex flex-col gap-1 max-h-40 overflow-auto">
                    {diffs.map((d) => (
                      <li key={`${d.section}-${d.key}`} className="text-[#e8dde0]">
                        <span className="text-[#8d7d81]">{d.key}:</span>{' '}
                        <span className="text-amber-300">{d.before}</span> →{' '}
                        <span className="text-emerald-400">{d.after}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="xl:col-span-7 cockpit-card rounded-xl p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#F6F1F2]">Raw GameUserSettings.ini</h2>
                <span className="font-mono text-[10px] text-[#8d7d81] truncate">
                  %LOCALAPPDATA%\FortniteGame\Saved\Config\WindowsClient\
                </span>
              </div>
              <textarea
                aria-label="Editor GameUserSettings.ini"
                value={iniText}
                onChange={(e) => setIniText(e.target.value)}
                rows={15}
                spellCheck={false}
                className="w-full rounded-lg bg-black/75 border border-white/10 p-3 font-mono text-[11px] leading-relaxed text-[#e8dde0] focus:outline-none focus:border-[#FF2A4A]"
              />
            </div>
          </div>

          {/* Shader Cache Cleanup + Competitive Checklist */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="cockpit-card rounded-xl p-5 flex flex-col gap-3">
              <h2 className="text-sm font-semibold text-[#F6F1F2] flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-[#FF2A4A]" />
                Pulizia Guidata Shader Cache (DirectX / NVIDIA)
              </h2>
              <div className="rounded-lg bg-amber-950/30 border border-amber-500/30 px-3 py-2 flex items-start gap-2 text-xs text-amber-200">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Il primo avvio dopo la pulizia ricompila gli shader (possibili stutter nei primi 2-3 minuti).
                </span>
              </div>
              <div className="flex flex-col divide-y divide-white/[0.06] text-xs">
                {SHADER_CACHE_PATHS.map((item) => (
                  <div key={item.label} className="py-2.5">
                    <p className="font-semibold text-[#F6F1F2]">{item.label}</p>
                    <p className="font-mono text-[11px] text-[#FF2A4A] mt-0.5">{item.path}</p>
                    <p className="text-[#8d7d81] mt-0.5">{item.note}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="cockpit-card rounded-xl p-5 flex flex-col gap-3">
              <h2 className="text-sm font-semibold text-[#F6F1F2]">
                Checklist Competitiva Rapida ({checkedIds.length}/{FORTNITE_CHECKLIST.length})
              </h2>
              <div className="flex flex-col gap-2">
                {FORTNITE_CHECKLIST.map((item) => {
                  const checked = checkedIds.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleChecklist(item.id)}
                      className="flex items-start gap-3 text-left rounded-lg px-2.5 py-2 hover:bg-white/[0.03] transition-colors cursor-pointer"
                    >
                      <span
                        className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                          checked
                            ? 'bg-[#E11D48] border-[#FF2A4A] text-white'
                            : 'border-white/25 bg-black/40'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                      </span>
                      <span className={`text-xs ${checked ? 'text-[#8d7d81] line-through' : 'text-[#e8dde0]'}`}>
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}

      {subTab === 'launch' && (
        <div className="flex flex-col gap-4">
          <div className="cockpit-card-crimson rounded-xl p-5 flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#FF2A4A]">
                  Stringa pronta per Epic Games Launcher → Impostazioni → Fortnite → Argomenti aggiuntivi
                </p>
                <p className="font-mono text-sm text-white mt-1 break-all">
                  {launchString || '(nessun argomento selezionato)'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyLaunchArgs}
                className="btn-crimson px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer shrink-0"
              >
                {copiedArgs ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedArgs ? 'Copiato!' : 'Copia Argomenti'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {EPIC_LAUNCH_ARGS.map((opt) => {
              const enabled = selectedFlags.includes(opt.flag);
              const safetyColor =
                opt.safety === 'Consigliato'
                  ? 'text-emerald-400'
                  : opt.safety === 'Attenzione 16 GB'
                    ? 'text-[#FF2A4A]'
                    : 'text-amber-300';
              return (
                <button
                  key={opt.flag}
                  type="button"
                  onClick={() => toggleFlag(opt.flag)}
                  className={`rounded-xl p-4 text-left transition-all cursor-pointer ${
                    enabled ? 'cockpit-card-crimson' : 'cockpit-card'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-xs font-bold text-[#F6F1F2]">{opt.flag}</p>
                      <p className="text-xs font-semibold text-[#e6dce0] mt-0.5">{opt.label}</p>
                    </div>
                    <span className={`text-[11px] font-semibold whitespace-nowrap ${safetyColor}`}>
                      {opt.safety}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#a5969a] mt-2 leading-relaxed">{opt.description}</p>
                  <p className="text-[10px] font-mono text-[#7c6d71] mt-1.5">{opt.hardwareNote}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {subTab === 'nip' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-7 cockpit-card rounded-xl p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#F6F1F2]">
                Profilo NVIDIA Profile Inspector — GPU ({RTX_4060_NIP_SETTINGS.length} Flag)
              </h2>
              <button
                type="button"
                onClick={() => downloadText('ApexPulse_Fortnite_GPU.nip', nipXml)}
                className="btn-crimson px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Scarica .nip
              </button>
            </div>
            <div className="divide-y divide-white/[0.06]">
              {RTX_4060_NIP_SETTINGS.map((s) => (
                <div key={s.settingIdHex} className="py-2.5 flex flex-col gap-0.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#F6F1F2]">
                      {s.settingName}{' '}
                      <span className="font-mono text-[10px] text-[#7c6d71]">({s.settingIdHex})</span>
                    </span>
                    <span className="font-mono text-[11px] text-emerald-400">{s.humanValue}</span>
                  </div>
                  <p className="text-[11px] text-[#9e8f93]">{s.rationale}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="xl:col-span-5 cockpit-card rounded-xl p-5 flex flex-col gap-3">
            <h2 className="text-sm font-semibold text-[#F6F1F2]">Anteprima XML .nip Generata</h2>
            <pre className="w-full rounded-lg bg-black/75 border border-white/10 p-3 font-mono text-[10px] leading-relaxed text-[#d9cbd0] overflow-auto max-h-[480px]">
              {nipXml}
            </pre>
          </div>
        </div>
      )}

      {subTab === 'binds' && (
        <div className="flex flex-col gap-4">
          <div className="cockpit-card-crimson rounded-xl p-5 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-emerald-400">
                  100% Legale da Torneo · Zero Macro / Zero SendInput
                </p>
                <h2 className="text-base font-bold text-[#F6F1F2] mt-0.5">
                  Pickup &amp; Scroll Setup (Tastiera + Mouse)
                </h2>
              </div>
              <span className="font-mono text-[11px] text-emerald-400 bg-emerald-950/50 border border-emerald-500/30 px-2.5 py-1 rounded-md">
                EAC / BattlEye Safe
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="rounded-lg bg-black/55 border border-white/[0.07] p-3.5">
                <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#FF2A4A]">
                  1. Input Fisico 1:1
                </p>
                <p className="font-semibold text-white mt-1">Usa / Raccogli → Rotellina</p>
                <p className="text-[#a5969a] mt-1 leading-relaxed">
                  Assegna il bind secondario di <em>Use / Interact</em> a <strong>Scroll Wheel Up</strong> o{' '}
                  <strong>Down</strong> su Mouse per spam di loot istantaneo e legale.
                </p>
              </div>
              <div className="rounded-lg bg-black/55 border border-white/[0.07] p-3.5">
                <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#FF2A4A]">
                  2. Hardware Onboard
                </p>
                <p className="font-semibold text-white mt-1">Tasto E / F → 0.1 mm RT</p>
                <p className="text-[#a5969a] mt-1 leading-relaxed">
                  Nel profilo interno dell&apos;Tastiera imposta attuazione <strong>0.1 mm</strong> e{' '}
                  <strong>Rapid Trigger 0.1 mm</strong> sul tasto pickup per riarmo immediato.
                </p>
              </div>
              <div className="rounded-lg bg-black/55 border border-white/[0.07] p-3.5">
                <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#FF2A4A]">
                  3. Opzioni Native Fortnite
                </p>
                <p className="font-semibold text-white mt-1">Tap to Search / Interact</p>
                <p className="text-[#a5969a] mt-1 leading-relaxed">
                  Abilita <strong>Tocca per cercare/interagire</strong> e valuta{' '}
                  <strong>Raccolta automatica armi</strong> (slot vuoti) nelle impostazioni di gioco.
                </p>
              </div>
            </div>
          </div>

          <div className="cockpit-card rounded-xl p-5 flex flex-col gap-4">
            <div>
              <h2 className="text-sm font-semibold text-[#F6F1F2]">
                Matrice Attuazione &amp; Bind — Tastiera + Mouse
              </h2>
              <p className="text-xs text-[#9e8f93] mt-1">
                Distanze OmniPoint consigliate per edit/build ultra-rapidi con Rapid Trigger attivo e sensibilità base 800 DPI · 5.5% X/Y.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.08] text-[10px] font-mono uppercase tracking-[0.1em] text-[#8d7d81]">
                    <th className="py-2 pr-4">Categoria</th>
                    <th className="py-2 pr-4">Azione</th>
                    <th className="py-2 pr-4">Bind Primario</th>
                    <th className="py-2 pr-4">Secondario</th>
                    <th className="py-2 pr-4">Attuazione</th>
                    <th className="py-2">Rapid Trigger</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {APEX_PRO_BIND_MATRIX.map((b) => (
                    <tr key={b.action} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 pr-4 font-mono text-[11px] text-[#FF2A4A]">{b.category}</td>
                      <td className="py-2.5 pr-4 font-semibold text-[#F6F1F2]">{b.action}</td>
                      <td className="py-2.5 pr-4 font-mono text-white">{b.primaryBind}</td>
                      <td className="py-2.5 pr-4 font-mono text-[#a5969a]">{b.secondaryBind}</td>
                      <td className="py-2.5 pr-4 font-mono text-emerald-400">{b.actuationMm}</td>
                      <td className="py-2.5 font-mono text-[#e8dde0]">{b.rapidTrigger}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
