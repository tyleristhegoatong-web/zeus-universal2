import React, { useState } from 'react';
import {
  Cpu,
  Keyboard,
  Layers,
  Mouse,
  ShieldAlert,
  Sparkles,
  Zap,
} from 'lucide-react';
import { estimatePollingIntervalMs, type CustomKbmDelaySettings } from '../lib/kbmDelayConfig';

interface DeviceDelayVisualizerProps {
  config: CustomKbmDelaySettings;
  onChangeConfig: (next: CustomKbmDelaySettings) => void;
}

export function DeviceDelayVisualizer({
  config,
  onChangeConfig,
}: DeviceDelayVisualizerProps) {
  const [deviceTab, setDeviceTab] = useState<'mouse' | 'keyboard'>('mouse');

  return (
    <div className="luxury-glass-card rounded-2xl p-4 sm:p-6 border border-white/[0.09] space-y-4">
      {/* Top Device Tab Switcher matching controller photo reference IMG_4471 */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/[0.07]">
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-2 rounded-xl bg-[#ffffff]/15 text-[#e5e5e5] border border-[#ffffff]/30 shrink-0">
            <Zap className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-white flex items-center gap-2 truncate">
              Hardware Delay Visualizer
              <span className="px-2 py-0.5 rounded text-[9px] font-mono uppercase bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shrink-0">
                0.0 ms Target
              </span>
            </h3>
            <p className="text-[11px] text-[#a3a3a3] truncate">
              Configurazione delay per singolo pulsante e switch magnetici Hall Effect
            </p>
          </div>
        </div>

        {/* 2 Tabs: Mouse & Tastiera */}
        <div className="inline-flex p-1 rounded-xl bg-black/60 border border-white/[0.08] self-stretch sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setDeviceTab('mouse')}
            className={`flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              deviceTab === 'mouse'
                ? 'bg-white text-black shadow-[0_0_15px_rgba(255,255,255,0.12)]'
                : 'text-[#a3a3a3] hover:text-white'
            }`}
          >
            <Mouse className="w-3.5 h-3.5" />
            <span>Mouse</span>
          </button>
          <button
            type="button"
            onClick={() => setDeviceTab('keyboard')}
            className={`flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              deviceTab === 'keyboard'
                ? 'bg-white text-black shadow-[0_0_15px_rgba(255,255,255,0.12)]'
                : 'text-[#a3a3a3] hover:text-white'
            }`}
          >
            <Keyboard className="w-3.5 h-3.5" />
            <span>Apex Pro TKL</span>
          </button>
        </div>
      </div>

      {/* Main Clean Stacked Visual Arena (Fully responsive on mobile and desktop without absolute clipping) */}
      {deviceTab === 'mouse' ? (
        /* ================= MOUSE TAB (Mouse) ================= */
        <div className="rounded-xl bg-gradient-to-b from-[#0e0a16] to-[#07050b] border border-white/[0.06] p-4 sm:p-5 flex flex-col items-center gap-5">
          {/* Top Emblem with "ye." */}
          <div className="flex flex-col items-center">
            <div className="ye-emblem w-14 h-14 rounded-full flex items-center justify-center cursor-pointer transition-transform hover:scale-105 active:scale-95 shadow-[0_0_25px_rgba(255,255,255,0.12)]">
              <span className="font-serif font-black text-lg tracking-tighter text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]">
                ye.
              </span>
            </div>
            <span className="text-[10px] font-mono tracking-widest text-[#d4d4d4] uppercase mt-1">
              Mouse · Zero Delay Wireless
            </span>
          </div>

          {/* Clean Flex Grid of Mouse Buttons & Settings */}
          <div className="w-full max-w-xl grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-black/50 border border-white/[0.08] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-mono uppercase text-[#a3a3a3] truncate">Tasto Sinistro (Fire)</p>
                <p className="text-xs font-bold text-white mt-0.5 truncate">0 ms input diretto</p>
              </div>
              <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 shrink-0">
                {config.clickDebounceMs} ms debounce
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-black/50 border border-white/[0.08] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-mono uppercase text-[#a3a3a3] truncate">Tasto Destro (Aim)</p>
                <p className="text-xs font-bold text-white mt-0.5 truncate">0 ms input diretto</p>
              </div>
              <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 shrink-0">
                {config.clickDebounceMs} ms debounce
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-black/50 border border-white/[0.08] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-mono uppercase text-[#a3a3a3] truncate">Side 1 (Wall / Muro)</p>
                <p className="text-xs font-bold text-white mt-0.5 truncate">Macro Safe Bind</p>
              </div>
              <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-[#1a1a1a] text-neutral-200 border border-[#2a2a2a] shrink-0">
                0 ms delay
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-black/50 border border-white/[0.08] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-mono uppercase text-[#a3a3a3] truncate">Side 2 (Shotgun Slot)</p>
                <p className="text-xs font-bold text-white mt-0.5 truncate">Instant Switch</p>
              </div>
              <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-[#1a1a1a] text-neutral-200 border border-[#2a2a2a] shrink-0">
                0 ms delay
              </span>
            </div>
          </div>

          {/* Polling Rate Card */}
          <div className="w-full max-w-xl p-3.5 rounded-xl bg-gradient-to-r from-[#1f1f1f]/70 via-[#160c24] to-[#1f1f1f]/70 border border-[#ffffff]/40 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-mono text-[#e5e5e5] uppercase font-semibold truncate">Sensore PixArt · Polling Rate</p>
              <p className="text-xs text-white mt-0.5 truncate">Dongle Mouse ad alta frequenza</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="px-3 py-1 rounded-lg text-xs font-mono font-bold bg-white/15 text-white border border-white/40">
                {config.targetPollingHz} Hz
              </span>
              <span className="text-[11px] font-mono text-emerald-400">
                ({estimatePollingIntervalMs(config.targetPollingHz)} ms)
              </span>
            </div>
          </div>
        </div>
      ) : (
        /* ================= KEYBOARD TAB (Tastiera) ================= */
        <div className="rounded-xl bg-gradient-to-b from-[#0e0a16] to-[#07050b] border border-white/[0.06] p-5 flex flex-col items-center gap-5">
          {/* Central "ye." Logo in Header */}
          <div className="flex items-center justify-between w-full max-w-xl px-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-white uppercase tracking-wider font-mono">
                OmniPoint 3.0 HyperMagnetic
              </span>
              <span className="px-2 py-0.5 rounded text-[9px] font-mono uppercase bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                Rapid Trigger 0.1mm
              </span>
            </div>

            <div className="ye-emblem w-10 h-10 rounded-full flex items-center justify-center shadow-[0_0_18px_rgba(255,255,255,0.12)]">
              <span className="font-serif font-black text-sm tracking-tighter text-white">
                ye.
              </span>
            </div>
          </div>

          {/* Key Clusters */}
          <div className="w-full max-w-xl p-4 rounded-xl bg-black/60 border border-white/[0.1] space-y-3">
            <div className="text-center pb-2 border-b border-white/[0.06]">
              <p className="text-[11px] font-mono text-[#a3a3a3] uppercase tracking-wider">
                Cluster Movimento WASD (Attivazione Iper-Rapida 0.2 mm)
              </p>
              <div className="flex items-center justify-center gap-2 mt-2">
                {['W', 'A', 'S', 'D'].map((k) => (
                  <div
                    key={k}
                    className="w-11 h-11 rounded-lg bg-gradient-to-b from-neutral-800 to-neutral-950 border border-neutral-500 flex flex-col items-center justify-center text-white font-bold text-xs shadow-[0_0_12px_rgba(255,255,255,0.12)]"
                  >
                    <span>{k}</span>
                    <span className="text-[8px] font-mono text-emerald-400">0.2mm</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
              <div className="p-2 rounded-lg bg-white/[0.04] border border-white/[0.08]">
                <p className="text-xs font-bold text-white">Q (Wall)</p>
                <p className="text-[9px] font-mono text-emerald-400">0.1 mm · RT</p>
              </div>
              <div className="p-2 rounded-lg bg-white/[0.04] border border-white/[0.08]">
                <p className="text-xs font-bold text-white">E (Edit)</p>
                <p className="text-[9px] font-mono text-emerald-400">0.1 mm · RT</p>
              </div>
              <div className="p-2 rounded-lg bg-white/[0.04] border border-white/[0.08]">
                <p className="text-xs font-bold text-white">R (Reload)</p>
                <p className="text-[9px] font-mono text-emerald-400">0.3 mm</p>
              </div>
              <div className="p-2 rounded-lg bg-white/[0.04] border border-white/[0.08]">
                <p className="text-xs font-bold text-white">F (Use)</p>
                <p className="text-[9px] font-mono text-emerald-400">0.2 mm</p>
              </div>
              <div className="p-2 rounded-lg bg-white/[0.04] border border-white/[0.08] col-span-2 sm:col-span-1">
                <p className="text-xs font-bold text-white">Space</p>
                <p className="text-[9px] font-mono text-emerald-400">0.1 mm</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Motherboard USB Direct Port Recommendation Banner */}
      <div className="p-3.5 rounded-xl bg-gradient-to-r from-[#1a1a1a] via-[#110c1c] to-[#1a1a1a] border border-amber-500/30 flex items-start gap-3">
        <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <div className="text-xs space-y-1">
          <p className="font-bold text-white">
            Consiglio Porte USB Scheda Madre (Zero Jitter Polling Rate):
          </p>
          <p className="text-[#d4d4d4]">
            Collega il dongle della <strong className="text-white">Mouse</strong> e la <strong className="text-white">Tastiera</strong> esclusivamente nelle porte USB posteriori dirette del pannello I/O della scheda madre. Evita hub USB esterni o porte anteriori del case.
          </p>
        </div>
      </div>
    </div>
  );
}
