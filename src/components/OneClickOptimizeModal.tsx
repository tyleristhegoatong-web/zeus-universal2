import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  Loader2,
  Power,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import type { ModuleTweakDef } from '../data/tweakModules';
import { TWEAK_CATALOG } from '../data/suiteData';
import { generatePowerShellApplyScript } from '../lib/scriptExport';
import {
  buildOneClickSummary,
  OPTIMIZE_LEVEL_META,
  summarizeRunLog,
  type OneClickLogEntry,
  type OptimizeLevel,
} from '../lib/oneClick';
import {
  invokeRebootWindows,
  invokeTweaksBatch,
  isTauriDesktop,
  listenTauriEvent,
  ONECLICK_PROGRESS_EVENT,
  type BatchProgressEvent,
} from '../lib/tauriInvoke';

interface OneClickOptimizeModalProps {
  isOpen: boolean;
  scopeLabel: string;
  tweaks: ModuleTweakDef[];
  appliedTweakIds: string[];
  initialLevel: OptimizeLevel;
  dryRunMode: boolean;
  onClose: () => void;
  onCreatePreRunSnapshot: (
    targetIds: string[],
    label: string,
    previousIds: string[]
  ) => Promise<{ snapshotId: string; hash: string }>;
  onCommitAppliedIds: (nextAppliedIds: string[]) => void;
  onUndoToPrevious: (previousAppliedIds: string[], label: string) => void;
}

type ModalPhase = 'summary' | 'running' | 'done';

