import React, { useEffect, useState } from 'react';
import {
  Activity,
  Cpu,
  Download,
  Eye,
  HardDrive,
  Monitor,
  Network,
  ShieldCheck,
  Sparkles,
  Thermometer,
  Zap,
} from 'lucide-react';
import { GAME_SESSION_APPS, type ModuleTweakDef } from '../../data/tweakModules';
import { TWEAK_CATALOG } from '../../data/suiteData';
import { computeOptimizationScore, getLowRiskTweakIds } from '../../lib/optimizerCore';
import {
  buildOneClickSummary,
  countRebootTweaks,
  OPTIMIZE_LEVEL_META,
  type OptimizeLevel,
} from '../../lib/oneClick';
import { generatePowerShellApplyScript } from '../../lib/scriptExport';
import { Peripheral3DStage } from '../Peripheral3DStage';
import { HardwarePanel } from '../HardwarePanel';

export interface SystemTelemetryPayload {
  measuredAt: string;
  platform: string;
  osRelease: string;
  uptimeSeconds: number;
  cpuModel: string;
  logicalThreads: number;
  cpuUsagePct: number;
  ramTotalGb: number;
  ramUsedGb: number;
  ramUsedPct: number;
  gpuUsagePct: number | null;
  cpuTempC: number | null;
  gpuTempC: number | null;
  dpcLatencyUs: number | null;
  windowsDesktopRequired: boolean;
}

