import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { convertSensitivityAll, GAME_SPECS, type GameId } from '../../lib/sensitivity';
import type { CrosshairConfig } from '../../lib/crosshair';
import { CrosshairSvg } from '../CrosshairSvg';

type TrainerMode = 'flick_box' | 'wide_edit_peek' | 'strafe_tracking' | 'reaction_click';

const MODES: Array<{ id: TrainerMode; label: string; desc: string }> = [
  { id: 'flick_box', label: 'Flick Box', desc: 'Target casuali ravvicinati per shotgun snap.' },
  { id: 'wide_edit_peek', label: 'Wide Edit Peek', desc: 'Target orizzontali ampi stile edit window.' },
  { id: 'strafe_tracking', label: 'Strafe Tracking Close', desc: 'Bersaglio mobile continuo ADAD ravvicinato.' },
  { id: 'reaction_click', label: 'Reaction Click', desc: 'Comparsa improvvisa con misurazione ms.' },
];

interface TargetEntity {
  x: number;
  y: number;
  r: number;
  vx: number;
  spawnedAt: number;
}

interface AimTrainerViewProps {
  activeCrosshair: CrosshairConfig;
}

export const AimTrainerView: React.FC<AimTrainerViewProps> = ({ activeCrosshair }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [mode, setMode] = useState<TrainerMode>('flick_box');
  const [running, setRunning] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [timeLeft, setTimeLeft] = useState(30);
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [avgReactionMs, setAvgReactionMs] = useState(0);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number; inside: boolean }>({
    x: 400,
    y: 200,
    inside: false,
  });

  // Sensitivity Converter state (default 800 DPI, 5.5% Fortnite)
  const [sourceGame, setSourceGame] = useState<GameId>('fortnite');
  const [dpi, setDpi] = useState(800);
  const [sens, setSens] = useState(5.5);
  const [adsMult, setAdsMult] = useState(40);
  const [scopeMult, setScopeMult] = useState(40);

  const targetRef = useRef<TargetEntity | null>(null);
  const reactionsRef = useRef<number[]>([]);
  const hitFlashRef = useRef<number>(0);
  const runningRef = useRef(false);
  runningRef.current = running;

  const converted = useMemo(
    () => convertSensitivityAll(sourceGame, dpi, sens, dpi),
    [sourceGame, dpi, sens]
  );

  const playHitSound = () => {
    if (!soundEnabled) return;
    try {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = 680;
      gain.gain.value = 0.05;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.045);
    } catch {
      // Ignore audio errors on muted browsers
    }
  };

  const spawnTarget = (width: number, height: number, m: TrainerMode) => {
    const pad = 70;
    const r = m === 'wide_edit_peek' ? 28 : m === 'strafe_tracking' ? 30 : 25;
    let x = pad + Math.random() * Math.max(40, width - pad * 2);
    let y = pad + Math.random() * Math.max(40, height - pad * 2);
    if (m === 'wide_edit_peek') {
      y = height * (0.35 + Math.random() * 0.3);
      x = Math.random() > 0.5 ? width * 0.22 : width * 0.78;
    }
    const vx = m === 'strafe_tracking' ? (Math.random() > 0.5 ? 210 : -210) : 0;
    targetRef.current = { x, y, r, vx, spawnedAt: performance.now() };
  };

  const startSession = () => {
    setHits(0);
    setMisses(0);
    setAvgReactionMs(0);
    setTimeLeft(30);
    reactionsRef.current = [];
    const canvas = canvasRef.current;
    if (canvas) {
      spawnTarget(canvas.width, canvas.height, mode);
    }
    setRunning(true);
  };

  useEffect(() => {
    if (!running) return;
    const interval = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [running]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let rafId = 0;
    let lastTime = performance.now();

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      // Pure #000000 all-black arena requested by user
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Subtle dark calibration crosshair lines on background
      ctx.strokeStyle = 'rgba(255,255,255,0.035)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(canvas.width / 2, 0);
      ctx.lineTo(canvas.width / 2, canvas.height);
      ctx.moveTo(0, canvas.height / 2);
      ctx.lineTo(canvas.width, canvas.height / 2);
      ctx.stroke();

      const t = targetRef.current;
      if (t && runningRef.current) {
        if (t.vx !== 0) {
          t.x += t.vx * dt;
          if (t.x < t.r + 24) {
            t.x = t.r + 24;
            t.vx = Math.abs(t.vx);
          } else if (t.x > canvas.width - t.r - 24) {
            t.x = canvas.width - t.r - 24;
            t.vx = -Math.abs(t.vx);
          }
        }

        // Outer crimson halo + sharp core
        const grad = ctx.createRadialGradient(t.x, t.y, t.r * 0.25, t.x, t.y, t.r * 1.45);
        grad.addColorStop(0, 'rgba(255, 42, 74, 0.98)');
        grad.addColorStop(0.68, 'rgba(225, 29, 72, 0.85)');
        grad.addColorStop(1, 'rgba(225, 29, 72, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.r * 1.45, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(t.x, t.y, Math.max(4, t.r * 0.22), 0, Math.PI * 2);
        ctx.fill();
      }

      if (hitFlashRef.current > 0) {
        ctx.strokeStyle = `rgba(255,42,74,${hitFlashRef.current})`;
        ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);
        hitFlashRef.current = Math.max(0, hitFlashRef.current - dt * 5);
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!running || !targetRef.current || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const scaleX = canvasRef.current.width / rect.width;
    const scaleY = canvasRef.current.height / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;

    const t = targetRef.current;
    const dist = Math.hypot(x - t.x, y - t.y);
    if (dist <= t.r + 4) {
      const reaction = performance.now() - t.spawnedAt;
      reactionsRef.current.push(reaction);
      const avg =
        reactionsRef.current.reduce((a, b) => a + b, 0) / reactionsRef.current.length;
      setAvgReactionMs(Math.round(avg));
      setHits((h) => h + 1);
      hitFlashRef.current = 0.85;
      playHitSound();
      spawnTarget(canvasRef.current.width, canvasRef.current.height, mode);
    } else {
      setMisses((m) => m + 1);
    }
  };

  const totalShots = hits + misses;
  const accuracy = totalShots > 0 ? Math.round((hits / totalShots) * 100) : 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FF2A4A] mb-1">
            All-Black Shotgun Aim Trainer
          </p>
          <h1 className="text-2xl md:text-[30px] font-bold tracking-tight text-[#F6F1F2]">
            Arena #000000 &amp; Sensitivity 1:1
          </h1>
          <p className="text-sm text-[#9e8f93] mt-1">
            Crosshair sincronizzato in tempo reale con Crosshair Studio ({activeCrosshair.name}).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            aria-label="Toggle hit audio feedback"
            className="btn-ghost px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-[#FF2A4A]" /> : <VolumeX className="w-3.5 h-3.5" />}
            Audio
          </button>
          <button
            type="button"
            onClick={startSession}
            className="btn-crimson px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            {running ? <RotateCcw className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {running ? 'Ricomincia' : 'Avvia 30s'}
          </button>
        </div>
      </div>

      {/* Mode Selector */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => {
              setMode(m.id);
              if (running && canvasRef.current) {
                spawnTarget(canvasRef.current.width, canvasRef.current.height, m.id);
              }
            }}
            className={`rounded-xl p-3 text-left transition-all cursor-pointer ${
              mode === m.id ? 'cockpit-card-crimson' : 'cockpit-card hover:border-white/20'
            }`}
          >
            <p className="text-xs font-bold text-[#F6F1F2]">{m.label}</p>
            <p className="text-[11px] text-[#8d7d81] mt-0.5">{m.desc}</p>
          </button>
        ))}
      </div>

      {/* Score Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Tempo', value: `${timeLeft}s` },
          { label: 'Colpi a segno', value: hits, accent: true },
          { label: 'Precisione', value: `${accuracy}%` },
          { label: 'Reazione Media', value: `${avgReactionMs} ms` },
        ].map((item) => (
          <div key={item.label} className="cockpit-card rounded-xl px-4 py-2.5">
            <span className="text-[10px] uppercase tracking-wider text-[#8d7d81]">{item.label}</span>
            <p
              className={`font-mono text-xl font-bold mt-0.5 ${
                item.accent ? 'text-[#FF2A4A]' : 'text-[#F6F1F2]'
              }`}
            >
              {item.value}
            </p>
          </div>
        ))}
      </div>

      {/* Pure #000000 Canvas */}
      <div
        className="relative rounded-xl border border-white/[0.12] bg-black overflow-hidden"
        onMouseEnter={() => setPointerPos((p) => ({ ...p, inside: true }))}
        onMouseLeave={() => setPointerPos((p) => ({ ...p, inside: false }))}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          setPointerPos({ x: e.clientX - rect.left, y: e.clientY - rect.top, inside: true });
        }}
      >
        <canvas
          ref={canvasRef}
          data-testid="aim-trainer-canvas"
          width={960}
          height={400}
          onClick={handleCanvasClick}
          className="w-full h-[360px] md:h-[400px] block bg-black cursor-none"
        />
        {pointerPos.inside && (
          <div
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: pointerPos.x, top: pointerPos.y }}
          >
            <CrosshairSvg config={activeCrosshair} size={64} />
          </div>
        )}
        {!running && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/55">
            <p className="text-lg font-bold text-white">
              {timeLeft === 0 ? `Sessione terminata · ${hits} colpi (${accuracy}%)` : 'Arena #000000 pronta'}
            </p>
            <p className="text-xs text-[#a8999d] mt-1">
              Premi &quot;Avvia 30s&quot; in alto a destra per iniziare il riscaldamento shotgun.
            </p>
          </div>
        )}
      </div>

      {/* 1:1 Sensitivity Converter */}
      <div className="cockpit-card rounded-xl p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#F6F1F2]">
              Convertitore Sensibilità 1:1 (cm/360° &amp; eDPI)
            </h2>
            <p className="text-xs text-[#8d7d81]">
              Default competitivo Fortnite: 800 DPI · 5.5% X/Y · ADS {adsMult}% · Scope {scopeMult}%
            </p>
          </div>
          <div className="font-mono text-xs text-[#FF2A4A]">
            {converted.cm360} cm / 360° · eDPI {converted.sourceEdpi}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
          <div>
            <label htmlFor="sens-game" className="block text-[#8d7d81] mb-1">Gioco Sorgente</label>
            <select
              id="sens-game"
              value={sourceGame}
              onChange={(e) => setSourceGame(e.target.value as GameId)}
              className="w-full rounded-lg bg-black/65 border border-white/15 px-2.5 py-1.5 text-white"
            >
              {GAME_SPECS.map((g) => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="sens-dpi" className="block text-[#8d7d81] mb-1">DPI Mouse</label>
            <input
              id="sens-dpi"
              type="number"
              min={100}
              max={6400}
              step={50}
              value={dpi}
              onChange={(e) => setDpi(Math.max(100, Number(e.target.value) || 800))}
              className="w-full rounded-lg bg-black/65 border border-white/15 px-2.5 py-1.5 font-mono text-white"
            />
          </div>
          <div>
            <label htmlFor="sens-val" className="block text-[#8d7d81] mb-1">Sens X/Y</label>
            <input
              id="sens-val"
              type="number"
              min={0.1}
              max={100}
              step={0.1}
              value={sens}
              onChange={(e) => setSens(Math.max(0.1, Number(e.target.value) || 5.5))}
              className="w-full rounded-lg bg-black/65 border border-white/15 px-2.5 py-1.5 font-mono text-white"
            />
          </div>
          <div>
            <label htmlFor="sens-ads" className="block text-[#8d7d81] mb-1">ADS (%)</label>
            <input
              id="sens-ads"
              type="number"
              min={10}
              max={100}
              value={adsMult}
              onChange={(e) => setAdsMult(Number(e.target.value) || 40)}
              className="w-full rounded-lg bg-black/65 border border-white/15 px-2.5 py-1.5 font-mono text-white"
            />
          </div>
          <div>
            <label htmlFor="sens-scope" className="block text-[#8d7d81] mb-1">Scope (%)</label>
            <input
              id="sens-scope"
              type="number"
              min={10}
              max={100}
              value={scopeMult}
              onChange={(e) => setScopeMult(Number(e.target.value) || 40)}
              className="w-full rounded-lg bg-black/65 border border-white/15 px-2.5 py-1.5 font-mono text-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {converted.games.map((g) => (
            <div
              key={g.id}
              className={`rounded-lg px-3 py-2.5 border ${
                g.id === sourceGame
                  ? 'border-[#FF2A4A]/50 bg-[#2a1016]/75'
                  : 'border-white/[0.06] bg-black/50'
              }`}
            >
              <p className="text-[11px] text-[#9e8f93]">{g.name}</p>
              <p className="font-mono text-base font-bold text-[#F6F1F2] mt-0.5">
                {g.sensitivity}
                {g.unitLabel}
              </p>
              <p className="font-mono text-[10px] text-[#756569]">eDPI {g.edpi}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
