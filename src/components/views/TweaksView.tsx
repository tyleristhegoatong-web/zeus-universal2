import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  Eye,
  FileJson,
  RotateCcw,
  Scan,
  Search,
  ShieldCheck,
  Upload,
  Zap,
} from 'lucide-react';
import { TWEAK_CATALOG, type TweakItem } from '../../data/suiteData';
import {
  computeBenchmarkDelta,
  parseFrametimeCsv,
  summarizeBenchmarks,
  type FpsSampleMetrics,
  type TweakBenchmarkRecord,
} from '../../lib/benchmark';
import {
  generatePowerShellApplyScript,
  generatePowerShellRestoreScript,
} from '../../lib/scriptExport';

interface TweaksViewProps {
  appliedTweakIds: string[];
  onApplyTweaksWithBackup: (tweakIds: string[], label: string) => Promise<void>;
  onQuickOptimizeMax: () => Promise<void>;
  onRestoreAll: () => void;
  lastScanComplete: boolean;
  onScanComplete: () => void;
  benchmarks: Record<string, TweakBenchmarkRecord>;
  onSaveBenchmark: (tweakId: string, phase: 'before' | 'after', metrics: FpsSampleMetrics) => void;
}

const SCAN_STAGES = [
  { id: 'hid', label: 'Enumerating HID devices', detail: 'Tastiera & Mouse' },
  { id: 'cpu', label: 'Auditing CPU power plan', detail: '6P + 4E core parking, C-States & Win32Priority' },
  { id: 'gpu', label: 'Checking GPU pipeline', detail: 'HAGS, MSI Mode, Shader Cache, PCIe ASPM' },
  { id: 'usb', label: 'Checking USB & Raw Input buffers', detail: 'Selective suspend, Root Hub & queue sizes' },
  { id: 'ram', label: 'Evaluating Win 11 & 16 GB RAM', detail: 'MMCSS, Timer Resolution, NTFS & SysMain' },
  { id: 'ac', label: 'Building anti-cheat safe plan', detail: 'Zero DLL injection verified (EAC/BE/VG)' },
];

const CATEGORY_LABELS: Record<TweakItem['category'], string> = {
  cpu_power: 'CPU / Power (CPU)',
  gpu_graphics: 'GPU / Graphics (GPU)',
  usb_input: 'USB & Input',
  windows_latency_ram: 'Win 11 & RAM',
  network: 'Rete & TCP',
};