interface DashboardViewProps {
  tweaks: ModuleTweakDef[];
  appliedTweakIds: string[];
  lastSnapshotHash?: string | null;
  lastRestorePointStatus?: string | null;
  onOptimizeAllLowRisk: () => Promise<void>;
  onOpenOneClick: (level: OptimizeLevel) => void;
  onNavigateModule: (id: string) => void;
  pressedKeys: Set<string>;
  recentKeys: Set<string>;
  mouseButtons: {
    left: boolean;
    middle: boolean;
    right: boolean;
    back: boolean;
    forward: boolean;
  };
  mouseVector: { x: number; y: number };
  glowHex: string;
  glowIntensity: number;
  onGlowHexChange: (hex: string) => void;
  onGlowIntensityChange: (val: number) => void;
  pingMs: number | null;
  jitterMs: number | null;
  kps: number;
  cps: number;
  mouseReportsPerSec: number;
  rolloverPeak: number;
  dryRunMode: boolean;
  onToggleDryRunMode: () => void;
  dryRunPreview: { label: string; tweaks: ModuleTweakDef[] } | null;
  onDismissDryRunPreview: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  tweaks,
  appliedTweakIds,
  lastSnapshotHash,
  lastRestorePointStatus,
  onOptimizeAllLowRisk,
  onOpenOneClick,
  onNavigateModule,
  pressedKeys,
  recentKeys,
  mouseButtons,
  mouseVector,
  glowHex,
  glowIntensity,
  onGlowHexChange,
  onGlowIntensityChange,
  pingMs,
  jitterMs,
  kps,
  cps,
  mouseReportsPerSec,
  rolloverPeak,
  dryRunMode,
  onToggleDryRunMode,
  dryRunPreview,
  onDismissDryRunPreview,
}) => {
  const [sysTel, setSysTel] = useState<SystemTelemetryPayload | null>(null);
  const [liveFps, setLiveFps] = useState<number | null>(null);
  const [liveFrametimeMs, setLiveFrametimeMs] = useState<number | null>(null);
  const [optimizing, setOptimizing] = useState(false);
  const [selectedLevel, setSelectedLevel] = useState<OptimizeLevel>('safe');

  const score = computeOptimizationScore(appliedTweakIds, tweaks);
  const lowRiskCount = getLowRiskTweakIds(tweaks, 'Basso').length;
  const activeLowRiskCount = tweaks.filter(
    (t) => t.riskLevel === 'Basso' && appliedTweakIds.includes(t.id)
  ).length;
  const totalRebootCount = countRebootTweaks(tweaks);
  const selectedSummary = buildOneClickSummary(tweaks, selectedLevel, appliedTweakIds);
  const selectedLevelMeta = OPTIMIZE_LEVEL_META[selectedLevel];

  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const res = await fetch('/api/system-telemetry');
        if (res.ok && active) {
          setSysTel((await res.json()) as SystemTelemetryPayload);
        }
      } catch {
        // Ignore transient network errors
      }
    };
    poll();
    const timer = window.setInterval(poll, 2500);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  // Real browser requestAnimationFrame frametime & FPS meter
  useEffect(() => {
    let rafId = 0;
    let last = performance.now();
    const deltas: number[] = [];
    let lastFlush = last;

    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      if (dt > 0.5 && dt < 250) {
        deltas.push(dt);
        if (deltas.length > 60) deltas.shift();
      }
      if (now - lastFlush > 600 && deltas.length > 3) {
        lastFlush = now;
        const avgMs = deltas.reduce((a, b) => a + b, 0) / deltas.length;
        setLiveFrametimeMs(Math.round(avgMs * 100) / 100);
        setLiveFps(Math.round(1000 / avgMs));
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleOptimizeAll = async () => {
    setOptimizing(true);
    try {
      await onOptimizeAllLowRisk();
    } finally {
      window.setTimeout(() => setOptimizing(false), 350);
    }
  };

  const scoreCircumference = 2 * Math.PI * 42;
  const scoreStrokeOffset = scoreCircumference - (score / 100) * scoreCircumference;

  return (
    <div className="flex flex-col gap-5">
      <HardwarePanel />
      {/* Header + 1-Click Low-Risk Optimize */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#e5e5e5] mb-1">
            Dashboard Competitiva · CPU · GPU
          </p>
          <h1 className="text-2xl md:text-[30px] font-bold tracking-tight text-white">
            Zeus v1
          </h1>
          <p className="text-sm text-[#a3a3a3] mt-1 max-w-2xl">
            Monitoraggio live, punteggio di latenza e ottimizzazione sicura a 1 click con creazione automatica del Punto di Ripristino Windows e backup JSON.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onToggleDryRunMode}
            aria-pressed={dryRunMode}
            data-testid="dashboard-dry-run-toggle"
            className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer border whitespace-nowrap transition-colors ${
              dryRunMode
                ? 'bg-amber-950/75 border-amber-400/60 text-amber-200'
                : 'btn-ghost text-[#d4d4d4]'
            }`}
          >
            <Eye className="w-4 h-4" />
            {dryRunMode ? 'Dry Run ON' : 'Dry Run OFF'}
          </button>

          <button
            type="button"
            disabled={optimizing}
            onClick={() => onOpenOneClick(selectedLevel)}
            data-testid="optimize-low-risk-btn"
            className="btn-violet px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {dryRunMode ? <Eye className="w-4 h-4" /> : <Zap className="w-4 h-4" />}
            {dryRunMode
              ? `Simula Ottimizza Tutto (${selectedLevelMeta.label})`
              : `Ottimizza Tutto · ${selectedLevelMeta.label}`}
          </button>
        </div>
      </div>

      {/* Big One-Click 3-Level Card */}
      <div className="cockpit-card-violet rounded-2xl p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#e5e5e5] flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5" />
              Ottimizzazione One Click
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/[0.06] border border-white/10 text-[#d4d4d4]">
              {tweaks.length} tweak · {totalRebootCount} con riavvio
            </span>
          </div>
          <p className="text-xs text-[#a3a3a3] max-w-2xl">
            Scegli il profilo: prima di applicare vedrai il riepilogo completo con rischio, backup JSON + Punto di Ripristino, barra di avanzamento e pulsante <strong className="text-white">Annulla tutto</strong>.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {(['safe', 'competitive', 'extreme'] as OptimizeLevel[]).map((lvl) => {
              const meta = OPTIMIZE_LEVEL_META[lvl];
              const lvlSummary = buildOneClickSummary(tweaks, lvl, appliedTweakIds);
              const active = selectedLevel === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setSelectedLevel(lvl)}
                  data-testid={`dashboard-level-${lvl}`}
                  className={`px-3 py-2 rounded-xl border text-left transition-all cursor-pointer min-w-[140px] ${
                    active
                      ? `${meta.badgeClass} ring-1 ring-current`
                      : 'bg-[#0a0a0a]/80 border-white/[0.08] text-[#a3a3a3] hover:border-white/25 hover:text-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold">{meta.label}</span>
                    <span className="text-[10px] font-mono opacity-85">
                      +{lvlSummary.toApply.length}
                    </span>
                  </div>
                  <p className="text-[10px] opacity-80 mt-0.5">{meta.shortDesc}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row xl:flex-col items-stretch sm:items-center xl:items-end gap-2 shrink-0">
          <button
            type="button"
            disabled={optimizing}
            onClick={() => onOpenOneClick(selectedLevel)}
            data-testid="dashboard-oneclick-big-btn"
            className={`px-6 py-3.5 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-all shadow-lg whitespace-nowrap ${selectedLevelMeta.buttonClass}`}
          >
            {dryRunMode ? <Eye className="w-4 h-4" /> : <Zap className="w-4 h-4" />}
            Ottimizza Tutto ({selectedSummary.toApply.length})
          </button>
          <button
            type="button"
            disabled={optimizing}
            onClick={handleOptimizeAll}
            className="text-[11px] text-[#a3a3a3] hover:text-white underline underline-offset-2 cursor-pointer disabled:opacity-50"
          >
            {optimizing ? 'Applicazione rapida...' : `Applica rapido solo Sicuri (${lowRiskCount})`}
          </button>
        </div>
      </div>

      {/* Inline Dry Run Diff Preview Card (shown only in Dry Run Mode) */}
      {dryRunPreview && (
        <div
          data-testid="dry-run-preview-panel"
          className="rounded-2xl border border-amber-400/45 bg-amber-950/20 p-5 flex flex-col gap-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-amber-300">
                Modalità Dry Run · Zero Modifiche Applicate
              </p>
              <h2 className="text-base font-bold text-white mt-0.5">{dryRunPreview.label}</h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const previewIds = new Set(dryRunPreview.tweaks.map((t) => t.id));
                  const catalogItems = TWEAK_CATALOG.filter((t) => previewIds.has(t.id));
                  const ps1 = generatePowerShellApplyScript(
                    catalogItems,
                    dryRunPreview.label,
                    { dryRun: true }
                  );
                  const blob = new Blob([ps1], { type: 'text/plain;charset=utf-8' });
                  const url = URL.createObjectURL(blob);
                  const link = document.createElement('a');
                  link.href = url;
                  link.download = `zeus-v1-dryrun-${catalogItems.length}.ps1`;
                  document.body.appendChild(link);
                  link.click();
                  document.body.removeChild(link);
                  URL.revokeObjectURL(url);
                }}
                className="btn-ghost px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-amber-300" />
                Esporta Dry Run .ps1
              </button>
              <button
                type="button"
                onClick={onDismissDryRunPreview}
                className="btn-ghost px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
              >
                Chiudi
              </button>
            </div>
          </div>

          <div className="rounded-lg bg-[#0a0a0a] border border-white/[0.08] px-3 py-2 font-mono text-[11px] text-amber-200">
            [Step 0] Checkpoint-Computer -Description &apos;Zeus v1 Pre-Apply&apos; -RestorePointType &apos;MODIFY_SETTINGS&apos; -ErrorAction Stop
          </div>

          <div className="max-h-60 overflow-auto rounded-xl border border-white/[0.07] divide-y divide-white/[0.05] bg-[#0a0a0a]/85">
            {dryRunPreview.tweaks.map((item, idx) => (
              <div key={item.id} className="px-3 py-2 text-[11px] flex flex-col gap-0.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-white">
                    [{idx + 1}/{dryRunPreview.tweaks.length}] {item.title}
                  </span>
                  <span className="font-mono text-amber-300">
                    {item.defaultValue} → {item.targetValue}
                  </span>
                </div>
                <p className="font-mono text-[10px] text-[#a3a3a3] break-all">
                  apply: {item.registryOrCommand}
                </p>
                <p className="font-mono text-[10px] text-emerald-400/85 break-all">
                  restore: {item.restoreCommand}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Top Row: Optimization Score (0-100) + Live Telemetry Strip */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* 0-100 Score Card */}
        <div className="xl:col-span-4 cockpit-card-violet rounded-2xl p-5 flex items-center gap-5">
          <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
            <svg className="w-24 h-24 -rotate-90" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r="42"
                fill="none"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="8"
              />
              <circle
                cx="50"
                cy="50"
                r="42"
                fill="none"
                stroke="#ffffff"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={scoreCircumference}
                strokeDashoffset={scoreStrokeOffset}
                className="transition-all duration-500"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span
                data-testid="optimization-score-value"
                className="text-2xl font-extrabold font-mono text-white"
              >
                {score}
              </span>
              <span className="text-[10px] uppercase tracking-wider text-[#e5e5e5]">/ 100</span>
            </div>
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-white">
              <Sparkles className="w-3.5 h-3.5 text-[#e5e5e5]" />
              Punteggio Sistema
            </div>
            <p className="text-xs text-[#a3a3a3]">
              <span className="font-mono font-bold text-white">{appliedTweakIds.length}</span> su{' '}
              <span className="font-mono">{tweaks.length}</span> tweak attivi ({activeLowRiskCount}/
              {lowRiskCount} sicuri Rischio Basso).
            </p>
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-300 pt-0.5">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {lastSnapshotHash
                  ? `Backup JSON: ${lastSnapshotHash.slice(0, 12)}...`
                  : 'Backup JSON + Punto di Ripristino pronti'}
              </span>
            </div>
            {lastRestorePointStatus && (
              <p className="text-[10px] font-mono text-[#a3a3a3] truncate">
                {lastRestorePointStatus}
              </p>
            )}
          </div>
        </div>

        {/* Live Telemetry Tiles */}
        <div className="xl:col-span-8 grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="cockpit-card rounded-xl p-3.5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-[11px] text-[#a3a3a3]">
              <span>CPU Live</span>
              <Cpu className="w-3.5 h-3.5 text-[#e5e5e5]" />
            </div>
            <div className="mt-2">
              <p className="text-lg font-extrabold font-mono text-white">
                {sysTel ? `${sysTel.cpuUsagePct}%` : '—'}
              </p>
              <p className="text-[10px] text-[#737373] truncate">
                {sysTel ? `${sysTel.logicalThreads} thread · ${sysTel.platform}` : 'Rilevamento...'}
              </p>
            </div>
          </div>

          <div className="cockpit-card rounded-xl p-3.5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-[11px] text-[#a3a3a3]">
              <span>RAM Utilizzata</span>
              <HardDrive className="w-3.5 h-3.5 text-[#e5e5e5]" />
            </div>
            <div className="mt-2">
              <p className="text-lg font-extrabold font-mono text-white">
                {sysTel ? `${sysTel.ramUsedGb} / ${sysTel.ramTotalGb} GB` : '—'}
              </p>
              <p className="text-[10px] text-[#737373] font-mono">
                {sysTel ? `${sysTel.ramUsedPct}% allocata` : 'In lettura'}
              </p>
            </div>
          </div>

          <div className="cockpit-card rounded-xl p-3.5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-[11px] text-[#a3a3a3]">
              <span>Frametime & FPS UI</span>
              <Activity className="w-3.5 h-3.5 text-[#e5e5e5]" />
            </div>
            <div className="mt-2">
              <p className="text-lg font-extrabold font-mono text-white">
                {liveFrametimeMs !== null ? `${liveFrametimeMs} ms` : '—'}
              </p>
              <p className="text-[10px] text-emerald-300 font-mono">
                {liveFps !== null ? `${liveFps} FPS Browser Loop` : 'Calibrazione rAF...'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateModule('ping')}
            data-testid="dashboard-ping-tile"
            className="cockpit-card hover:border-[#ffffff]/50 rounded-xl p-3.5 flex flex-col justify-between text-left transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-[11px] text-[#a3a3a3] w-full">
              <span>Ping Fortnite EU</span>
              <Network className="w-3.5 h-3.5 text-[#e5e5e5]" />
            </div>
            <div className="mt-2">
              <p className="text-lg font-extrabold font-mono text-white">
                {pingMs !== null ? `${pingMs} ms` : '— (Test Ping)'}
              </p>
              <p className="text-[10px] text-[#a3a3a3] font-mono">
                {jitterMs !== null ? `Jitter ${jitterMs} ms · Apri Ping →` : 'Clicca per Test Ping & DNS →'}
              </p>
            </div>
          </button>

          <div className="cockpit-card rounded-xl p-3.5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-[11px] text-[#a3a3a3]">
              <span>Temperature CPU / GPU</span>
              <Thermometer className="w-3.5 h-3.5 text-[#e5e5e5]" />
            </div>
            <div className="mt-2">
              <p className="text-sm font-bold font-mono text-white">
                {sysTel?.cpuTempC !== null && sysTel?.cpuTempC !== undefined
                  ? `${sysTel.cpuTempC}°C / ${sysTel.gpuTempC ?? '—'}°C`
                  : '— (Solo App Desktop)'}
              </p>
              <p className="text-[10px] text-[#737373]">
                Soglia consigliata &lt; 82°C (WMI / NVML)
              </p>
            </div>
          </div>

          <div className="cockpit-card rounded-xl p-3.5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-[11px] text-[#a3a3a3]">
              <span>GPU &amp; Input Live</span>
              <Monitor className="w-3.5 h-3.5 text-[#e5e5e5]" />
            </div>
            <div className="mt-2">
              <p className="text-sm font-bold font-mono text-white">
                {sysTel?.gpuUsagePct !== null && sysTel?.gpuUsagePct !== undefined
                  ? `${sysTel.gpuUsagePct}% Load`
                  : '— (NVML Desktop)'}
              </p>
              <p className="text-[10px] text-[#e5e5e5]">
                KPS {kps} · CPS {cps} · {mouseReportsPerSec > 0 ? `${mouseReportsPerSec} Hz` : 'Muovi il mouse'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Upgraded Vibrant 3D Keyboard & Mouse Stage */}
      <Peripheral3DStage
        pressedKeys={pressedKeys}
        recentKeys={recentKeys}
        mouseButtons={mouseButtons}
        mouseVector={mouseVector}
        glowHex={glowHex}
        glowIntensity={glowIntensity}
        onGlowHexChange={onGlowHexChange}
        onGlowIntensityChange={onGlowIntensityChange}
      />

      {/* Quick Module Launchers */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { id: 'kbm_delay', title: 'Delay Mouse & Tastiera', sub: 'Repeat ms · Queue · Debounce' },
          { id: 'kbm', title: 'Zero Delay KBM', sub: `Polling ${mouseReportsPerSec} Hz · NKRO ${rolloverPeak}` },
          { id: 'cpu', title: 'CPU CPU', sub: `${tweaks.filter((t) => t.moduleId === 'cpu').length} Tweak P-Core / VBS / Power` },
          { id: 'gpu', title: 'GPU Tuning', sub: `${tweaks.filter((t) => t.moduleId === 'gpu').length} Tweak HAGS · MPO · Preempt` },
          { id: 'timer', title: 'Timer & Latenza', sub: `${tweaks.filter((t) => t.moduleId === 'timer').length} Tweak 0.5ms · HPET · TSC` },
          { id: 'ping', title: 'Ping Reducer', sub: `${tweaks.filter((t) => t.moduleId === 'ping').length} Tweak Nagle · QoS · Test EU` },
          { id: 'process', title: 'Process Reducer', sub: `${tweaks.filter((t) => t.moduleId === 'process').length} Tweak + ${GAME_SESSION_APPS.length} App` },
          { id: 'catalog', title: `Catalogo (${tweaks.length})`, sub: 'Audit · Diff · .ps1 Export' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigateModule(item.id)}
            className="cockpit-card hover:border-[#ffffff]/50 rounded-xl p-3 text-left transition-colors cursor-pointer"
          >
            <p className="text-xs font-bold text-white">{item.title}</p>
            <p className="text-[11px] text-[#a3a3a3] mt-0.5 truncate">{item.sub}</p>
          </button>
        ))}
      </div>
    </div>
  );
};
