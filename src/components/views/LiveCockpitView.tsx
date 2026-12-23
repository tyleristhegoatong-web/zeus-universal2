import React from 'react';
import { Activity, ArrowRight, Cpu, Download, Monitor, Radar, ShieldCheck, Zap } from 'lucide-react';
import { Peripheral3DStage } from '../Peripheral3DStage';

interface LiveCockpitViewProps {
  pressedKeys: Set<string>;
  recentKeys: Set<string>;
  mouseButtons: { left: boolean; middle: boolean; right: boolean; back: boolean; forward: boolean };
  mouseVector: { x: number; y: number };
  glowHex: string;
  glowIntensity: number;
  onGlowHexChange: (hex: string) => void;
  onGlowIntensityChange: (val: number) => void;
  kps: number;
  totalKeysPressed: number;
  cps: number;
  mouseReportsPerSec: number;
  rolloverPeak: number;
  appliedCount: number;
  totalTweaks: number;
  activeProfileName: string;
  onNavigate: (tab: string) => void;
  onQuickOptimizeMax: () => Promise<void>;
}

export const LiveCockpitView: React.FC<LiveCockpitViewProps> = ({
  pressedKeys,
  recentKeys,
  mouseButtons,
  mouseVector,
  glowHex,
  glowIntensity,
  onGlowHexChange,
  onGlowIntensityChange,
  kps,
  totalKeysPressed,
  cps,
  mouseReportsPerSec,
  rolloverPeak,
  appliedCount,
  totalTweaks,
  activeProfileName,
  onNavigate,
  onQuickOptimizeMax,
}) => {
  return (
    <div className="flex flex-col gap-5">
      {/* Header matching IMG_4414 */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FF2A4A] mb-1">
            Live Monitor · Winter Edition
          </p>
          <h1 className="text-2xl md:text-[30px] font-bold tracking-tight text-[#F6F1F2] leading-tight">
            Input cockpit 3D
          </h1>
          <p className="text-sm text-[#9e8f93] mt-1 max-w-2xl">
            Modelli 3D interattivi di SteelSeries Tastiera e Mouse su CPU + GPU.
            Ruota liberamente la camera, premi i tasti o clicca il mouse per testarli dal vivo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('input-lab')}
            className="btn-ghost px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Activity className="w-3.5 h-3.5 text-[#ff2a4a]" />
            Input Lab
          </button>
          <button
            type="button"
            onClick={() => onNavigate('tweaks')}
            className="btn-ghost px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Radar className="w-3.5 h-3.5 text-[#ff2a4a]" />
            Scan &amp; optimize
          </button>
          <button
            type="button"
            onClick={() => {
              void onQuickOptimizeMax();
            }}
            className="btn-crimson px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5" />
            1-Click Max Optimize
          </button>
        </div>
      </div>

      {/* 5 Live Metric Tiles */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          { label: 'KEYS / SEC', value: kps, sub: 'live input' },
          { label: 'KEYS PRESSED', value: totalKeysPressed, sub: 'questa sessione' },
          { label: 'CLICKS / SEC', value: cps, sub: 'pulsanti mouse' },
          { label: 'MOUSE REPORTS', value: mouseReportsPerSec, sub: 'report / sec', accent: true },
          { label: 'ROLLOVER PEAK', value: rolloverPeak, sub: 'tasti simultanei' },
        ].map((item) => (
          <div
            key={item.label}
            className="cockpit-card rounded-xl px-4 py-3 flex flex-col justify-between"
          >
            <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#8d7d81]">
              {item.label}
            </span>
            <span
              className={`font-mono text-2xl font-bold mt-1 ${
                item.accent ? 'text-[#FF2A4A]' : 'text-[#F6F1F2]'
              }`}
            >
              {item.value}
            </span>
            <span className="text-[11px] text-[#7c6d71] mt-0.5">{item.sub}</span>
          </div>
        ))}
      </div>

      {/* Centerpiece 3D Interactive Keyboard & Mouse Studio */}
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

      {/* Bottom Quick Action Cards (4 balanced columns) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('tweaks')}
          className="cockpit-card rounded-xl p-4 text-left hover:border-[#E11D48]/45 transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="flex items-center gap-2 text-xs font-semibold text-[#F6F1F2]">
              <Cpu className="w-4 h-4 text-[#FF2A4A]" />
              PC Delay &amp; FPS Tweaks
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-[#7d6d71] group-hover:text-[#FF2A4A] transition-colors" />
          </div>
          <p className="font-mono text-lg font-bold text-[#F6F1F2]">
            {appliedCount} / {totalTweaks}{' '}
            <span className="text-xs font-sans font-normal text-[#9e8f93] ml-1">attivi</span>
          </p>
          <p className="text-xs text-[#88787c] mt-1">
            Audit, diff registro, script .ps1 e backup JSON SHA-256 obbligatorio.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('downloads')}
          className="cockpit-card rounded-xl p-4 text-left hover:border-[#E11D48]/45 transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="flex items-center gap-2 text-xs font-semibold text-[#F6F1F2]">
              <Download className="w-4 h-4 text-[#FF2A4A]" />
              18 App Gratuite &amp; Guide
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-[#7d6d71] group-hover:text-[#FF2A4A] transition-colors" />
          </div>
          <p className="text-lg font-bold text-[#F6F1F2]">18 Tool · winget</p>
          <p className="text-xs text-[#88787c] mt-1">
            Link ufficiali, setup CPU/GPU e video YouTube (zero bloatware).
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('profiles')}
          className="cockpit-card rounded-xl p-4 text-left hover:border-[#E11D48]/45 transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="flex items-center gap-2 text-xs font-semibold text-[#F6F1F2]">
              <ShieldCheck className="w-4 h-4 text-[#FF2A4A]" />
              Profilo Attivo
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-[#7d6d71] group-hover:text-[#FF2A4A] transition-colors" />
          </div>
          <p className="text-lg font-bold text-[#F6F1F2] truncate">{activeProfileName}</p>
          <p className="text-xs text-[#88787c] mt-1">
            100% sicuro Anti-Cheat (EAC / BattlEye / Vanguard) — nessuna DLL injection.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('aim-trainer')}
          className="cockpit-card rounded-xl p-4 text-left hover:border-[#E11D48]/45 transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="flex items-center gap-2 text-xs font-semibold text-[#F6F1F2]">
              <Monitor className="w-4 h-4 text-[#FF2A4A]" />
              Aim Trainer &amp; Crosshair
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-[#7d6d71] group-hover:text-[#FF2A4A] transition-colors" />
          </div>
          <p className="text-lg font-bold text-[#F6F1F2]">108 Preset · 4 Mode</p>
          <p className="text-xs text-[#88787c] mt-1">
            Arena #000000 ad alto refresh e convertitore sensibilità 1:1 (800 DPI).
          </p>
        </button>
      </div>
    </div>
  );
};
