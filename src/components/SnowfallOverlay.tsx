import React, { useEffect, useRef } from 'react';

interface SnowfallOverlayProps {
  enabled: boolean;
}

interface Flake {
  x: number;
  y: number;
  r: number;
  speedY: number;
  driftAmp: number;
  driftFreq: number;
  phase: number;
  alpha: number;
}

/**
 * Lightweight, low-CPU white snowfall canvas rendered behind app cards (z-0, pointer-events-none).
 * Works reliably even when Windows animations are reduced (uses gentle slower fall instead of aborting).
 */
export const SnowfallOverlay: React.FC<SnowfallOverlayProps> = ({ enabled }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!enabled) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const speedFactor = prefersReduced ? 0.45 : 1;

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const count = prefersReduced ? 32 : 52;
    const flakes: Flake[] = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 0.9 + Math.random() * 1.9,
      speedY: (16 + Math.random() * 28) * speedFactor,
      driftAmp: 8 + Math.random() * 18,
      driftFreq: 0.3 + Math.random() * 0.55,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.22 + Math.random() * 0.46,
    }));

    let last = performance.now();
    let lastDraw = 0;
    const minFrameMs = 33; // ~30 fps cap for minimal CPU usage

    const tick = (now: number) => {
      if (document.hidden) {
        last = now;
        rafId = requestAnimationFrame(tick);
        return;
      }
      if (now - lastDraw < minFrameMs) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      lastDraw = now;

      const dt = Math.min(0.08, Math.max(0.016, (now - last) / 1000));
      last = now;
      const t = now / 1000;

      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.speedY * dt;
        const x = f.x + Math.sin(t * f.driftFreq + f.phase) * f.driftAmp;
        if (f.y > height + 8) {
          f.y = -8;
          f.x = Math.random() * width;
        }
        ctx.beginPath();
        ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha})`;
        ctx.fill();
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      ctx.clearRect(0, 0, width, height);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      data-testid="snowfall-canvas"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0"
    />
  );
};
