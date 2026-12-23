import React, { useMemo, useState } from 'react';
import { CheckSquare, Layers, Play, PowerOff, RotateCcw, ShieldCheck, Square } from 'lucide-react';
import {
  GAME_SESSION_APPS,
  MODULE_TWEAKS,
  type BackgroundAppItem,
  type ModuleTweakDef,
} from '../../data/tweakModules';
import { ModuleTweakList } from '../ModuleTweakList';

interface ProcessReducerViewProps {
  appliedTweakIds: string[];
  onToggleTweak: (tweak: ModuleTweakDef, nextState: boolean) => void;
  onRestoreTweak: (tweak: ModuleTweakDef) => void;
  onRestoreModule: (tweakIds: string[]) => void;
  dryRunMode?: boolean;
}

const APP_CATEGORIES: Array<'Tutti' | BackgroundAppItem['category']> = [
  'Tutti',
  'Browser',
  'Chat & Overlay',
  'Cloud & Updater',
  'Vendor & Telemetry',
];

export const ProcessReducerView: React.FC<ProcessReducerViewProps> = ({
  appliedTweakIds,
  onToggleTweak,
  onRestoreTweak,
  onRestoreModule,
  dryRunMode = false,
}) => {
  const [gameSessionArmed, setGameSessionArmed] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<'Tutti' | BackgroundAppItem['category']>('Tutti');
  const [selectedApps, setSelectedApps] = useState<string[]>(
    GAME_SESSION_APPS.filter((a) => a.safeToClose).map((a) => a.processName)
  );

  const procTweaks = MODULE_TWEAKS.filter((t) => t.moduleId === 'process');
  const activeProcCount = procTweaks.filter((t) => appliedTweakIds.includes(t.id)).length;

  const visibleApps = useMemo(() => {
    if (categoryFilter === 'Tutti') return GAME_SESSION_APPS;
    return GAME_SESSION_APPS.filter((a) => a.category === categoryFilter);
  }, [categoryFilter]);

  const toggleApp = (proc: string) => {
    setSelectedApps((prev) =>
      prev.includes(proc) ? prev.filter((p) => p !== proc) : [...prev, proc]
    );
  };

  const selectUltraMinimal = () => {
    setSelectedApps(GAME_SESSION_APPS.map((a) => a.processName));
  };

  const selectSafeOnly = () => {
    setSelectedApps(GAME_SESSION_APPS.filter((a) => a.safeToClose).map((a) => a.processName));
  };

  const clearAllApps = () => {
    setSelectedApps([]);
  };

  const estimatedRamSavedMb = GAME_SESSION_APPS.filter((a) =>
    selectedApps.includes(a.processName)
  ).reduce((s, a) => s + a.ramApproxMb, 0);

  const estimatedProcessReduction =
    selectedApps.length * 2 + (appliedTweakIds.includes('proc_svchost_split_threshold_16gb') ? 45 : 0);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#e5e5e5] mb-1">
            Modulo 8 · Process Reducer &amp; Game Session ({procTweaks.length} Tweaks · {GAME_SESSION_APPS.length} App)
          </p>
          <h1 className="text-2xl md:text-[30px] font-bold tracking-tight text-white">
            Processi Minimi, Servizi Background &amp; Game Session
          </h1>
          <p className="text-sm text-[#a3a3a3] mt-1 max-w-2xl">
            Unisci gli svchost su 16 GB, disattiva telemetria/CEIP/Edge Startup Boost/Xbox/Spooler/Diag e chiudi automaticamente fino a {GAME_SESSION_APPS.length} app background all’avvio di Fortnite per avere pochissimi processi attivi.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onRestoreModule(procTweaks.map((t) => t.id))}
          className="btn-ghost px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer self-start shrink-0 whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#e5e5e5]" />
          Ripristina Modulo Processi
        </button>
      </div>

      {/* Ultra Minimal Process Summary Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="cockpit-card rounded-xl p-4">
          <p className="text-[11px] text-[#a3a3a3]">App Chiuse in Game Session</p>
          <p className="text-2xl font-extrabold font-mono tabular-nums text-white mt-1" data-testid="process-selected-apps-count">
            {selectedApps.length} / {GAME_SESSION_APPS.length}
          </p>
          <p className="text-[11px] text-[#737373] mt-0.5">
            Riapertura automatica alla chiusura di Fortnite
          </p>
        </div>

        <div className="cockpit-card rounded-xl p-4">
          <p className="text-[11px] text-[#a3a3a3]">RAM Liberata Stimata</p>
          <p className="text-2xl font-extrabold font-mono tabular-nums text-emerald-400 mt-1">
            ~{(estimatedRamSavedMb / 1024).toFixed(2)} GB
          </p>
          <p className="text-[11px] text-[#737373] mt-0.5 font-mono tabular-nums">
            {estimatedRamSavedMb} MB liberati su 16 GB DDR4
          </p>
        </div>

        <div className="cockpit-card rounded-xl p-4">
          <p className="text-[11px] text-[#a3a3a3]">Riduzione Processi Stimata</p>
          <p className="text-2xl font-extrabold font-mono tabular-nums text-[#e5e5e5] mt-1">
            -{estimatedProcessReduction} proc
          </p>
          <p className="text-[11px] text-[#737373] mt-0.5">
            Stima · {activeProcCount}/{procTweaks.length} tweak attivi
          </p>
        </div>
      </div>

      {/* Game Session Mode Interactive Card */}
      <div className="cockpit-card-violet rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#e5e5e5]" />
              Modalità Automatica &quot;Game Session&quot; (Auto-Close &amp; Auto-Reopen)
            </h2>
            <p className="text-xs text-[#a3a3a3] mt-1">
              Il daemon Rust <span className="font-mono text-white">spawn_game_session_watcher()</span> monitora <span className="font-mono text-white">FortniteClient-Win64-Shipping.exe</span>: chiude i {selectedApps.length} processi selezionati al lancio e li riapre appena chiudi Fortnite.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setGameSessionArmed((v) => !v)}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer shrink-0 whitespace-nowrap ${
              gameSessionArmed ? 'btn-violet' : 'btn-ghost'
            }`}
          >
            {gameSessionArmed ? <PowerOff className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 text-[#e5e5e5]" />}
            {gameSessionArmed ? 'Game Session ARMATA' : 'Arma Game Session'}
          </button>
        </div>

        {/* Category filter + Batch Select Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#0a0a0a] border border-white/[0.08]">
            {APP_CATEGORIES.map((cat) => {
              const count =
                cat === 'Tutti'
                  ? GAME_SESSION_APPS.length
                  : GAME_SESSION_APPS.filter((a) => a.category === cat).length;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer whitespace-nowrap transition-colors ${
                    categoryFilter === cat
                      ? 'bg-white text-black'
                      : 'text-[#a3a3a3] hover:text-white'
                  }`}
                >
                  {cat} ({count})
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={selectUltraMinimal}
              data-testid="process-select-ultra-minimal"
              className="btn-ghost px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <CheckSquare className="w-3.5 h-3.5 text-[#e5e5e5]" />
              Ultra Minimal (Tutti {GAME_SESSION_APPS.length})
            </button>
            <button
              type="button"
              onClick={selectSafeOnly}
              className="btn-ghost px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap"
            >
              Solo Essenziali
            </button>
            <button
              type="button"
              onClick={clearAllApps}
              className="btn-ghost px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Square className="w-3.5 h-3.5 text-[#737373]" />
              Deseleziona
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[430px] overflow-y-auto pr-1">
          {visibleApps.map((app) => {
            const checked = selectedApps.includes(app.processName);
            return (
              <label
                key={app.processName}
                className={`rounded-xl p-3 border flex items-start gap-3 cursor-pointer transition-colors ${
                  checked
                    ? 'bg-[#1f1f1f]/70 border-[#ffffff]/50'
                    : 'bg-[#0a0a0a] border-white/[0.08] opacity-80'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleApp(app.processName)}
                  className="mt-1 accent-[#ffffff] cursor-pointer"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white truncate">{app.label}</span>
                    <span className="text-[10px] font-mono text-[#e5e5e5] shrink-0 tabular-nums">
                      ~{app.ramApproxMb} MB
                    </span>
                  </div>
                  <p className="text-[10px] font-mono text-[#737373]">
                    {app.processName} · {app.category}
                  </p>
                  <p className="text-[11px] text-[#a3a3a3] mt-1">{app.explanation}</p>
                </div>
              </label>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-[11px] text-emerald-300 pt-1">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          <span>
            Lista protetta bloccata in Rust: EasyAntiCheat, Fortnite, EpicGamesLauncher, dwm.exe, svchost.exe ed explorer.exe non vengono mai terminati.
          </span>
        </div>
      </div>

      {/* Services, Telemetry & Process Tweak Cards */}
      <ModuleTweakList
        tweaks={procTweaks}
        appliedTweakIds={appliedTweakIds}
        onToggleTweak={onToggleTweak}
        onRestoreTweak={onRestoreTweak}
        dryRunMode={dryRunMode}
      />
    </div>
  );
};
