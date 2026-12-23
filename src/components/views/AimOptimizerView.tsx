import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crosshair,
  Download,
  MousePointer2,
  RotateCcw,
  ShieldCheck,
  Target,
} from 'lucide-react';
import { convertSensitivityAll, type GameId } from '../../lib/sensitivity';

interface DiagnosticTrial {
  direction: 'left' | 'right';
  snapTimeMs: number;
  overshootPx: number;
  undershootPx: number;
  smoothnessPx: number;
}

const STRETCHED_PRESETS = [
  { label: '1920 × 1080 (Native 16:9)', w: 1920, h: 1080, fovNote: 'Standard competitivo' },
  { label: '1680 × 1080 (Mild Stretch)', w: 1680, h: 1080, fovNote: 'Più nitidezza, modelli leggermente larghi' },
  { label: '1440 × 1080 (4:3 Classic)', w: 1440, h: 1080, fovNote: 'Ottimo compromesso flick / tracking' },
  { label: '1280 × 960 (Heavy Stretch)', w: 1280, h: 960, fovNote: 'Massimo FPS e sensazione ultra-veloce' },
];

const RAW_INPUT_SCRIPT = `#Requires -RunAsAdministrator
# ApexPulse Universal — Legal 1:1 Windows Raw Input Calibration (No Aimbot / No Macros)
Enable-ComputerRestore -Drive "$env:SystemDrive\\" -ErrorAction SilentlyContinue
Checkpoint-Computer -Description "ApexPulse Pre Aim Raw 1:1" -RestorePointType "MODIFY_SETTINGS" -ErrorAction Stop

# Notch 6/11 (10) & Enhanced Pointer Precision OFF
reg add "HKCU\\Control Panel\\Mouse" /v MouseSensitivity /t REG_SZ /d "10" /f
reg add "HKCU\\Control Panel\\Mouse" /v MouseSpeed /t REG_SZ /d "0" /f
reg add "HKCU\\Control Panel\\Mouse" /v MouseThreshold1 /t REG_SZ /d "0" /f
reg add "HKCU\\Control Panel\\Mouse" /v MouseThreshold2 /t REG_SZ /d "0" /f

# Compact Raw Input queue (Mouse)
reg add "HKLM\\SYSTEM\\CurrentControlSet\\Services\\mouclass\\Parameters" /v MouseDataQueueSize /t REG_DWORD /d 16 /f
Write-Host "Calibrazione Windows 1:1 Raw Input completata. Riavvia o riloggati." -ForegroundColor Green`;

const TOTAL_TRIALS = 10;