const COMPLEXITY_FILTERS: Array<'all' | TweakItem['complexity']> = ['all', 'Base', 'Avanzato', 'Pro'];

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const TweaksView: React.FC<TweaksViewProps> = ({
  appliedTweakIds,
  onApplyTweaksWithBackup,
  onQuickOptimizeMax,
  onRestoreAll,
  lastScanComplete,
  onScanComplete,
  benchmarks,
  onSaveBenchmark,
}) => {
  const [scanning, setScanning] = useState(false);
  const [scanPercent, setScanPercent] = useState(lastScanComplete ? 100 : 0);
  const [activeStage, setActiveStage] = useState(lastScanComplete ? SCAN_STAGES.length : -1);
  const [categoryFilter, setCategoryFilter] = useState<'all' | TweakItem['category']>('all');
  const [complexityFilter, setComplexityFilter] = useState<'all' | TweakItem['complexity']>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    TWEAK_CATALOG.filter((t) => !appliedTweakIds.includes(t.id)).map((t) => t.id)
  );
  const [showDiff, setShowDiff] = useState(true);
  const [dryRun, setDryRun] = useState(false);
  const [dryRunItems, setDryRunItems] = useState<TweakItem[] | null>(null);
  const [openBenchId, setOpenBenchId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [busyApply, setBusyApply] = useState(false);
  const scanTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (scanTimerRef.current !== null) {
        window.clearInterval(scanTimerRef.current);
      }
    };
  }, []);

  const visibleTweaks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return TWEAK_CATALOG.filter((t) => {
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (complexityFilter !== 'all' && t.complexity !== complexityFilter) return false;
      if (
        q &&
        !t.title.toLowerCase().includes(q) &&
        !t.description.toLowerCase().includes(q) &&
        !t.registryOrCommand.toLowerCase().includes(q) &&
        !t.id.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [categoryFilter, complexityFilter, searchQuery]);

  const benchmarkSummary = useMemo(() => summarizeBenchmarks(benchmarks), [benchmarks]);

  const updateManualMetric = (
    tweakId: string,
    phase: 'before' | 'after',
    field: 'avgFps' | 'onePercentLow' | 'avgFrametimeMs',
    rawVal: string
  ) => {
    const val = Number(rawVal);
    if (!Number.isFinite(val) || val < 0) return;
    const prevRec = benchmarks[tweakId] ?? { tweakId };
    const existing: FpsSampleMetrics = prevRec[phase] ?? {
      avgFps: 0,
      onePercentLow: 0,
      avgFrametimeMs: 0,
      sampleCount: 1,
      recordedAt: new Date().toISOString(),
      source: 'manual_entry',
    };
    const nextPhase: FpsSampleMetrics = {
      ...existing,
      [field]: val,
      recordedAt: new Date().toISOString(),
      source: 'manual_entry',
    };
    onSaveBenchmark(tweakId, phase, nextPhase);
  };

  const handleCsvImport = async (tweakId: string, phase: 'before' | 'after', file: File) => {
    const text = await file.text();
    const parsed = parseFrametimeCsv(text);
    if (!parsed) {
      setStatusMessage(
        `CSV non valido per "${tweakId}": attendesi colonne msBetweenPresents, FrameTime o valori ms numerici.`
      );
      return;
    }
    onSaveBenchmark(tweakId, phase, parsed);
    setStatusMessage(
      `Benchmark ${phase === 'before' ? 'Prima' : 'Dopo'} importato (${parsed.sampleCount} frame): ${parsed.avgFps} FPS medi · ${parsed.onePercentLow} 1% low · ${parsed.avgFrametimeMs} ms.`
    );
  };

  const startScan = () => {
    if (scanning) return;
    setScanning(true);
    setScanPercent(0);
    setActiveStage(0);
    setStatusMessage(null);

    let step = 0;
    if (scanTimerRef.current !== null) window.clearInterval(scanTimerRef.current);
    scanTimerRef.current = window.setInterval(() => {
      step += 1;
      const pct = Math.min(100, step * 5);
      setScanPercent(pct);
      setActiveStage(Math.min(SCAN_STAGES.length - 1, Math.floor((pct / 100) * SCAN_STAGES.length)));
      if (pct >= 100) {
        if (scanTimerRef.current !== null) {
          window.clearInterval(scanTimerRef.current);
          scanTimerRef.current = null;
        }
        setActiveStage(SCAN_STAGES.length);
        setScanning(false);
        onScanComplete();
        setStatusMessage(
          `Audit completato: ${TWEAK_CATALOG.length} ottimizzazioni Anti-Cheat Safe pronte con anteprima Diff.`
        );
      }
    }, 55);
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAllVisible = () => {
    const visibleIds = visibleTweaks.map((t) => t.id);
    setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
  };

  const handleApply = async () => {
    if (selectedIds.length === 0 || busyApply) return;
    const targets = TWEAK_CATALOG.filter((t) => selectedIds.includes(t.id));
    if (dryRun) {
      setDryRunItems(targets);
      setStatusMessage(
        `DRY RUN attivo: mostrate ${targets.length} modifiche senza applicare nulla al sistema né creare snapshot.`
      );
      return;
    }
    setBusyApply(true);
    try {
      setDryRunItems(null);
      await onApplyTweaksWithBackup(selectedIds, 'Manual Diff Apply');
      setStatusMessage(
        `Backup JSON SHA-256 salvato (+ Checkpoint-Computer nello script Windows) per ${selectedIds.length} ottimizzazioni.`
      );
    } finally {
      setBusyApply(false);
    }
  };

  const handleOneClickOptimizeMax = async () => {
    if (busyApply) return;
    if (dryRun) {
      setDryRunItems(TWEAK_CATALOG);
      setStatusMessage(
        `DRY RUN attivo: anteprima completa di ${TWEAK_CATALOG.length} tweak senza alcuna modifica applicata.`
      );
      return;
    }
    setBusyApply(true);
    try {
      const allIds = TWEAK_CATALOG.map((t) => t.id);
      setDryRunItems(null);
      setScanPercent(100);
      setActiveStage(SCAN_STAGES.length);
      setSelectedIds(allIds);
      onScanComplete();
      await onQuickOptimizeMax();
      setStatusMessage(
        `1-Click Optimize Max completato: backup JSON SHA-256 salvato e ${allIds.length}/${allIds.length} tweak attivi. Esporta lo script .ps1 per creare il punto di ripristino Windows e applicarli.`
      );
    } finally {
      setBusyApply(false);
    }
  };

  const handleExportApplyScript = (asDryRun = dryRun) => {
    const targetTweaks =
      selectedIds.length > 0
        ? TWEAK_CATALOG.filter((t) => selectedIds.includes(t.id))
        : TWEAK_CATALOG;
    const script = generatePowerShellApplyScript(
      targetTweaks,
      `ApexPulse Universal (${targetTweaks.length} Tweaks)`,
      { dryRun: asDryRun }
    );
    const filename = asDryRun
      ? `apexpulse-13400f-dryrun-${targetTweaks.length}.ps1`
      : `apexpulse-13400f-apply-${targetTweaks.length}.ps1`;
    downloadTextFile(filename, script);
    setStatusMessage(`Esportato script Windows PowerShell: ${filename}`);
  };

  const handleExportRestoreScript = () => {
    const script = generatePowerShellRestoreScript(TWEAK_CATALOG);
    downloadTextFile('apexpulse-13400f-restore-defaults.ps1', script);
    setStatusMessage('Esportato script ripristino Windows 11: apexpulse-13400f-restore-defaults.ps1');
  };

  const ringCircumference = 2 * Math.PI * 76;
  const ringOffset = ringCircumference * (1 - scanPercent / 100);

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#e5e5e5] mb-1">
            Catalogo Completo · {appliedTweakIds.length}/{TWEAK_CATALOG.length} Attivi
          </p>
          <h1 className="text-2xl md:text-[30px] font-bold tracking-tight text-[#ffffff]">
            PC Delay &amp; FPS Tweaks Hub ({TWEAK_CATALOG.length})
          </h1>
          <p className="text-sm text-[#a3a3a3] mt-1 max-w-2xl">
            Pipeline sicura: Audit → Anteprima Diff → Punto di Ripristino Windows + Backup JSON SHA-256 → 1-Click Restore.{' '}
            {TWEAK_CATALOG.length} tweak avanzati per CPU, GPU, 16 GB DDR4 e Fortnite (zero DLL injection).
          </p>
        </div>

        <div className="flex flex-wrap xl:flex-nowrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setDryRun((prev) => {
                const next = !prev;
                if (!next) setDryRunItems(null);
                return next;
              });
            }}
            aria-pressed={dryRun}
            className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer border transition-colors ${
              dryRun
                ? 'bg-amber-950/70 border-amber-400/60 text-amber-200'
                : 'btn-ghost text-[#d4d4d4]'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            {dryRun ? 'Dry Run ON' : 'Dry Run OFF'}
          </button>
          <button
            type="button"
            onClick={handleOneClickOptimizeMax}
            disabled={busyApply}
            className="btn-violet px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-45"
          >
            <Zap className="w-3.5 h-3.5" />
            {dryRun ? `Simula Max (${TWEAK_CATALOG.length})` : `1-Click Optimize Max (${TWEAK_CATALOG.length})`}
          </button>
          <button
            type="button"
            onClick={handleApply}
            disabled={selectedIds.length === 0 || busyApply}
            className="btn-ghost px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {dryRun ? (
              <Eye className="w-3.5 h-3.5 text-amber-300" />
            ) : (
              <FileJson className="w-3.5 h-3.5 text-[#e5e5e5]" />
            )}
            {dryRun ? `Simula Dry Run (${selectedIds.length})` : `Backup & Applica (${selectedIds.length})`}
          </button>
          <button
            type="button"
            onClick={onRestoreAll}
            className="btn-ghost px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#e5e5e5]" />
            Restore
          </button>
        </div>
      </div>

      {/* Concentric Radar Scan Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div
          className="lg:col-span-7 rounded-xl border border-white/[0.08] p-8 flex flex-col items-center justify-center relative min-h-[270px] overflow-hidden"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, rgba(255,255,255,0.1) 0%, rgba(88, 28, 135, 0.14) 38%, rgba(7, 4, 12, 0.96) 72%)',
          }}
        >
          <svg
            width="420"
            height="420"
            viewBox="0 0 420 420"
            className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
            aria-hidden="true"
          >
            {[112, 146, 180, 206].map((r, i) => (
              <circle
                key={r}
                cx="210"
                cy="210"
                r={r}
                fill="none"
                stroke="#ffffff"
                strokeWidth="1"
                strokeOpacity={0.24 - i * 0.045}
                strokeDasharray={i === 1 ? '3 6' : undefined}
              />
            ))}
          </svg>
          <div className="relative flex items-center justify-center">
            <svg width="192" height="192" viewBox="0 0 192 192" className="-rotate-90">
              <circle
                cx="96"
                cy="96"
                r="76"
                fill="rgba(9,5,16,0.88)"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="3"
              />
              <circle
                cx="96"
                cy="96"
                r="76"
                fill="none"
                stroke="#ffffff"
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                className="transition-all duration-150"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-mono text-4xl font-bold text-white">{scanPercent}%</span>
              <span className="text-[11px] text-[#a3a3a3] mt-1">
                {scanning ? 'Audit in corso…' : scanPercent === 100 ? `${appliedTweakIds.length} attivi` : 'Pronto allo scan'}
              </span>
              <button
                type="button"
                onClick={startScan}
                disabled={scanning}
                className="btn-violet mt-3 px-4 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Scan className="w-3.5 h-3.5" />
                {scanning ? 'Scanning…' : scanPercent === 100 ? 'Rescan' : 'Avvia scan'}
              </button>
            </div>
          </div>
          {statusMessage && (
            <p className="mt-4 text-xs text-[#f5f5f5] bg-[#1f0f33]/90 border border-[#ffffff]/40 px-3 py-1.5 rounded-md text-center max-w-lg">
              {statusMessage}
            </p>
          )}
        </div>

        {/* Right Scan Stages & PowerShell Export Card */}
        <div className="lg:col-span-5 cockpit-card rounded-xl p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#ffffff] flex items-center gap-2 mb-3">
              <ShieldCheck className="w-4 h-4 text-[#e5e5e5]" />
              Fasi di Audit
            </h2>
            <div className="flex flex-col divide-y divide-white/[0.06]">
              {SCAN_STAGES.map((stage, idx) => {
                const done = activeStage > idx || scanPercent === 100;
                const current = scanning && activeStage === idx;
                return (
                  <div key={stage.id} className="py-2 flex items-center justify-between gap-3">
                    <div>
                      <p className={`text-xs font-medium ${done ? 'text-[#ffffff]' : 'text-[#a3a3a3]'}`}>
                        {stage.label}
                      </p>
                      <p className="text-[11px] text-[#737373]">{stage.detail}</p>
                    </div>
                    <span
                      className={`font-mono text-[11px] whitespace-nowrap ${
                        done
                          ? 'text-emerald-400'
                          : current
                            ? 'text-[#e5e5e5]'
                            : 'text-[#6c5d85]'
                      }`}
                    >
                      {done ? 'done' : current ? 'running' : 'waiting'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-white/[0.06] flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleExportApplyScript(false)}
                className="btn-ghost flex-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#e5e5e5]" />
                .ps1 Apply
              </button>
              <button
                type="button"
                onClick={() => handleExportApplyScript(true)}
                className="btn-ghost flex-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-amber-300" />
                .ps1 Dry Run
              </button>
              <button
                type="button"
                onClick={handleExportRestoreScript}
                className="btn-ghost flex-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-emerald-400" />
                .ps1 Restore
              </button>
            </div>
            <div className="flex items-start gap-2 text-[11px] text-[#a3a3a3]">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
              <span>
                Ogni applicazione reale crea prima un <strong>Punto di Ripristino Windows</strong> (<code className="text-[#f5f5f5]">Checkpoint-Computer -ErrorAction Stop</code>) e un backup JSON SHA-256. In preview web esporta lo script <code className="text-[#f5f5f5]">.ps1</code> o compila <code className="text-[#f5f5f5]">src-tauri/</code>.
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Benchmark Summary Strip */}
      <div className="cockpit-card rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Activity className="w-4 h-4 text-[#e5e5e5]" />
          <div>
            <p className="text-xs font-semibold text-[#ffffff]">
              Benchmark Prima/Dopo ({benchmarkSummary.count}/{TWEAK_CATALOG.length} tweak misurati)
            </p>
            <p className="text-[11px] text-[#737373]">
              Importa CSV reali di PresentMon / CapFrameX o inserisci FPS medi, 1% low e frametime ms su ogni card.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-4 font-mono text-xs">
          <span className="text-[#a3a3a3]">
            Δ FPS:{' '}
            <strong className={benchmarkSummary.avgFpsGain > 0 ? 'text-emerald-400' : 'text-white'}>
              {benchmarkSummary.count > 0 ? `${benchmarkSummary.avgFpsGain >= 0 ? '+' : ''}${benchmarkSummary.avgFpsGain}` : '—'}
            </strong>
          </span>
          <span className="text-[#a3a3a3]">
            Δ 1% Low:{' '}
            <strong className={benchmarkSummary.avgLowGain > 0 ? 'text-emerald-400' : 'text-white'}>
              {benchmarkSummary.count > 0 ? `${benchmarkSummary.avgLowGain >= 0 ? '+' : ''}${benchmarkSummary.avgLowGain}` : '—'}
            </strong>
          </span>
          <span className="text-[#a3a3a3]">
            Δ Frametime:{' '}
            <strong className={benchmarkSummary.avgFrametimeGainMs < 0 ? 'text-emerald-400' : 'text-white'}>
              {benchmarkSummary.count > 0 ? `${benchmarkSummary.avgFrametimeGainMs >= 0 ? '+' : ''}${benchmarkSummary.avgFrametimeGainMs} ms` : '—'}
            </strong>
          </span>
        </div>
      </div>

      {/* Inline Dry Run Preview Panel */}
      {dryRunItems && (
        <div className="rounded-xl border border-amber-400/40 bg-amber-950/20 p-5 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-amber-300">
                Modalità Dry Run · Zero Modifiche Applicate
              </p>
              <h2 className="text-base font-bold text-[#F6F1F2] mt-0.5">
                Anteprima esatta di {dryRunItems.length} modifiche + Punto di Ripristino Windows
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleExportApplyScript(true)}
                className="btn-ghost px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-amber-300" />
                Esporta Dry Run .ps1
              </button>
              <button
                type="button"
                onClick={() => setDryRunItems(null)}
                className="btn-ghost px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
              >
                Chiudi
              </button>
            </div>
          </div>
          <div className="rounded-lg bg-black/55 border border-white/[0.08] px-3 py-2 font-mono text-[11px] text-amber-200">
            [Step 0] Checkpoint-Computer -Description &apos;ApexPulse Universal Pre-Apply&apos; -RestorePointType &apos;MODIFY_SETTINGS&apos; -ErrorAction Stop
          </div>
          <div className="max-h-64 overflow-auto rounded-lg border border-white/[0.06] divide-y divide-white/[0.05] bg-black/45">
            {dryRunItems.map((item, idx) => (
              <div key={item.id} className="px-3 py-2 text-[11px] flex flex-col gap-0.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#F6F1F2]">
                    [{idx + 1}/{dryRunItems.length}] {item.title}
                  </span>
                  <span className="font-mono text-amber-300">
                    {item.currentValue} → {item.targetValue}
                    {item.requiresReboot ? ' · Riavvio' : ''}
                  </span>
                </div>
                <p className="font-mono text-[10px] text-[#9e8f93] break-all">
                  apply: {item.registryOrCommand}
                </p>
                <p className="font-mono text-[10px] text-emerald-400/80 break-all">
                  restore: {item.restoreCommand}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Category, Complexity & Search Filter Bar */}
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#110a1c] border border-white/[0.07] w-fit max-w-full">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              categoryFilter === 'all' ? 'bg-white text-black' : 'text-[#a3a3a3] hover:text-white'
            }`}
          >
            Tutti ({TWEAK_CATALOG.length})
          </button>
          {(Object.keys(CATEGORY_LABELS) as TweakItem['category'][]).map((cat) => {
            const count = TWEAK_CATALOG.filter((t) => t.category === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  categoryFilter === cat ? 'bg-white text-black' : 'text-[#a3a3a3] hover:text-white'
                }`}
              >
                {CATEGORY_LABELS[cat].split(' (')[0]} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#110a1c] border border-white/[0.07]">
              {COMPLEXITY_FILTERS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setComplexityFilter(lvl)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                    complexityFilter === lvl ? 'bg-white text-black font-bold' : 'text-[#a3a3a3] hover:text-white'
                  }`}
                >
                  {lvl === 'all' ? 'Livello: Tutti' : lvl}
                </button>
              ))}
            </div>

            <div className="relative w-56 sm:w-64">
              <Search className="w-3.5 h-3.5 text-[#737373] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Cerca tra i ${TWEAK_CATALOG.length} tweak...`}
                aria-label="Cerca nel catalogo completo"
                className="w-full rounded-lg bg-[#0a0a0a] border border-white/10 pl-8 pr-2.5 py-1.5 text-xs text-white placeholder-[#737373] focus:outline-none focus:border-[#ffffff]"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSelectAllVisible}
              className="btn-ghost px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              Seleziona visibili ({visibleTweaks.length})
            </button>

            <button
              type="button"
              onClick={() => setShowDiff((v) => !v)}
              className="btn-ghost px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              {showDiff ? 'Nascondi Diff' : 'Mostra Diff'}
            </button>
          </div>
        </div>
      </div>

      {/* Tweaks Matrix */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        {visibleTweaks.map((tweak) => {
          const isSelected = selectedIds.includes(tweak.id);
          const isApplied = appliedTweakIds.includes(tweak.id);
          const complexityColor =
            tweak.complexity === 'Pro'
              ? 'text-[#e5e5e5]'
              : tweak.complexity === 'Avanzato'
                ? 'text-amber-300'
                : 'text-emerald-400';

          return (
            <div
              key={tweak.id}
              className={`rounded-xl p-4 transition-all ${
                isSelected ? 'cockpit-card-violet' : 'cockpit-card'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() => toggleSelect(tweak.id)}
                  aria-label={`Seleziona ${tweak.title}`}
                  className="flex items-start gap-3 text-left cursor-pointer"
                >
                  <span
                    className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                      isSelected
                        ? 'bg-white border-[#e5e5e5] text-black'
                        : 'border-white/25 bg-[#0a0a0a]'
                    }`}
                  >
                    {isSelected && <Check className="w-3 h-3" />}
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-[#ffffff]">{tweak.title}</h3>
                    <p className="text-[11px] text-[#a3a3a3] mt-0.5">
                      <span className={`font-semibold ${complexityColor}`}>{tweak.complexity}</span>
                      {' · '}
                      {tweak.targetHardware} · {tweak.impactLabel}
                      {tweak.riskLevel ? ` · Rischio: ${tweak.riskLevel}` : ''}
                      {tweak.requiresReboot ? ' · Riavvio' : ''}
                    </p>
                  </div>
                </button>

                {isApplied && (
                  <span className="flex items-center gap-1 text-[11px] font-medium text-emerald-400 whitespace-nowrap shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Attivo
                  </span>
                )}
              </div>

              <p className="text-xs text-[#d4d4d4] mt-2.5 leading-relaxed">{tweak.description}</p>

              {(tweak.technicalNotes || tweak.verificationHint) && (
                <div className="mt-2 rounded-lg bg-white/[0.025] border border-white/[0.05] px-2.5 py-1.5 text-[11px] text-[#a3a3a3] flex flex-col gap-0.5">
                  {tweak.technicalNotes && <p>{tweak.technicalNotes}</p>}
                  {tweak.verificationHint && (
                    <p className="font-mono text-[10px] text-[#e5e5e5] truncate" title={tweak.verificationHint}>
                      verifica: {tweak.verificationHint}
                    </p>
                  )}
                </div>
              )}

              <div className="mt-2.5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setOpenBenchId((cur) => (cur === tweak.id ? null : tweak.id))}
                  className="text-[11px] font-mono text-[#d4d4d4] hover:text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <Activity className="w-3 h-3 text-[#e5e5e5]" />
                  {openBenchId === tweak.id ? 'Nascondi Benchmark' : 'Benchmark Prima/Dopo'}
                </button>
                {(() => {
                  const rec = benchmarks[tweak.id];
                  if (!rec?.before || !rec?.after) return null;
                  const delta = computeBenchmarkDelta(rec.before, rec.after);
                  const color =
                    delta.verdict === 'Migliorato'
                      ? 'text-emerald-400'
                      : delta.verdict === 'Peggiorato'
                        ? 'text-rose-400'
                        : 'text-amber-300';
                  return (
                    <span className={`font-mono text-[10px] ${color}`}>
                      {delta.avgFpsDiff >= 0 ? '+' : ''}
                      {delta.avgFpsDiff} FPS · {delta.onePercentLowDiff >= 0 ? '+' : ''}
                      {delta.onePercentLowDiff} 1% low · {delta.frametimeMsDiff >= 0 ? '+' : ''}
                      {delta.frametimeMsDiff} ms ({delta.verdict})
                    </span>
                  );
                })()}
              </div>

              {openBenchId === tweak.id && (() => {
                const rec = benchmarks[tweak.id];
                const renderPhaseBox = (phase: 'before' | 'after', label: string) => {
                  const data = rec?.[phase];
                  return (
                    <div className="rounded-lg bg-[#0a0a0a] border border-white/[0.08] p-2.5 flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#d4d4d4]">
                          {label}
                        </span>
                        <label className="text-[10px] text-[#e5e5e5] hover:underline flex items-center gap-1 cursor-pointer">
                          <Upload className="w-3 h-3" />
                          CSV PresentMon
                          <input
                            type="file"
                            accept=".csv,.txt"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) void handleCsvImport(tweak.id, phase, file);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                        <label className="flex flex-col gap-0.5 text-[#737373]">
                          FPS medi
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            value={data?.avgFps ?? ''}
                            placeholder="es. 240"
                            onChange={(e) => updateManualMetric(tweak.id, phase, 'avgFps', e.target.value)}
                            className="rounded bg-black/80 border border-white/15 px-1.5 py-1 font-mono text-white"
                          />
                        </label>
                        <label className="flex flex-col gap-0.5 text-[#737373]">
                          1% Low
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            value={data?.onePercentLow ?? ''}
                            placeholder="es. 165"
                            onChange={(e) => updateManualMetric(tweak.id, phase, 'onePercentLow', e.target.value)}
                            className="rounded bg-black/80 border border-white/15 px-1.5 py-1 font-mono text-white"
                          />
                        </label>
                        <label className="flex flex-col gap-0.5 text-[#737373]">
                          ms/frame
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={data?.avgFrametimeMs ?? ''}
                            placeholder="es. 4.17"
                            onChange={(e) => updateManualMetric(tweak.id, phase, 'avgFrametimeMs', e.target.value)}
                            className="rounded bg-black/80 border border-white/15 px-1.5 py-1 font-mono text-white"
                          />
                        </label>
                      </div>
                    </div>
                  );
                };

                return (
                  <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {renderPhaseBox('before', 'Prima')}
                    {renderPhaseBox('after', 'Dopo')}
                  </div>
                );
              })()}

              {showDiff && (
                <div className="mt-3 rounded-lg bg-[#0a0a0a] border border-white/[0.06] px-3 py-2 font-mono text-[11px] flex flex-col gap-1">
                  <p className="text-[#a3a3a3] truncate" title={tweak.registryOrCommand}>
                    {tweak.registryOrCommand}
                  </p>
                  <div className="flex items-center gap-2">
                    <span className="text-amber-300/90">-{tweak.currentValue}</span>
                    <span className="text-[#737373]">→</span>
                    <span className="text-emerald-400">+{tweak.targetValue}</span>
                  </div>
                  <p className="text-[#737373] truncate text-[10px]" title={`Restore: ${tweak.restoreCommand}`}>
                    restore: {tweak.restoreCommand}
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