function nowTime(): string {
  return new Date().toLocaleTimeString('it-IT', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export const OneClickOptimizeModal: React.FC<OneClickOptimizeModalProps> = ({
  isOpen,
  scopeLabel,
  tweaks,
  appliedTweakIds,
  initialLevel,
  dryRunMode,
  onClose,
  onCreatePreRunSnapshot,
  onCommitAppliedIds,
  onUndoToPrevious,
}) => {
  const [level, setLevel] = useState<OptimizeLevel>(initialLevel);
  const [phase, setPhase] = useState<ModalPhase>('summary');
  const [ackExtreme, setAckExtreme] = useState(false);
  const [logs, setLogs] = useState<OneClickLogEntry[]>([]);
  const [progressCurrent, setProgressCurrent] = useState(0);
  const [progressTotal, setProgressTotal] = useState(0);
  const [previousIdsSnapshot, setPreviousIdsSnapshot] = useState<string[]>([]);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [rebootFeedback, setRebootFeedback] = useState<string | null>(null);
  const cancelRef = useRef(false);
  const appliedInRunRef = useRef<ModuleTweakDef[]>([]);
  const logEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setLevel(initialLevel);
      setPhase('summary');
      setAckExtreme(false);
      setLogs([]);
      setProgressCurrent(0);
      setProgressTotal(0);
      setRebootFeedback(null);
      cancelRef.current = false;
      appliedInRunRef.current = [];
    }
  }, [isOpen, initialLevel, scopeLabel]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && phase !== 'running') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, phase, onClose]);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [logs.length]);

  const summary = useMemo(
    () => buildOneClickSummary(tweaks, level, appliedTweakIds),
    [tweaks, level, appliedTweakIds]
  );

  const runStats = useMemo(() => summarizeRunLog(logs), [logs]);

  if (!isOpen) return null;

  const levelMeta = OPTIMIZE_LEVEL_META[level];
  const tauriActive = isTauriDesktop();
  const canConfirm =
    summary.toApply.length > 0 && (!summary.requiresSecurityAck || ackExtreme);

  const handleStart = async () => {
    if (!canConfirm) return;
    const queue = [...summary.toApply];
    const prevIds = [...appliedTweakIds];
    setPreviousIdsSnapshot(prevIds);
    setPhase('running');
    setProgressCurrent(0);
    setProgressTotal(queue.length);
    setLogs([]);
    cancelRef.current = false;
    appliedInRunRef.current = [];

    const pushLog = (entry: Omit<OneClickLogEntry, 'id' | 'timestamp'>) => {
      setLogs((prev) => [
        ...prev,
        {
          ...entry,
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          timestamp: nowTime(),
        },
      ]);
    };

    if (dryRunMode) {
      pushLog({
        title: 'Dry Run attivo',
        status: 'info',
        message: 'Nessuna modifica reale verrà scritta su Windows. Anteprima passo per passo.',
      });
    } else if (!tauriActive) {
      try {
        const snap = await onCreatePreRunSnapshot(
          queue.map((t) => t.id),
          `One-Click ${levelMeta.label} · ${scopeLabel}`,
          prevIds
        );
        pushLog({
          title: 'Backup JSON + Punto di Ripristino Windows',
          status: 'info',
          message: `Snapshot ${snap.snapshotId.slice(-8)} salvato (SHA-256 ${snap.hash.slice(0, 12)}...).`,
        });
      } catch (err) {
        pushLog({
          title: 'Backup pre-esecuzione',
          status: 'error',
          message: `Avviso backup: ${err instanceof Error ? err.message : String(err)} — procedo comunque.`,
        });
      }
    }

    const nextApplied = new Set(prevIds);

    if (!dryRunMode && tauriActive) {
      const seenEventIds = new Set<string>();
      const unlisten = await listenTauriEvent<BatchProgressEvent>(
        ONECLICK_PROGRESS_EVENT,
        (evt) => {
          if (evt.total > 0) {
            setProgressTotal(evt.total);
          }
          setProgressCurrent((prev) => Math.max(prev, evt.current));
          if (evt.tweak_id && !evt.tweak_id.startsWith('__')) {
            seenEventIds.add(evt.tweak_id);
          }
          pushLog({
            tweakId: evt.tweak_id && !evt.tweak_id.startsWith('__') ? evt.tweak_id : undefined,
            title: evt.title,
            status: evt.status,
            message: evt.message,
            requiresReboot: evt.requires_reboot,
          });
        }
      );

      try {
        const res = await invokeTweaksBatch(
          queue.map((t) => t.id),
          `One-Click ${levelMeta.label} · ${scopeLabel}`,
          true,
          false
        );

        if (res) {
          const queueById = new Map(queue.map((t) => [t.id, t]));
          const appliedSet = new Set(res.applied_ids);
          for (const id of res.applied_ids) {
            nextApplied.add(id);
            const t = queueById.get(id);
            if (t) {
              appliedInRunRef.current.push(t);
              if (!seenEventIds.has(id)) {
                pushLog({
                  tweakId: t.id,
                  title: t.title,
                  status: 'ok',
                  message: `Applicato (${t.defaultValue} → ${t.targetValue})`,
                  requiresReboot: t.requiresReboot,
                });
              }
            }
          }
          for (const fail of res.failed) {
            if (!seenEventIds.has(fail.tweak_id)) {
              const t = queueById.get(fail.tweak_id);
              pushLog({
                tweakId: fail.tweak_id,
                title: fail.title || t?.title || fail.tweak_id,
                status: 'error',
                message: fail.message,
                requiresReboot: t?.requiresReboot,
              });
            }
          }
          if (res.snapshot_id) {
            pushLog({
              title: 'Riepilogo batch',
              status: 'info',
              message: `Completato in ${(res.duration_ms / 1000).toFixed(1)}s · Snapshot ${res.snapshot_id.slice(-8)} · ${appliedSet.size} applicati, ${res.error_count} errori (registro parallelo: ${res.used_parallel_registry}, script unico: ${res.used_single_script}).`,
            });
          } else {
            pushLog({
              title: 'Riepilogo batch',
              status: 'info',
              message: `Completato in ${(res.duration_ms / 1000).toFixed(1)}s · ${appliedSet.size} applicati, ${res.error_count} errori.`,
            });
          }
          setProgressCurrent(res.total);
        }
      } catch (err) {
        pushLog({
          title: 'Errore esecuzione batch One-Click',
          status: 'error',
          message: err instanceof Error ? err.message : String(err),
        });
      } finally {
        unlisten();
      }

      onCommitAppliedIds(Array.from(nextApplied));
      setPhase('done');
      return;
    }

    for (let i = 0; i < queue.length; i++) {
      if (cancelRef.current) {
        pushLog({
          title: 'Esecuzione interrotta dall’utente',
          status: 'skipped',
          message: `Interrotto al tweak ${i}/${queue.length}. I precedenti tweak restano annullabili con "Annulla tutto".`,
        });
        break;
      }

      const tweak = queue[i];
      setProgressCurrent(i + 1);

      if (dryRunMode) {
        await new Promise((r) => window.setTimeout(r, 18));
        pushLog({
          tweakId: tweak.id,
          title: tweak.title,
          status: 'preview',
          message: `[DRY RUN] ${tweak.tauriCommand} (${tweak.defaultValue} → ${tweak.targetValue})`,
          requiresReboot: tweak.requiresReboot,
        });
        continue;
      }

      await new Promise((r) => window.setTimeout(r, 22));
      nextApplied.add(tweak.id);
      appliedInRunRef.current.push(tweak);
      pushLog({
        tweakId: tweak.id,
        title: tweak.title,
        status: 'ok',
        message: `[Preview Web] Registrato per ${tweak.tauriCommand} · avvia l'app desktop Windows per l'esecuzione reale.`,
        requiresReboot: tweak.requiresReboot,
      });
    }

    if (!dryRunMode) {
      onCommitAppliedIds(Array.from(nextApplied));
    }
    setPhase('done');
  };

  const handleUndo = async () => {
    if (!dryRunMode && tauriActive && appliedInRunRef.current.length > 0) {
      try {
        await invokeTweaksBatch(
          appliedInRunRef.current.map((t) => t.id),
          `Annulla One-Click (${levelMeta.label} · ${scopeLabel})`,
          false,
          false
        );
      } catch {
        // Still restore UI snapshot state below
      }
    }
    onUndoToPrevious(previousIdsSnapshot, `Annulla One-Click (${levelMeta.label} · ${scopeLabel})`);
    onClose();
  };

  const handleRestartNow = async () => {
    if (tauriActive) {
      try {
        await invokeRebootWindows();
        setRebootFeedback('Riavvio Windows avviato...');
        return;
      } catch (err) {
        setRebootFeedback(
          `Comando riavvio non disponibile (${err instanceof Error ? err.message : 'usa Start → Riavvia'}).`
        );
      }
    }
    try {
      await navigator.clipboard.writeText('shutdown /r /t 5');
      setCopiedCmd(true);
      setRebootFeedback(
        'Anteprima web: comando "shutdown /r /t 5" copiato negli appunti. Nell’app desktop Windows questo pulsante riavvia direttamente.'
      );
      window.setTimeout(() => setCopiedCmd(false), 2000);
    } catch {
      setRebootFeedback(
        'Anteprima web: esegui "shutdown /r /t 5" da Windows o avvia l’app desktop per il riavvio diretto.'
      );
    }
  };

  const handleExportScript = () => {
    const ids = new Set(summary.allEligible.map((t) => t.id));
    const items = TWEAK_CATALOG.filter((t) => ids.has(t.id));
    const ps1 = generatePowerShellApplyScript(
      items,
      `One-Click ${levelMeta.label} · ${scopeLabel}`,
      { dryRun: dryRunMode }
    );
    const blob = new Blob([ps1], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `zeus-v1-oneclick-${level}-${items.length}.ps1`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const progressPct =
    progressTotal > 0 ? Math.round((progressCurrent / progressTotal) * 100) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget && phase !== 'running') onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`Ottimizzazione One Click ${scopeLabel}`}
    >
      <div className="w-full max-w-3xl max-h-[92dvh] flex flex-col rounded-2xl border border-[#ffffff]/40 bg-[#0d0717] shadow-[0_24px_80px_rgba(0,0,0,0.85)] overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-white/[0.08] bg-[#130a22] shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#e5e5e5]">
                <Zap className="w-3.5 h-3.5" />
                One Click · {scopeLabel}
              </span>
              {dryRunMode && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-[10px] font-bold text-amber-200">
                  <Eye className="w-3 h-3" />
                  DRY RUN
                </span>
              )}
              {!tauriActive && (
                <span className="px-2 py-0.5 rounded bg-white/[0.06] border border-white/10 text-[10px] font-medium text-[#a3a3a3]">
                  Preview Web
                </span>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-white mt-1">
              {phase === 'summary' && 'Riepilogo prima dell’applicazione'}
              {phase === 'running' && `Applicazione in corso (${progressCurrent}/${progressTotal})`}
              {phase === 'done' && (dryRunMode ? 'Simulazione Dry Run completata' : 'Ottimizzazione completata')}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={phase === 'running'}
            aria-label="Chiudi riepilogo One Click"
            className="btn-ghost p-2 rounded-lg cursor-pointer disabled:opacity-40 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
          {/* Level Picker (Summary Phase) */}
          {phase === 'summary' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(['safe', 'competitive', 'extreme'] as OptimizeLevel[]).map((lvl) => {
                  const meta = OPTIMIZE_LEVEL_META[lvl];
                  const active = level === lvl;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => {
                        setLevel(lvl);
                        setAckExtreme(false);
                      }}
                      data-testid={`oneclick-level-${lvl}`}
                      className={`rounded-xl p-3 text-left border transition-all cursor-pointer ${
                        active
                          ? `${meta.badgeClass} ring-1 ring-current`
                          : 'bg-white/[0.02] border-white/[0.08] text-[#a3a3a3] hover:border-white/20 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold">{meta.label}</span>
                        <span className="text-[10px] font-mono opacity-85">
                          {buildOneClickSummary(tweaks, lvl, appliedTweakIds).toApply.length} nuovi
                        </span>
                      </div>
                      <p className="text-[11px] opacity-85 mt-1">{meta.shortDesc}</p>
                    </button>
                  );
                })}
              </div>

              {/* Warning Banner for Competitive / Extreme */}
              {levelMeta.securityWarning && (
                <div
                  className={`rounded-xl border p-3.5 flex items-start gap-2.5 text-xs ${
                    level === 'extreme'
                      ? 'border-rose-500/50 bg-rose-950/35 text-rose-100'
                      : 'border-amber-400/45 bg-amber-950/30 text-amber-100'
                  }`}
                >
                  <ShieldAlert
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      level === 'extreme' ? 'text-rose-400' : 'text-amber-300'
                    }`}
                  />
                  <div className="space-y-2">
                    <p>{levelMeta.securityWarning}</p>
                    {summary.requiresSecurityAck && (
                      <label className="flex items-center gap-2 cursor-pointer font-semibold text-rose-200 select-none">
                        <input
                          type="checkbox"
                          checked={ackExtreme}
                          onChange={(e) => setAckExtreme(e.target.checked)}
                          data-testid="oneclick-extreme-ack"
                          className="accent-rose-500 w-4 h-4"
                        />
                        Ho letto gli avvisi di sicurezza (Spectre/Meltdown, kernel) e confermo il livello Estremo.
                      </label>
                    )}
                  </div>
                </div>
              )}

              {/* Metrics Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl bg-white/[0.03] border border-white/[0.08] p-3">
                  <p className="text-[10px] uppercase tracking-wider text-[#9d8ec0]">Da applicare</p>
                  <p className="text-xl font-extrabold font-mono text-white mt-0.5">
                    {summary.toApply.length}
                  </p>
                  <p className="text-[10px] text-[#737373]">
                    {summary.alreadyApplied.length} già attivi
                  </p>
                </div>
                <div className="rounded-xl bg-white/[0.03] border border-white/[0.08] p-3">
                  <p className="text-[10px] uppercase tracking-wider text-[#9d8ec0]">Richiedono riavvio</p>
                  <p className="text-xl font-extrabold font-mono text-amber-300 mt-0.5">
                    {summary.rebootTweaks.length}
                  </p>
                  <p className="text-[10px] text-[#737373]">
                    {summary.adminCount} richiedono Admin
                  </p>
                </div>
                <div className="rounded-xl bg-white/[0.03] border border-white/[0.08] p-3">
                  <p className="text-[10px] uppercase tracking-wider text-[#9d8ec0]">Rischio totale</p>
                  <p
                    className={`text-xl font-extrabold mt-0.5 ${
                      summary.highestRisk === 'Alto'
                        ? 'text-rose-400'
                        : summary.highestRisk === 'Medio'
                          ? 'text-amber-300'
                          : 'text-emerald-400'
                    }`}
                  >
                    {summary.highestRisk}
                  </p>
                  <p className="text-[10px] text-[#737373] font-mono">
                    B:{summary.lowRiskCount} · M:{summary.mediumRiskCount} · A:{summary.highRiskCount}
                  </p>
                </div>
                <div className="rounded-xl bg-emerald-950/25 border border-emerald-500/30 p-3">
                  <p className="text-[10px] uppercase tracking-wider text-emerald-300">Sicurezza</p>
                  <div className="flex items-center gap-1.5 text-sm font-bold text-emerald-200 mt-1">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    EAC Safe
                  </div>
                  <p className="text-[10px] text-emerald-300/80">
                    Backup + Restore Point
                  </p>
                </div>
              </div>

              {/* Tweak List */}
              {summary.toApply.length === 0 ? (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-5 text-center text-xs text-emerald-200">
                  Tutti i {summary.allEligible.length} tweak del livello <strong>{levelMeta.label}</strong> in questa sezione sono già attivi.
                </div>
              ) : (
                <div className="rounded-xl border border-white/[0.08] bg-[#0a0a0a] divide-y divide-white/[0.05] max-h-64 overflow-y-auto">
                  {summary.toApply.map((t, idx) => (
                    <div key={t.id} className="px-3.5 py-2.5 flex flex-col gap-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white">
                          <span className="font-mono text-[#737373] mr-1.5">
                            {idx + 1}.
                          </span>
                          {t.title}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                              t.riskLevel === 'Alto'
                                ? 'bg-rose-500/20 text-rose-300'
                                : t.riskLevel === 'Medio'
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : 'bg-emerald-500/20 text-emerald-300'
                            }`}
                          >
                            {t.riskLevel}
                          </span>
                          {t.requiresReboot && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/[0.08] text-amber-200 font-medium">
                              Riavvio
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-[#9d8ec0]">
                        <span className="truncate">{t.tauriCommand}</span>
                        <span className="text-[#d4d4d4]">
                          {t.defaultValue} → {t.targetValue}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {/* Progress & Log (Running / Done) */}
          {(phase === 'running' || phase === 'done') && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white flex items-center gap-2">
                    {phase === 'running' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#e5e5e5]" />
                    ) : runStats.errorCount > 0 ? (
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-300" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    )}
                    Avanzamento tweak per tweak
                  </span>
                  <span className="font-mono text-[#e5e5e5] font-bold">
                    {progressCurrent}/{progressTotal} ({progressPct}%)
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-white/[0.07] overflow-hidden">
                  <div
                    className={`h-full transition-all duration-150 ${
                      runStats.errorCount > 0
                        ? 'bg-gradient-to-r from-[#ffffff] to-amber-500'
                        : 'bg-gradient-to-r from-[#ffffff] to-emerald-400'
                    }`}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              {phase === 'done' && (
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl bg-emerald-950/25 border border-emerald-500/30 p-3">
                    <p className="text-[10px] uppercase text-emerald-300">
                      {dryRunMode ? 'Simulati' : 'Applicati'}
                    </p>
                    <p className="text-lg font-extrabold font-mono text-white">
                      {dryRunMode ? runStats.previewCount : runStats.appliedCount}
                    </p>
                  </div>
                  <div className="rounded-xl bg-rose-950/25 border border-rose-500/30 p-3">
                    <p className="text-[10px] uppercase text-rose-300">Errori</p>
                    <p className="text-lg font-extrabold font-mono text-white">
                      {runStats.errorCount}
                    </p>
                  </div>
                  <div className="rounded-xl bg-amber-950/25 border border-amber-500/30 p-3">
                    <p className="text-[10px] uppercase text-amber-300">Riavvio</p>
                    <p className="text-sm font-bold text-white mt-0.5">
                      {runStats.rebootNeeded ? 'Consigliato' : 'Non richiesto'}
                    </p>
                  </div>
                </div>
              )}

              {rebootFeedback && (
                <div className="rounded-xl border border-amber-400/40 bg-amber-950/25 px-3.5 py-2.5 text-xs text-amber-100">
                  {rebootFeedback}
                </div>
              )}

              {/* Live Log Console */}
              <div className="rounded-xl border border-white/[0.08] bg-[#06030b] max-h-64 overflow-y-auto divide-y divide-white/[0.04] font-mono text-[11px]">
                {logs.map((entry) => (
                  <div key={entry.id} className="px-3 py-2 flex items-start gap-2">
                    <span className="text-[#6e5f8c] shrink-0">{entry.timestamp}</span>
                    {entry.status === 'ok' && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    )}
                    {entry.status === 'error' && (
                      <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                    )}
                    {entry.status === 'preview' && (
                      <Eye className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                    )}
                    {(entry.status === 'info' || entry.status === 'skipped') && (
                      <ShieldCheck className="w-3.5 h-3.5 text-[#e5e5e5] shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-white font-semibold truncate">{entry.title}</p>
                      <p
                        className={`text-[10px] break-words ${
                          entry.status === 'error'
                            ? 'text-rose-300'
                            : entry.status === 'preview'
                              ? 'text-amber-200/90'
                              : 'text-[#a3a3a3]'
                        }`}
                      >
                        {entry.message}
                      </p>
                    </div>
                  </div>
                ))}
                <div ref={logEndRef} />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-5 py-3.5 border-t border-white/[0.08] bg-[#130a22] shrink-0">
          {phase === 'summary' && (
            <>
              <button
                type="button"
                onClick={handleExportScript}
                className="btn-ghost px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#e5e5e5]" />
                Esporta .ps1 ({summary.allEligible.length})
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="btn-ghost px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Annulla
                </button>
                <button
                  type="button"
                  disabled={!canConfirm}
                  onClick={handleStart}
                  data-testid="oneclick-confirm-btn"
                  className={`px-5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors ${levelMeta.buttonClass}`}
                >
                  {dryRunMode ? <Eye className="w-4 h-4" /> : <Zap className="w-4 h-4" />}
                  {dryRunMode
                    ? `Simula (${summary.toApply.length} tweak)`
                    : `Conferma e Applica (${summary.toApply.length})`}
                </button>
              </div>
            </>
          )}

          {phase === 'running' && (
            <>
              <span className="text-[11px] text-[#a3a3a3]">
                Se un tweak fallisce, l’esecuzione continua con i successivi.
              </span>
              <button
                type="button"
                onClick={() => {
                  cancelRef.current = true;
                }}
                className="btn-ghost px-4 py-2 rounded-xl text-xs font-semibold text-rose-300 border-rose-500/40 cursor-pointer"
              >
                Interrompi
              </button>
            </>
          )}

          {phase === 'done' && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                {!dryRunMode && (
                  <button
                    type="button"
                    onClick={handleUndo}
                    data-testid="oneclick-undo-btn"
                    className="btn-ghost px-3.5 py-2 rounded-xl text-xs font-semibold text-rose-300 border-rose-500/40 flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Annulla tutto
                  </button>
                )}
                {runStats.rebootNeeded && !dryRunMode && (
                  <button
                    type="button"
                    onClick={handleRestartNow}
                    data-testid="oneclick-reboot-btn"
                    className="bg-amber-600 hover:bg-amber-500 text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedCmd ? <Copy className="w-3.5 h-3.5" /> : <Power className="w-3.5 h-3.5" />}
                    {copiedCmd ? 'Comando copiato' : 'Riavvia ora'}
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                className="btn-violet px-5 py-2 rounded-xl text-xs font-bold cursor-pointer"
              >
                Chiudi
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