function downloadPs1(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const AimOptimizerView: React.FC = () => {
  const [copiedScript, setCopiedScript] = useState(false);

  // Sensitivity & Stretched Aspect Calibration
  const [sourceGame, setSourceGame] = useState<GameId>('fortnite');
  const [dpi, setDpi] = useState<number>(800);
  const [sensX, setSensX] = useState<number>(6.4);
  const [sensY, setSensY] = useState<number>(6.4);
  const [targetingMult, setTargetingMult] = useState<number>(45);
  const [scopeMult, setScopeMult] = useState<number>(50);
  const [buildMult, setBuildMult] = useState<number>(1.8);
  const [editMult, setEditMult] = useState<number>(1.9);
  const [monitorMatchPct, setMonitorMatchPct] = useState<number>(100);
  const [stretchIndex, setStretchIndex] = useState<number>(0);

  // Legal Flick & Micro-Tracking Diagnostic (starts EMPTY — zero fake numbers)
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [drillRunning, setDrillRunning] = useState(false);
  const [trials, setTrials] = useState<DiagnosticTrial[]>([]);
  const [currentTarget, setCurrentTarget] = useState<{
    x: number;
    y: number;
    r: number;
    direction: 'left' | 'right';
    spawnedAt: number;
  } | null>(null);
  const [cursorTrail, setCursorTrail] = useState<Array<{ x: number; y: number }>>([]);
  const startPtRef = useRef<{ x: number; y: number }>({ x: 340, y: 150 });
  const trailRef = useRef<Array<{ x: number; y: number }>>([]);

  const conversion = useMemo(
    () => convertSensitivityAll(sourceGame, Math.max(100, dpi), Math.max(0.1, sensX)),
    [sourceGame, dpi, sensX]
  );

  const selectedStretch = STRETCHED_PRESETS[stretchIndex];
  const stretchRatio = (selectedStretch.w / selectedStretch.h) / (16 / 9);
  const effectiveHorizFeel = useMemo(
    () => Math.round((sensX / stretchRatio) * 100) / 100,
    [sensX, stretchRatio]
  );
  const adsEffective = useMemo(
    () => Math.round(sensX * (targetingMult / 100) * 100) / 100,
    [sensX, targetingMult]
  );
  const matchNote = useMemo(() => {
    if (monitorMatchPct === 0) return '0% Match: ideale per micro-tracking vicino al centro del mirino.';
    if (monitorMatchPct === 100) return '100% Match: coerente ai bordi del monitor per flick rapidi shotgun.';
    return `${monitorMatchPct}% Match: bilanciamento tra controllo centrale e rotazioni laterali.`;
  }, [monitorMatchPct]);

  const spawnNextTarget = (index: number) => {
    const dir: 'left' | 'right' = index % 2 === 0 ? 'right' : 'left';
    const x = dir === 'right' ? 545 : 135;
    const y = 95 + ((index * 37) % 110);
    trailRef.current = [];
    setCursorTrail([]);
    setCurrentTarget({
      x,
      y,
      r: 20,
      direction: dir,
      spawnedAt: performance.now(),
    });
  };

  const startDiagnostic = () => {
    setTrials([]);
    setDrillRunning(true);
    startPtRef.current = { x: 340, y: 150 };
    spawnNextTarget(0);
  };

  const resetDiagnostic = () => {
    setDrillRunning(false);
    setCurrentTarget(null);
    setTrials([]);
    setCursorTrail([]);
    trailRef.current = [];
  };

  const handleCanvasMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!drillRunning || !currentTarget || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const scaleX = canvasRef.current.width / rect.width;
    const scaleY = canvasRef.current.height / rect.height;
    const pt = {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
    trailRef.current.push(pt);
    if (trailRef.current.length > 60) trailRef.current.shift();
    setCursorTrail([...trailRef.current]);
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!drillRunning || !currentTarget || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const scaleX = canvasRef.current.width / rect.width;
    const scaleY = canvasRef.current.height / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;

    const snapTimeMs = Math.max(1, Math.round(performance.now() - currentTarget.spawnedAt));
    const dxClick = x - currentTarget.x;
    const startX = startPtRef.current.x;
    const startY = startPtRef.current.y;

    // Measure directional overshoot/undershoot relative to travel direction
    const sign = currentTarget.direction === 'right' ? 1 : -1;
    const alongError = dxClick * sign;
    const overshootPx = alongError > 6 ? Math.round(alongError) : 0;
    const undershootPx = alongError < -6 ? Math.round(Math.abs(alongError)) : 0;

    // Compute perpendicular path deviation (smoothness variance)
    const segDx = currentTarget.x - startX;
    const segDy = currentTarget.y - startY;
    const segLen = Math.hypot(segDx, segDy) || 1;
    const trail = trailRef.current;
    let deviationSum = 0;
    if (trail.length > 0) {
      for (const p of trail) {
        const dist = Math.abs(segDy * p.x - segDx * p.y + currentTarget.x * startY - currentTarget.y * startX) / segLen;
        deviationSum += dist;
      }
    }
    const smoothnessPx = trail.length > 0 ? Math.round((deviationSum / trail.length) * 10) / 10 : 0;

    const nextTrials: DiagnosticTrial[] = [
      ...trials,
      {
        direction: currentTarget.direction,
        snapTimeMs,
        overshootPx,
        undershootPx,
        smoothnessPx,
      },
    ];
    setTrials(nextTrials);
    startPtRef.current = { x, y };

    if (nextTrials.length >= TOTAL_TRIALS) {
      setDrillRunning(false);
      setCurrentTarget(null);
    } else {
      spawnNextTarget(nextTrials.length);
    }
  };

  // Draw live diagnostic canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle dark cockpit grid
    ctx.fillStyle = '#090608';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= w; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Center reference line
    ctx.strokeStyle = 'rgba(255, 42, 74, 0.14)';
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.stroke();
    ctx.setLineDash([]);

    // Cursor trail
    if (cursorTrail.length > 1) {
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cursorTrail[0].x, cursorTrail[0].y);
      for (let i = 1; i < cursorTrail.length; i += 1) {
        ctx.lineTo(cursorTrail[i].x, cursorTrail[i].y);
      }
      ctx.stroke();
    }

    // Active target
    if (currentTarget) {
      const grad = ctx.createRadialGradient(
        currentTarget.x,
        currentTarget.y,
        4,
        currentTarget.x,
        currentTarget.y,
        currentTarget.r + 12
      );
      grad.addColorStop(0, 'rgba(255, 42, 74, 0.95)');
      grad.addColorStop(0.6, 'rgba(225, 29, 72, 0.35)');
      grad.addColorStop(1, 'rgba(225, 29, 72, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(currentTarget.x, currentTarget.y, currentTarget.r + 12, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#F6F1F2';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(currentTarget.x, currentTarget.y, currentTarget.r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(currentTarget.x, currentTarget.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [currentTarget, cursorTrail, drillRunning, trials.length]);

  const diagnosticStats = useMemo(() => {
    if (trials.length === 0) return null;
    const count = trials.length;
    const overCount = trials.filter((t) => t.overshootPx > 0).length;
    const underCount = trials.filter((t) => t.undershootPx > 0).length;
    const overshootPct = Math.round((overCount / count) * 100);
    const undershootPct = Math.round((underCount / count) * 100);
    const avgSnapMs = Math.round(trials.reduce((s, t) => s + t.snapTimeMs, 0) / count);
    const avgSmoothPx =
      Math.round((trials.reduce((s, t) => s + t.smoothnessPx, 0) / count) * 10) / 10;

    const leftTrials = trials.filter((t) => t.direction === 'left');
    const rightTrials = trials.filter((t) => t.direction === 'right');
    const leftAvg = leftTrials.length
      ? Math.round(leftTrials.reduce((s, t) => s + t.snapTimeMs, 0) / leftTrials.length)
      : null;
    const rightAvg = rightTrials.length
      ? Math.round(rightTrials.reduce((s, t) => s + t.snapTimeMs, 0) / rightTrials.length)
      : null;

    let advice = 'Consistenza bilanciata: mantieni la sensibilità attuale per consolidare la memoria muscolare.';
    if (overshootPct >= 40) {
      const target = Math.round(sensX * 0.95 * 10) / 10;
      advice = `Overshoot frequente (${overshootPct}%): prova a ridurre la sensibilità di ~5% (es. da ${sensX}% a ${target}%) o controlla la frizione del tappetino.`;
    } else if (undershootPct >= 40) {
      const target = Math.round(sensX * 1.05 * 10) / 10;
      advice = `Undershoot frequente (${undershootPct}%): prova ad alzare la sensibilità di ~5% (es. da ${sensX}% a ${target}%) per raggiungere i bersagli senza correzione extra.`;
    }

    return {
      count,
      overshootPct,
      undershootPct,
      avgSnapMs,
      avgSmoothPx,
      leftAvg,
      rightAvg,
      advice,
    };
  }, [trials, sensX]);

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(RAW_INPUT_SCRIPT);
      setCopiedScript(true);
      window.setTimeout(() => setCopiedScript(false), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FF2A4A] mb-1">
            100% Legale · Zero Aimbot · Zero Recoil Script · Zero Macro
          </p>
          <h1 className="text-2xl md:text-[30px] font-bold tracking-tight text-[#F6F1F2]">
            Aim Optimizer &amp; Raw Calibration
          </h1>
          <p className="text-sm text-[#9e8f93] mt-1 max-w-2xl">
            Ottimizzazione legittima della catena fisica mouse-monitor per Mouse: curva 1:1 Windows, calcolo eDPI / cm/360° / stretched aspect e diagnostica reale di flick/overshoot.
          </p>
        </div>

        <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-400 whitespace-nowrap">
          <ShieldCheck className="w-4 h-4" />
          Torneo / EasyAntiCheat Safe
        </span>
      </div>

      {/* Row 1: Windows 1:1 Raw Input Auditor + Sensitivity / Stretched Aspect */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Raw Input Auditor */}
        <div className="xl:col-span-5 cockpit-card rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-col gap-3">
            <h2 className="text-sm font-semibold text-[#F6F1F2] flex items-center gap-2">
              <MousePointer2 className="w-4 h-4 text-[#FF2A4A]" />
              Windows 1:1 Raw Input Auditor (Mouse)
            </h2>
            <div className="flex flex-col divide-y divide-white/[0.06] text-xs">
              {[
                { key: 'MouseSensitivity', val: '10 (6/11)', note: 'Scala cursore lineare 1:1 senza pixel skipping.' },
                { key: 'MouseSpeed / Thresholds', val: '0 / 0 / 0', note: 'Enhanced Pointer Precision completamente spento.' },
                { key: 'MouseDataQueueSize', val: '16 (vs 100)', note: 'Buffer compatto per 1000–4000 Hz stabili.' },
                { key: 'DPI Sweet Spot', val: '800–1600 DPI', note: 'Riduce rumore micro-movimenti e satura prima il polling rate.' },
                { key: 'Polling su CPU', val: '1000–2000 Hz', note: '4000 Hz solo su dongle USB 3.x diretto posteriore.' },
              ].map((row) => (
                <div key={row.key} className="py-2 flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-[#F6F1F2]">{row.key}</p>
                    <p className="text-[11px] text-[#9e8f93]">{row.note}</p>
                  </div>
                  <span className="font-mono text-[11px] text-emerald-400 whitespace-nowrap shrink-0">
                    {row.val}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-white/[0.06]">
            <button
              type="button"
              onClick={() => void handleCopyScript()}
              className="btn-ghost flex-1 px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {copiedScript ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedScript ? 'Script copiato' : 'Copia .ps1 1:1'}
            </button>
            <button
              type="button"
              onClick={() => downloadPs1('apexpulse-aim-raw-1to1.ps1', RAW_INPUT_SCRIPT)}
              className="btn-crimson flex-1 px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Scarica .ps1
            </button>
          </div>
        </div>

        {/* Sensitivity & Stretched Aspect Calibration */}
        <div className="xl:col-span-7 cockpit-card rounded-xl p-5 flex flex-col gap-4">
          <h2 className="text-sm font-semibold text-[#F6F1F2] flex items-center gap-2">
            <Crosshair className="w-4 h-4 text-[#FF2A4A]" />
            Calibrazione Sensibilità, eDPI &amp; Stretched Resolution
          </h2>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <label className="flex flex-col gap-1 text-[#9e8f93]">
              Gioco sorgente
              <select
                value={sourceGame}
                onChange={(e) => setSourceGame(e.target.value as GameId)}
                className="rounded-lg bg-black/60 border border-white/15 px-2 py-1.5 font-mono text-white"
              >
                <option value="fortnite">Fortnite (%)</option>
                <option value="valorant">Valorant</option>
                <option value="cs2">CS2</option>
                <option value="apex">Apex Legends</option>
                <option value="cod">Call of Duty</option>
                <option value="overwatch2">Overwatch 2</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[#9e8f93]">
              DPI Mouse
              <input
                type="number"
                min={100}
                max={32000}
                step={50}
                value={dpi}
                onChange={(e) => setDpi(Number(e.target.value) || 800)}
                className="rounded-lg bg-black/60 border border-white/15 px-2.5 py-1.5 font-mono tabular-nums text-white"
              />
            </label>
            <label className="flex flex-col gap-1 text-[#9e8f93]">
              Sens X (%)
              <input
                type="number"
                min={0.1}
                max={100}
                step={0.1}
                value={sensX}
                onChange={(e) => setSensX(Number(e.target.value) || 1)}
                className="rounded-lg bg-black/60 border border-white/15 px-2.5 py-1.5 font-mono tabular-nums text-white"
              />
            </label>
            <label className="flex flex-col gap-1 text-[#9e8f93]">
              Sens Y (%)
              <input
                type="number"
                min={0.1}
                max={100}
                step={0.1}
                value={sensY}
                onChange={(e) => setSensY(Number(e.target.value) || 1)}
                className="rounded-lg bg-black/60 border border-white/15 px-2.5 py-1.5 font-mono tabular-nums text-white"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <label className="flex flex-col gap-1 text-[#9e8f93]">
              Targeting / ADS (%)
              <input
                type="number"
                min={10}
                max={100}
                value={targetingMult}
                onChange={(e) => setTargetingMult(Number(e.target.value) || 45)}
                className="rounded-lg bg-black/60 border border-white/15 px-2.5 py-1.5 font-mono tabular-nums text-white"
              />
            </label>
            <label className="flex flex-col gap-1 text-[#9e8f93]">
              Scope (%)
              <input
                type="number"
                min={10}
                max={100}
                value={scopeMult}
                onChange={(e) => setScopeMult(Number(e.target.value) || 50)}
                className="rounded-lg bg-black/60 border border-white/15 px-2.5 py-1.5 font-mono tabular-nums text-white"
              />
            </label>
            <label className="flex flex-col gap-1 text-[#9e8f93]">
              Build Mult (×)
              <input
                type="number"
                min={0.5}
                max={5}
                step={0.1}
                value={buildMult}
                onChange={(e) => setBuildMult(Number(e.target.value) || 1.8)}
                className="rounded-lg bg-black/60 border border-white/15 px-2.5 py-1.5 font-mono tabular-nums text-white"
              />
            </label>
            <label className="flex flex-col gap-1 text-[#9e8f93]">
              Edit Mult (×)
              <input
                type="number"
                min={0.5}
                max={5}
                step={0.1}
                value={editMult}
                onChange={(e) => setEditMult(Number(e.target.value) || 1.9)}
                className="rounded-lg bg-black/60 border border-white/15 px-2.5 py-1.5 font-mono tabular-nums text-white"
              />
            </label>
          </div>

          {/* Calculated Readouts */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono tabular-nums">
            <div className="rounded-lg bg-black/55 border border-white/[0.06] px-3 py-2">
              <p className="text-[10px] text-[#8d7d81]">eDPI</p>
              <p className="text-base font-bold text-white">{conversion.sourceEdpi}</p>
            </div>
            <div className="rounded-lg bg-black/55 border border-white/[0.06] px-3 py-2">
              <p className="text-[10px] text-[#8d7d81]">cm / 360°</p>
              <p className="text-base font-bold text-[#FF2A4A]">{conversion.cm360} cm</p>
            </div>
            <div className="rounded-lg bg-black/55 border border-white/[0.06] px-3 py-2">
              <p className="text-[10px] text-[#8d7d81]">in / 360°</p>
              <p className="text-base font-bold text-white">{conversion.inchesPer360} in</p>
            </div>
            <div className="rounded-lg bg-black/55 border border-white/[0.06] px-3 py-2">
              <p className="text-[10px] text-[#8d7d81]">ADS Eff. / Scope</p>
              <p className="text-sm font-bold text-emerald-400">
                {adsEffective}% / {Math.round(sensX * (scopeMult / 100) * 100) / 100}%
              </p>
            </div>
          </div>

          {/* Stretched Resolution Ratio + Monitor Match */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-white/[0.06]">
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-medium text-[#b7a9ad]">
                Stretched Aspect Ratio Calculator
              </label>
              <select
                value={stretchIndex}
                onChange={(e) => setStretchIndex(Number(e.target.value))}
                className="rounded-lg bg-black/60 border border-white/15 px-2.5 py-1.5 text-xs font-mono text-white"
              >
                {STRETCHED_PRESETS.map((p, idx) => (
                  <option key={p.label} value={idx}>
                    {p.label}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-[#9e8f93]">
                {selectedStretch.fovNote}. Feel orizzontale equivalente:{' '}
                <strong className="font-mono text-white">{effectiveHorizFeel}%</strong> · Build:{' '}
                <strong className="font-mono text-white">{Math.round(sensX * buildMult * 10) / 10}%</strong> · Edit:{' '}
                <strong className="font-mono text-white">{Math.round(sensX * editMult * 10) / 10}%</strong>.
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-medium text-[#b7a9ad] flex justify-between">
                <span>Monitor Match %</span>
                <span className="font-mono text-white">{monitorMatchPct}%</span>
              </label>
              <input
                type="range"
                min={0}
                max={100}
                step={25}
                value={monitorMatchPct}
                onChange={(e) => setMonitorMatchPct(Number(e.target.value))}
                className="accent-[#FF2A4A] cursor-pointer"
              />
              <p className="text-[11px] text-[#9e8f93]">{matchNote}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-[#a39397]">
            {conversion.games.slice(0, 4).map((g) => (
              <span key={g.id}>
                {g.name}: <strong className="text-white">{g.sensitivity}{g.unitLabel}</strong>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Row 2: Live Micro-Tracking & Flick Consistency Diagnostic (Zero Fake Metrics) */}
      <div className="cockpit-card rounded-xl p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#F6F1F2] flex items-center gap-2">
              <Target className="w-4 h-4 text-[#FF2A4A]" />
              Diagnostica Reale Flick &amp; Consistenza ({trials.length}/{TOTAL_TRIALS} colpi)
            </h2>
            <p className="text-xs text-[#9e8f93] mt-0.5">
              Clicca rapidamente i 10 bersagli alternati sinistra/destra per misurare overshoot %, undershoot %, tempi snap e bias direzionale reali.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={startDiagnostic}
              className="btn-crimson px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Target className="w-3.5 h-3.5" />
              {drillRunning ? 'Riavvia Test' : trials.length > 0 ? 'Ripeti Test' : 'Avvia Diagnostica'}
            </button>
            <button
              type="button"
              onClick={resetDiagnostic}
              className="btn-ghost px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-8 relative rounded-xl overflow-hidden border border-white/[0.08]">
            <canvas
              ref={canvasRef}
              width={680}
              height={300}
              onMouseMove={handleCanvasMove}
              onClick={handleCanvasClick}
              className="w-full h-auto block cursor-crosshair"
            />
            {!drillRunning && trials.length === 0 && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center bg-black/45 px-4">
                <p className="text-sm font-semibold text-[#F6F1F2]">
                  Nessun dato registrato — premi “Avvia Diagnostica”
                </p>
                <p className="text-xs text-[#9e8f93] mt-1">
                  Tutte le statistiche vengono calcolate esclusivamente sui tuoi veri click e traiettorie mouse.
                </p>
              </div>
            )}
          </div>

          <div className="lg:col-span-4 flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
              <div className="rounded-lg bg-black/55 border border-white/[0.06] px-3 py-2">
                <p className="text-[10px] text-[#8d7d81]">Overshoot</p>
                <p className="text-base font-bold text-white">
                  {diagnosticStats ? `${diagnosticStats.overshootPct}%` : '—'}
                </p>
              </div>
              <div className="rounded-lg bg-black/55 border border-white/[0.06] px-3 py-2">
                <p className="text-[10px] text-[#8d7d81]">Undershoot</p>
                <p className="text-base font-bold text-white">
                  {diagnosticStats ? `${diagnosticStats.undershootPct}%` : '—'}
                </p>
              </div>
              <div className="rounded-lg bg-black/55 border border-white/[0.06] px-3 py-2">
                <p className="text-[10px] text-[#8d7d81]">Tempo Snap Medio</p>
                <p className="text-base font-bold text-[#FF2A4A]">
                  {diagnosticStats ? `${diagnosticStats.avgSnapMs} ms` : '—'}
                </p>
              </div>
              <div className="rounded-lg bg-black/55 border border-white/[0.06] px-3 py-2">
                <p className="text-[10px] text-[#8d7d81]">Deviazione Path</p>
                <p className="text-base font-bold text-[#e5e5e5]">
                  {diagnosticStats ? `${diagnosticStats.avgSmoothPx} px` : '—'}
                </p>
              </div>
            </div>

            <div className="rounded-lg bg-black/55 border border-white/[0.06] px-3 py-2.5 text-xs text-[#b7a9ad] leading-relaxed">
              <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#8d7d81] mb-1">
                Bias Sinistra / Destra
              </p>
              <p className="font-mono text-white">
                SX: {diagnosticStats?.leftAvg ? `${diagnosticStats.leftAvg} ms` : '—'} · DX:{' '}
                {diagnosticStats?.rightAvg ? `${diagnosticStats.rightAvg} ms` : '—'}
              </p>
            </div>

            <div className="rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2.5 text-xs text-[#d6c9cd] leading-relaxed">
              <p className="font-semibold text-[#F6F1F2] mb-1">Consiglio Calibrazione Sensibilità</p>
              <p>
                {diagnosticStats
                  ? diagnosticStats.advice
                  : 'Completa almeno un test per ricevere un suggerimento basato sui tuoi dati reali di overshoot e undershoot.'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
