import React, { useMemo, useState } from 'react';
import { Activity, BarChart3, Play, Plus, Trash2, Upload } from 'lucide-react';
import { MODULE_TWEAKS } from '../../data/tweakModules';
import {
  computeBenchmarkDelta,
  computeMetricsFromFrametimes,
  parseFrametimeCsv,
  summarizeBenchmarks,
  type FpsSampleMetrics,
  type TweakBenchmarkRecord,
} from '../../lib/benchmark';

interface BenchmarkViewProps {
  records: Record<string, TweakBenchmarkRecord>;
  onSaveRecord: (tweakId: string, phase: 'before' | 'after', metrics: FpsSampleMetrics) => void;
  onClearAll: () => void;
}

export const BenchmarkView: React.FC<BenchmarkViewProps> = ({
  records,
  onSaveRecord,
  onClearAll,
}) => {
  const [selectedTweakId, setSelectedTweakId] = useState<string>(MODULE_TWEAKS[0].id);
  const [phase, setPhase] = useState<'before' | 'after'>('before');
  const [manualAvgFps, setManualAvgFps] = useState<string>('220');
  const [manualLowFps, setManualLowFps] = useState<string>('148');
  const [manualFrametime, setManualFrametime] = useState<string>('4.55');
  const [csvText, setCsvText] = useState<string>('');
  const [samplingLive, setSamplingLive] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const summary = useMemo(() => summarizeBenchmarks(records), [records]);

  const handleSaveManual = (e: React.FormEvent) => {
    e.preventDefault();
    const avg = Number(manualAvgFps);
    const low = Number(manualLowFps);
    const ft = Number(manualFrametime);
    if (!Number.isFinite(avg) || avg <= 0 || !Number.isFinite(low) || low <= 0) {
      setStatusMsg('Inserisci valori FPS / 1% low validi maggiori di 0.');
      return;
    }
    const validFt = Number.isFinite(ft) && ft > 0 ? ft : Math.round((1000 / avg) * 100) / 100;
    onSaveRecord(selectedTweakId, phase, {
      avgFps: avg,
      onePercentLow: low,
      avgFrametimeMs: validFt,
      sampleCount: 1,
      recordedAt: new Date().toISOString(),
      source: 'manual_entry',
    });
    setStatusMsg(`Salvato campione "${phase === 'before' ? 'Prima' : 'Dopo'}" per ${selectedTweakId}.`);
  };

  const handleImportCsv = () => {
    const parsed = parseFrametimeCsv(csvText);
    if (!parsed) {
      setStatusMsg('CSV non valido. Incolla colonna "msBetweenPresents" (PresentMon) o "FrameTime".');
      return;
    }
    onSaveRecord(selectedTweakId, phase, parsed);
    setStatusMsg(
      `Importati ${parsed.sampleCount} frame: ${parsed.avgFps} FPS medi · ${parsed.onePercentLow} 1% Low (${parsed.avgFrametimeMs} ms).`
    );
    setCsvText('');
  };

  const handleRunLiveBrowserTest = () => {
    setSamplingLive(true);
    setStatusMsg('Campionamento frametime rAF reale in corso (2.5 secondi)...');
    const deltas: number[] = [];
    let last = performance.now();
    const start = last;

    const loop = (now: number) => {
      const dt = now - last;
      last = now;
      if (dt > 0.2 && dt < 200) deltas.push(dt);
      if (now - start < 2500) {
        requestAnimationFrame(loop);
      } else {
        setSamplingLive(false);
        const metrics = computeMetricsFromFrametimes(deltas, 'presentmon_csv');
        if (metrics) {
          onSaveRecord(selectedTweakId, phase, metrics);
          setStatusMsg(
            `Test completato (${metrics.sampleCount} frame): ${metrics.avgFps} FPS · 1% Low ${metrics.onePercentLow} · ${metrics.avgFrametimeMs} ms.`
          );
        }
      }
    };
    requestAnimationFrame(loop);
  };

  const completedRows = useMemo(() => {
    return Object.values(records).map((rec) => {
      const tweak = MODULE_TWEAKS.find((t) => t.id === rec.tweakId);
      const delta =
        rec.before && rec.after ? computeBenchmarkDelta(rec.before, rec.after) : null;
      return { rec, title: tweak?.title ?? rec.tweakId, delta };
    });
  }, [records]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#e5e5e5] mb-1">
            Modulo 11 · Benchmark Prima / Dopo
          </p>
          <h1 className="text-2xl md:text-[30px] font-bold tracking-tight text-white">
            Confronto Reale FPS Medi, 1% Low &amp; Frametime
          </h1>
          <p className="text-sm text-[#a3a3a3] mt-1 max-w-2xl">
            Registra misurazioni prima e dopo ogni tweak (tramite PresentMon CSV, campionamento rAF o inserimento diretto) e verifica con precisione cosa ha davvero migliorato il frame pacing.
          </p>
        </div>

        <button
          type="button"
          onClick={onClearAll}
          className="btn-ghost px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer self-start"
        >
          <Trash2 className="w-3.5 h-3.5 text-rose-400" />
          Pulisci Storico
        </button>
      </div>

      {/* Aggregate Delta Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="cockpit-card-violet rounded-xl p-4">
          <p className="text-[11px] text-[#a3a3a3]">Tweak Confrontati</p>
          <p className="text-2xl font-extrabold font-mono text-white mt-1">{summary.count}</p>
        </div>
        <div className="cockpit-card rounded-xl p-4">
          <p className="text-[11px] text-[#a3a3a3]">Guadagno FPS Medi</p>
          <p className="text-2xl font-extrabold font-mono text-emerald-300 mt-1">
            {summary.avgFpsGain >= 0 ? `+${summary.avgFpsGain}` : summary.avgFpsGain} FPS
          </p>
        </div>
        <div className="cockpit-card rounded-xl p-4">
          <p className="text-[11px] text-[#a3a3a3]">Guadagno 1% Low</p>
          <p className="text-2xl font-extrabold font-mono text-[#e5e5e5] mt-1">
            {summary.avgLowGain >= 0 ? `+${summary.avgLowGain}` : summary.avgLowGain} FPS
          </p>
        </div>
        <div className="cockpit-card rounded-xl p-4">
          <p className="text-[11px] text-[#a3a3a3]">Variazione Frametime</p>
          <p className="text-2xl font-extrabold font-mono text-white mt-1">
            {summary.avgFrametimeGainMs > 0
              ? `+${summary.avgFrametimeGainMs}`
              : summary.avgFrametimeGainMs}{' '}
            ms
          </p>
        </div>
      </div>

      {/* Capture / Import Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <form
          onSubmit={handleSaveManual}
          className="xl:col-span-6 cockpit-card rounded-2xl p-5 space-y-4"
        >
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#e5e5e5]" />
            Registra Misura Prima / Dopo
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] text-[#a3a3a3] mb-1">Tweak Associato</label>
              <select
                value={selectedTweakId}
                onChange={(e) => setSelectedTweakId(e.target.value)}
                className="w-full bg-[#0a0a0a] border border-white/15 rounded-lg px-2.5 py-2 text-xs text-white"
              >
                {MODULE_TWEAKS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-[#a3a3a3] mb-1">Fase</label>
              <div className="grid grid-cols-2 gap-1.5">
                {(['before', 'after'] as const).map((ph) => (
                  <button
                    key={ph}
                    type="button"
                    onClick={() => setPhase(ph)}
                    className={`py-2 rounded-lg text-xs font-bold border cursor-pointer ${
                      phase === ph
                        ? 'bg-white border-[#e5e5e5] text-black'
                        : 'bg-[#0a0a0a] border-white/10 text-[#a3a3a3]'
                    }`}
                  >
                    {ph === 'before' ? 'Prima' : 'Dopo'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] text-[#a3a3a3] mb-1">FPS Medi</label>
              <input
                type="number"
                step="0.1"
                value={manualAvgFps}
                onChange={(e) => setManualAvgFps(e.target.value)}
                className="w-full bg-[#0a0a0a] border border-white/15 rounded-lg px-2.5 py-2 text-xs font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#a3a3a3] mb-1">1% Low FPS</label>
              <input
                type="number"
                step="0.1"
                value={manualLowFps}
                onChange={(e) => setManualLowFps(e.target.value)}
                className="w-full bg-[#0a0a0a] border border-white/15 rounded-lg px-2.5 py-2 text-xs font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#a3a3a3] mb-1">Frametime (ms)</label>
              <input
                type="number"
                step="0.01"
                value={manualFrametime}
                onChange={(e) => setManualFrametime(e.target.value)}
                className="w-full bg-[#0a0a0a] border border-white/15 rounded-lg px-2.5 py-2 text-xs font-mono text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              className="btn-violet px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Salva Risultato
            </button>
            <button
              type="button"
              disabled={samplingLive}
              onClick={handleRunLiveBrowserTest}
              className="btn-ghost px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Play className="w-3.5 h-3.5 text-[#e5e5e5]" />
              {samplingLive ? 'Misurazione rAF...' : 'Test Frametime Live (2.5s)'}
            </button>
          </div>
        </form>

        {/* PresentMon / CapFrameX CSV Import */}
        <div className="xl:col-span-6 cockpit-card rounded-2xl p-5 flex flex-col justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Upload className="w-4 h-4 text-[#e5e5e5]" />
              Importa Log PresentMon / CapFrameX (CSV)
            </h2>
            <p className="text-xs text-[#a3a3a3] mt-1">
              Incolla righe CSV con colonna <span className="font-mono text-white">msBetweenPresents</span> o <span className="font-mono text-white">FrameTime</span> per calcolare automaticamente Media FPS, 1% Low (99° percentile) e Frametime medio.
            </p>
          </div>

          <textarea
            rows={4}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder={'msBetweenPresents\n4.12\n4.35\n6.80\n4.18'}
            className="w-full bg-[#0a0a0a] border border-white/15 rounded-xl p-3 font-mono text-xs text-white focus:outline-none focus:border-[#ffffff]"
          />

          <div className="flex items-center justify-between gap-2">
            {statusMsg && <span className="text-xs text-emerald-300 truncate">{statusMsg}</span>}
            <button
              type="button"
              onClick={handleImportCsv}
              className="btn-ghost px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ml-auto shrink-0"
            >
              Analizza &amp; Salva CSV
            </button>
          </div>
        </div>
      </div>

      {/* Saved Results Table */}
      <div className="cockpit-card rounded-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#e5e5e5]" />
            Risultati Salvati Prima vs Dopo ({completedRows.length})
          </h2>
        </div>

        {completedRows.length === 0 ? (
          <p className="text-xs text-[#a3a3a3] py-6 text-center">
            Nessun benchmark registrato finora. Registra una misura "Prima" e poi una "Dopo" per vedere quale tweak porta un beneficio reale sul tuo PC.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[#a3a3a3]">
                  <th className="py-2 pr-3">Tweak</th>
                  <th className="py-2 pr-3 font-mono">Prima (Avg / 1% / ms)</th>
                  <th className="py-2 pr-3 font-mono">Dopo (Avg / 1% / ms)</th>
                  <th className="py-2 font-mono">Verdetto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {completedRows.map(({ rec, title, delta }) => (
                  <tr key={rec.tweakId}>
                    <td className="py-2.5 pr-3 font-semibold text-white">{title}</td>
                    <td className="py-2.5 pr-3 font-mono text-[#d4d4d4]">
                      {rec.before
                        ? `${rec.before.avgFps} FPS · ${rec.before.onePercentLow} 1% · ${rec.before.avgFrametimeMs} ms`
                        : '—'}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-white">
                      {rec.after
                        ? `${rec.after.avgFps} FPS · ${rec.after.onePercentLow} 1% · ${rec.after.avgFrametimeMs} ms`
                        : 'In attesa'}
                    </td>
                    <td className="py-2.5 font-mono">
                      {delta ? (
                        <span
                          className={`px-2 py-0.5 rounded font-bold ${
                            delta.verdict === 'Migliorato'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : delta.verdict === 'Peggiorato'
                                ? 'bg-rose-500/15 text-rose-300'
                                : 'bg-white/10 text-[#a3a3a3]'
                          }`}
                        >
                          {delta.verdict} ({delta.avgFpsDiff >= 0 ? `+${delta.avgFpsDiff}` : delta.avgFpsDiff} FPS)
                        </span>
                      ) : (
                        <span className="text-[#737373]">Solo 1 fase</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
