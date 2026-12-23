import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Crosshair, Gauge, MousePointer2, ShieldCheck } from 'lucide-react';
import { MODULE_TWEAKS, type ModuleTweakDef } from '../../data/tweakModules';
import { calculateOptimalFortniteSens } from '../../lib/optimizerCore';
import { convertSensitivityAll, GAME_SPECS, type GameId } from '../../lib/sensitivity';
import { TweakControlCard } from '../TweakControlCard';

interface AimTweaksViewProps {
  appliedTweakIds: string[];
  onToggleTweak: (tweak: ModuleTweakDef, nextState: boolean) => void;
  onRestoreTweak: (tweak: ModuleTweakDef) => void;
  dryRunMode?: boolean;
}

interface JitterTestStats {
  samples: number;
  avgHz: number;
  peakHz: number;
  jitterStdDevMs: number;
  meanDeltaMs: number;
}

export const AimTweaksView: React.FC<AimTweaksViewProps> = ({
  appliedTweakIds,
  onToggleTweak,
  onRestoreTweak,
  dryRunMode = false,
}) => {
  const [sourceGame, setSourceGame] = useState<GameId>('valorant');
  const [sourceDpi, setSourceDpi] = useState<number>(800);
  const [sourceSens, setSourceSens] = useState<number>(0.32);
  const [targetDpi, setTargetDpi] = useState<number>(800);
  const [targetCm360, setTargetCm360] = useState<number>(32);

  // Integrated Polling & Jitter Test
  const [testing, setTesting] = useState(false);
  const [intervals, setIntervals] = useState<number[]>([]);
  const lastPtrTs = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const conversion = useMemo(
    () => convertSensitivityAll(sourceGame, sourceDpi, sourceSens, targetDpi),
    [sourceGame, sourceDpi, sourceSens, targetDpi]
  );

  const optimalFortnitePct = useMemo(
    () => calculateOptimalFortniteSens(targetDpi, targetCm360),
    [targetDpi, targetCm360]
  );

  const fortniteEdpi = Math.round(targetDpi * (optimalFortnitePct / 100) * 10) / 10;

  const accelTweaks = MODULE_TWEAKS.filter((t) =>
    ['kbm_epp_off', 'kbm_markc_fix'].includes(t.id)
  );

  const jitterStats: JitterTestStats | null = useMemo(() => {
    if (intervals.length < 10) return null;
    const n = intervals.length;
    const mean = intervals.reduce((a, b) => a + b, 0) / n;
    const variance = intervals.reduce((s, v) => s + (v - mean) ** 2, 0) / n;
    const stdDev = Math.sqrt(variance);
    const minDelta = Math.max(0.1, Math.min(...intervals));
    return {
      samples: n,
      avgHz: Math.round(1000 / Math.max(0.1, mean)),
      peakHz: Math.round(1000 / minDelta),
      jitterStdDevMs: Math.round(stdDev * 1000) / 1000,
      meanDeltaMs: Math.round(mean * 1000) / 1000,
    };
  }, [intervals]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, w, h);

    // Grid
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (let y = 24; y < h; y += 28) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    if (intervals.length < 2) {
      ctx.fillStyle = '#737373';
      ctx.font = '12px "JetBrains Mono", monospace';
      ctx.fillText('Attiva "Avvia Test Polling" e muovi rapidamente il mouse dentro il riquadro', 16, h / 2);
      return;
    }

    const slice = intervals.slice(-120);
    const maxMs = Math.max(4, ...slice);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    slice.forEach((val, idx) => {
      const x = (idx / Math.max(1, slice.length - 1)) * w;
      const y = h - 10 - (val / maxMs) * (h - 24);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }, [intervals]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!testing) return;
    const native = e.nativeEvent as PointerEvent;
    const events =
      typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : [native];
    const nextDeltas: number[] = [];
    for (const ev of events) {
      if (lastPtrTs.current !== null) {
        const dt = ev.timeStamp - lastPtrTs.current;
        if (dt > 0.05 && dt < 100) nextDeltas.push(dt);
      }
      lastPtrTs.current = ev.timeStamp;
    }
    if (nextDeltas.length > 0) {
      setIntervals((prev) => [...prev, ...nextDeltas].slice(-300));
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#e5e5e5] mb-1">
          Modulo 3 · Aim Tweaks (100% Legale)
        </p>
        <h1 className="text-2xl md:text-[30px] font-bold tracking-tight text-white">
          Convertitore Sensibilità, eDPI/cm360 &amp; Test Jitter
        </h1>
        <p className="text-sm text-[#a3a3a3] mt-1 max-w-2xl">
          Calcola la sensibilità Fortnite perfetta per i tuoi DPI, converti da altri FPS competitivi e verifica l’assenza di jitter o accelerazione software.
        </p>
      </div>

      {/* Converter + Optimal Sens Calculator */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Sensitivity Converter */}
        <div className="xl:col-span-7 cockpit-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Crosshair className="w-4 h-4 text-[#e5e5e5]" />
              Convertitore Sensibilità → Fortnite
            </h2>
            <span className="text-[11px] font-mono text-[#e5e5e5]">
              {conversion.cm360} cm / 360°
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] text-[#a3a3a3] mb-1">Gioco Origine</label>
              <select
                value={sourceGame}
                onChange={(e) => setSourceGame(e.target.value as GameId)}
                className="w-full bg-[#0a0a0a] border border-white/15 rounded-lg px-2.5 py-2 text-xs text-white"
              >
                {GAME_SPECS.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-[#a3a3a3] mb-1">DPI Origine</label>
              <input
                type="number"
                value={sourceDpi}
                min={100}
                max={32000}
                onChange={(e) => setSourceDpi(Number(e.target.value) || 800)}
                className="w-full bg-[#0a0a0a] border border-white/15 rounded-lg px-2.5 py-2 text-xs font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#a3a3a3] mb-1">Sens Origine</label>
              <input
                type="number"
                step="0.01"
                value={sourceSens}
                min={0.01}
                onChange={(e) => setSourceSens(Number(e.target.value) || 0.1)}
                className="w-full bg-[#0a0a0a] border border-white/15 rounded-lg px-2.5 py-2 text-xs font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#a3a3a3] mb-1">DPI Destinazione</label>
              <input
                type="number"
                value={targetDpi}
                min={100}
                max={32000}
                onChange={(e) => setTargetDpi(Number(e.target.value) || 800)}
                className="w-full bg-[#0a0a0a] border border-white/15 rounded-lg px-2.5 py-2 text-xs font-mono text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {conversion.games.map((g) => (
              <div
                key={g.id}
                className={`rounded-xl p-3 border ${
                  g.id === 'fortnite'
                    ? 'bg-[#1f1f1f]/90 border-[#ffffff]/60'
                    : 'bg-white/[0.03] border-white/[0.07]'
                }`}
              >
                <p className="text-[11px] text-[#a3a3a3]">{g.name}</p>
                <p className="text-base font-extrabold font-mono text-white mt-0.5">
                  {g.sensitivity}
                  {g.unitLabel}
                </p>
                <p className="text-[10px] font-mono text-[#737373]">eDPI {g.edpi}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Optimal DPI Sensitivity Calculator */}
        <div className="xl:col-span-5 cockpit-card-violet rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Gauge className="w-4 h-4 text-[#e5e5e5]" />
              Calcolatore Sensibilità Ottimale per DPI
            </h2>
            <p className="text-xs text-[#a3a3a3] mt-1">
              Scegli la distanza fisica cm/360° adatta al tuo stile competitivo (Boxfight / Build / Long-Range AR).
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-[#a3a3a3]">Distanza Target cm / 360°</span>
                <span className="font-mono font-bold text-white">{targetCm360} cm</span>
              </div>
              <input
                type="range"
                min={14}
                max={65}
                value={targetCm360}
                onChange={(e) => setTargetCm360(Number(e.target.value))}
                className="w-full violet-slider cursor-pointer"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'Fast Edit (22cm)', cm: 22 },
                { label: 'Pro Balanced (32cm)', cm: 32 },
                { label: 'Laser AR (45cm)', cm: 45 },
              ].map((preset) => (
                <button
                  key={preset.cm}
                  type="button"
                  onClick={() => setTargetCm360(preset.cm)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                    targetCm360 === preset.cm
                      ? 'bg-white border-[#e5e5e5] text-black'
                      : 'bg-white/[0.04] border-white/10 text-[#a3a3a3] hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/[0.08]">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#e5e5e5]">
                Sens Fortnite Consigliata
              </p>
              <p className="text-2xl font-extrabold font-mono text-white">
                {optimalFortnitePct}%
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#a3a3a3]">eDPI Result</p>
              <p className="text-2xl font-extrabold font-mono text-emerald-300">
                {fortniteEdpi} eDPI
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Integrated Mouse Polling & Jitter Test */}
      <div className="cockpit-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#e5e5e5]" />
              Test Polling &amp; Jitter Mouse Integrato
            </h2>
            <p className="text-xs text-[#a3a3a3] mt-0.5">
              Usa <span className="font-mono text-white">getCoalescedEvents()</span> ad alta risoluzione per misurare Hz reali, picco e deviazione standard jitter (ms).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                lastPtrTs.current = null;
                setIntervals([]);
                setTesting((v) => !v);
              }}
              className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                testing ? 'btn-violet' : 'btn-ghost'
              }`}
            >
              <MousePointer2 className="w-3.5 h-3.5" />
              {testing ? 'Ferma Test Polling' : 'Avvia Test Polling'}
            </button>
          </div>
        </div>

        <div
          onPointerMove={handlePointerMove}
          className={`rounded-xl border p-3 transition-colors select-none ${
            testing
              ? 'border-[#ffffff] bg-[#140a22] cursor-crosshair'
              : 'border-white/10 bg-[#0a0a0a]'
          }`}
        >
          <canvas ref={canvasRef} width={960} height={150} className="w-full h-36 rounded-lg" />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="rounded-lg bg-white/[0.03] border border-white/[0.07] p-3">
            <p className="text-[#737373]">Polling Medio</p>
            <p className="text-lg font-extrabold font-mono text-white">
              {jitterStats ? `${jitterStats.avgHz} Hz` : '—'}
            </p>
          </div>
          <div className="rounded-lg bg-white/[0.03] border border-white/[0.07] p-3">
            <p className="text-[#737373]">Picco Rilevato</p>
            <p className="text-lg font-extrabold font-mono text-[#e5e5e5]">
              {jitterStats ? `${jitterStats.peakHz} Hz` : '—'}
            </p>
          </div>
          <div className="rounded-lg bg-white/[0.03] border border-white/[0.07] p-3">
            <p className="text-[#737373]">Jitter StdDev</p>
            <p className="text-lg font-extrabold font-mono text-emerald-300">
              {jitterStats ? `${jitterStats.jitterStdDevMs} ms` : '—'}
            </p>
          </div>
          <div className="rounded-lg bg-white/[0.03] border border-white/[0.07] p-3">
            <p className="text-[#737373]">Campioni Catturati</p>
            <p className="text-lg font-extrabold font-mono text-white">
              {jitterStats ? jitterStats.samples : 0}
            </p>
          </div>
        </div>
      </div>

      {/* Zero Mouse Acceleration Controls */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-white">
          <span className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            Disattiva Accelerazione Mouse Ovunque (Windows EPP + Curve 1:1)
          </span>
          {dryRunMode && (
            <span className="text-[11px] font-mono text-amber-300">
              Dry Run attivo: anteprima senza modifiche
            </span>
          )}
        </div>
        {accelTweaks.map((tweak) => (
          <TweakControlCard
            key={tweak.id}
            tweak={tweak}
            applied={appliedTweakIds.includes(tweak.id)}
            onToggle={onToggleTweak}
            onRestore={onRestoreTweak}
          />
        ))}
      </div>
    </div>
  );
};
