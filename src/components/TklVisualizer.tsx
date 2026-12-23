import React from 'react';

export interface GlowTheme {
  id: string;
  label: string;
  hex: string;
}

export const GLOW_THEMES: GlowTheme[] = [
  { id: 'white', label: 'White', hex: '#F3F4F6' },
  { id: 'red', label: 'Red', hex: '#FF2A4A' },
  { id: 'orange', label: 'Orange', hex: '#F97316' },
  { id: 'yellow', label: 'Yellow', hex: '#EAB308' },
  { id: 'green', label: 'Green', hex: '#22C55E' },
  { id: 'cyan', label: 'Cyan', hex: '#06B6D4' },
  { id: 'blue', label: 'Blue', hex: '#3B82F6' },
  { id: 'purple', label: 'Purple', hex: '#ffffff' },
  { id: 'pink', label: 'Pink', hex: '#EC4899' },
];

interface KeyDef {
  code: string;
  label: string;
  w?: number;
  spacer?: number;
}

const FN_ROW: KeyDef[] = [
  { code: 'Escape', label: 'ESC', w: 1 },
  { code: '_gap1', label: '', spacer: 0.65 },
  { code: 'F1', label: 'F1' },
  { code: 'F2', label: 'F2' },
  { code: 'F3', label: 'F3' },
  { code: 'F4', label: 'F4' },
  { code: '_gap2', label: '', spacer: 0.45 },
  { code: 'F5', label: 'F5' },
  { code: 'F6', label: 'F6' },
  { code: 'F7', label: 'F7' },
  { code: 'F8', label: 'F8' },
  { code: '_gap3', label: '', spacer: 0.45 },
  { code: 'F9', label: 'F9' },
  { code: 'F10', label: 'F10' },
  { code: 'F11', label: 'F11' },
  { code: 'F12', label: 'F12' },
  { code: '_gap4', label: '', spacer: 0.35 },
  { code: 'PrintScreen', label: 'PRT' },
  { code: 'ScrollLock', label: 'SCR' },
  { code: 'Pause', label: 'PAU' },
];

const NUM_ROW: KeyDef[] = [
  { code: 'Backquote', label: '`' },
  { code: 'Digit1', label: '1' },
  { code: 'Digit2', label: '2' },
  { code: 'Digit3', label: '3' },
  { code: 'Digit4', label: '4' },
  { code: 'Digit5', label: '5' },
  { code: 'Digit6', label: '6' },
  { code: 'Digit7', label: '7' },
  { code: 'Digit8', label: '8' },
  { code: 'Digit9', label: '9' },
  { code: 'Digit0', label: '0' },
  { code: 'Minus', label: '-' },
  { code: 'Equal', label: '=' },
  { code: 'Backspace', label: 'BKSP', w: 2 },
  { code: '_gap5', label: '', spacer: 0.35 },
  { code: 'Insert', label: 'INS' },
  { code: 'Home', label: 'HOME' },
  { code: 'PageUp', label: 'PGUP' },
];

const QWERTY_ROW: KeyDef[] = [
  { code: 'Tab', label: 'TAB', w: 1.5 },
  { code: 'KeyQ', label: 'Q' },
  { code: 'KeyW', label: 'W' },
  { code: 'KeyE', label: 'E' },
  { code: 'KeyR', label: 'R' },
  { code: 'KeyT', label: 'T' },
  { code: 'KeyY', label: 'Y' },
  { code: 'KeyU', label: 'U' },
  { code: 'KeyI', label: 'I' },
  { code: 'KeyO', label: 'O' },
  { code: 'KeyP', label: 'P' },
  { code: 'BracketLeft', label: '[' },
  { code: 'BracketRight', label: ']' },
  { code: 'Backslash', label: '\\', w: 1.5 },
  { code: '_gap6', label: '', spacer: 0.35 },
  { code: 'Delete', label: 'DEL' },
  { code: 'End', label: 'END' },
  { code: 'PageDown', label: 'PGDN' },
];

const HOME_ROW: KeyDef[] = [
  { code: 'CapsLock', label: 'CAPS', w: 1.75 },
  { code: 'KeyA', label: 'A' },
  { code: 'KeyS', label: 'S' },
  { code: 'KeyD', label: 'D' },
  { code: 'KeyF', label: 'F' },
  { code: 'KeyG', label: 'G' },
  { code: 'KeyH', label: 'H' },
  { code: 'KeyJ', label: 'J' },
  { code: 'KeyK', label: 'K' },
  { code: 'KeyL', label: 'L' },
  { code: 'Semicolon', label: ';' },
  { code: 'Quote', label: "'" },
  { code: 'Enter', label: 'ENTER', w: 2.25 },
  { code: '_gap7', label: '', spacer: 3.35 },
];

const SHIFT_ROW: KeyDef[] = [
  { code: 'ShiftLeft', label: 'SHIFT', w: 2.25 },
  { code: 'KeyZ', label: 'Z' },
  { code: 'KeyX', label: 'X' },
  { code: 'KeyC', label: 'C' },
  { code: 'KeyV', label: 'V' },
  { code: 'KeyB', label: 'B' },
  { code: 'KeyN', label: 'N' },
  { code: 'KeyM', label: 'M' },
  { code: 'Comma', label: ',' },
  { code: 'Period', label: '.' },
  { code: 'Slash', label: '/' },
  { code: 'ShiftRight', label: 'SHIFT', w: 2.75 },
  { code: '_gap8', label: '', spacer: 1.35 },
  { code: 'ArrowUp', label: '↑' },
  { code: '_gap9', label: '', spacer: 1 },
];

const BOTTOM_ROW: KeyDef[] = [
  { code: 'ControlLeft', label: 'CTRL', w: 1.25 },
  { code: 'MetaLeft', label: 'WIN', w: 1.25 },
  { code: 'AltLeft', label: 'ALT', w: 1.25 },
  { code: 'Space', label: '', w: 6.25 },
  { code: 'AltRight', label: 'ALT', w: 1.25 },
  { code: 'MetaRight', label: 'FN', w: 1.25 },
  { code: 'ContextMenu', label: 'MENU', w: 1.25 },
  { code: 'ControlRight', label: 'CTRL', w: 1.25 },
  { code: '_gap10', label: '', spacer: 0.35 },
  { code: 'ArrowLeft', label: '←' },
  { code: 'ArrowDown', label: '↓' },
  { code: 'ArrowRight', label: '→' },
];

const ALL_ROWS = [FN_ROW, NUM_ROW, QWERTY_ROW, HOME_ROW, SHIFT_ROW, BOTTOM_ROW];

interface TklVisualizerProps {
  pressedKeys: Set<string>;
  recentKeys: Set<string>;
  mouseButtons: { left: boolean; middle: boolean; right: boolean; back: boolean; forward: boolean };
  mouseVector: { x: number; y: number };
  glowHex: string;
  glowIntensity: number;
  onGlowHexChange: (hex: string) => void;
  onGlowIntensityChange: (val: number) => void;
  compact?: boolean;
}

export const TklVisualizer: React.FC<TklVisualizerProps> = ({
  pressedKeys,
  recentKeys,
  mouseButtons,
  mouseVector,
  glowHex,
  glowIntensity,
  onGlowHexChange,
  onGlowIntensityChange,
  compact = false,
}) => {
  const glowAlpha = Math.max(0.08, Math.min(0.85, glowIntensity / 100));
  const radialBg = `radial-gradient(ellipse 68% 68% at 44% 55%, ${glowHex}${Math.round(glowAlpha * 55)
    .toString(16)
    .padStart(2, '0')} 0%, rgba(12, 6, 7, 0.2) 60%, transparent 100%)`;

  const vectorX = Math.max(-34, Math.min(34, mouseVector.x));
  const vectorY = Math.max(-34, Math.min(34, mouseVector.y));

  return (
    <div className="flex flex-col gap-4">
      <div
        className={`relative rounded-xl border border-white/[0.07] bg-[#0B0607]/90 overflow-hidden ${
          compact ? 'p-4 md:p-5' : 'p-5 md:p-7'
        }`}
        style={{ backgroundImage: radialBg }}
      >
        <div className="flex flex-col xl:flex-row items-center justify-between gap-6">
          {/* Interactive SteelSeries Tastiera Deck */}
          <div className="w-full overflow-x-auto pb-1">
            <div
              className="min-w-[680px] max-w-[780px] mx-auto rounded-xl p-3.5 md:p-4 border border-white/[0.09] shadow-2xl"
              style={{
                background: 'linear-gradient(180deg, #171213 0%, #0d090a 100%)',
                boxShadow: `0 18px 46px rgba(0,0,0,0.75), 0 0 42px ${glowHex}${Math.round(glowAlpha * 38)
                  .toString(16)
                  .padStart(2, '0')}`,
              }}
            >
              {/* OLED mini strip + brand cue matching Tastiera */}
              <div className="flex items-center justify-between mb-2.5 px-1">
                <div className="flex items-center gap-2 text-[11px] text-[#9b8c90]">
                  <span className="font-semibold tracking-wider text-[#e9dfe1]">APEX PRO TKL GEN 3</span>
                  <span aria-hidden="true">·</span>
                  <span>Read-only HID</span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className="h-1.5 w-10 rounded-sm border border-white/15 bg-black/90"
                    title="OLED Smart Display"
                    aria-hidden="true"
                  />
                  <span className="font-mono text-[10px] text-[#8d7d81]">TKL 87-KEY</span>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                {ALL_ROWS.map((row, rIdx) => (
                  <div
                    key={rIdx}
                    className={`flex items-center gap-1 ${rIdx === 0 ? 'mb-1.5' : ''}`}
                  >
                    {row.map((key) => {
                      if (key.spacer) {
                        return (
                          <div
                            key={key.code}
                            style={{ flex: key.spacer }}
                            aria-hidden="true"
                          />
                        );
                      }
                      const isActive = pressedKeys.has(key.code);
                      const isRecent = recentKeys.has(key.code);
                      const isWasd =
                        key.code === 'KeyW' ||
                        key.code === 'KeyA' ||
                        key.code === 'KeyS' ||
                        key.code === 'KeyD';
                      return (
                        <div
                          key={key.code}
                          style={{
                            flex: key.w ?? 1,
                            borderColor: isActive
                              ? glowHex
                              : isRecent
                                ? `${glowHex}88`
                                : isWasd
                                  ? `${glowHex}44`
                                  : 'rgba(255,255,255,0.085)',
                            background: isActive
                              ? `linear-gradient(180deg, ${glowHex}55 0%, ${glowHex}22 100%)`
                              : isRecent
                                ? `linear-gradient(180deg, ${glowHex}26 0%, #140d0f 100%)`
                                : 'linear-gradient(180deg, #1b1617 0%, #100c0d 100%)',
                            boxShadow: isActive
                              ? `0 0 14px ${glowHex}99, inset 0 1px 0 rgba(255,255,255,0.35)`
                              : `inset 0 1px 0 rgba(255,255,255,0.05), 0 2px 3px rgba(0,0,0,0.65)`,
                            transform: isActive ? 'translateY(1px)' : 'none',
                          }}
                          className="keycap-surface h-8 md:h-9 rounded-[5px] flex items-center justify-center select-none"
                          title={key.label || key.code}
                        >
                          <span
                            className={`font-mono text-[9px] md:text-[10px] font-medium tracking-tight truncate px-0.5 ${
                              isActive ? 'text-white' : isWasd ? 'text-[#f2e8ea]' : 'text-[#8e8084]'
                            }`}
                          >
                            {key.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Mouse Mouse Silhouette + Live Vector Radar */}
          <div className="flex items-center justify-center gap-6 shrink-0">
            <div className="flex flex-col items-center gap-2">
              <svg
                width="108"
                height="182"
                viewBox="0 0 108 182"
                className="drop-shadow-[0_14px_28px_rgba(0,0,0,0.8)]"
                role="img"
                aria-label="Mouse mouse live button visualizer"
              >
                {/* Mouse body outer shell */}
                <path
                  d="M22 68 C22 24, 34 8, 54 8 C74 8, 86 24, 86 68 L88 124 C88 158, 74 174, 54 174 C34 174, 20 158, 20 124 Z"
                  fill="#130f10"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="1.5"
                />
                {/* Left button */}
                <path
                  d="M52 10 C34 10, 24 25, 23 64 L52 64 Z"
                  fill={mouseButtons.left ? `${glowHex}aa` : '#1a1516'}
                  stroke={mouseButtons.left ? glowHex : 'rgba(255,255,255,0.1)'}
                  strokeWidth="1.2"
                />
                {/* Right button */}
                <path
                  d="M56 10 C74 10, 84 25, 85 64 L56 64 Z"
                  fill={mouseButtons.right ? `${glowHex}aa` : '#1a1516'}
                  stroke={mouseButtons.right ? glowHex : 'rgba(255,255,255,0.1)'}
                  strokeWidth="1.2"
                />
                {/* Scroll wheel */}
                <rect
                  x="49"
                  y="24"
                  width="10"
                  height="26"
                  rx="5"
                  fill={mouseButtons.middle ? glowHex : '#0a0708'}
                  stroke={mouseButtons.middle ? '#ffffff' : 'rgba(255,255,255,0.22)'}
                  strokeWidth="1.2"
                />
                {/* Side forward button */}
                <rect
                  x="15"
                  y="68"
                  width="5"
                  height="22"
                  rx="2.5"
                  fill={mouseButtons.forward ? glowHex : '#251e20'}
                  stroke={mouseButtons.forward ? '#ffffff' : 'rgba(255,255,255,0.14)'}
                />
                {/* Side back button */}
                <rect
                  x="15"
                  y="95"
                  width="5"
                  height="22"
                  rx="2.5"
                  fill={mouseButtons.back ? glowHex : '#251e20'}
                  stroke={mouseButtons.back ? '#ffffff' : 'rgba(255,255,255,0.14)'}
                />
                {/* Subtle emblem */}
                <text
                  x="54"
                  y="134"
                  textAnchor="middle"
                  fill={glowHex}
                  fontSize="12"
                  fontWeight="700"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                  opacity="0.88"
                >
                  S2
                </text>
              </svg>
              <span className="font-mono text-[10px] text-[#8d7d81]">SUPERSTRIKE 2</span>
            </div>

            {/* Mouse Vector Radar Reticle */}
            <div className="flex flex-col items-center gap-2">
              <div className="relative w-28 h-28 rounded-full border border-white/[0.1] bg-black/50 flex items-center justify-center overflow-hidden">
                <div className="absolute inset-4 rounded-full border border-white/[0.06]" />
                <div className="absolute inset-8 rounded-full border border-white/[0.06]" />
                <div className="absolute inset-x-0 top-1/2 h-px bg-white/[0.07]" />
                <div className="absolute inset-y-0 left-1/2 w-px bg-white/[0.07]" />
                <div
                  className="w-2.5 h-2.5 rounded-full transition-transform duration-75"
                  style={{
                    backgroundColor: glowHex,
                    boxShadow: `0 0 12px ${glowHex}`,
                    transform: `translate(${vectorX}px, ${vectorY}px)`,
                  }}
                />
              </div>
              <span className="font-mono text-[10px] text-[#8d7d81]">VECTOR</span>
            </div>
          </div>
        </div>

        {/* Bottom Glow Color Switcher Bar matching reference IMG_4414 / IMG_4416 */}
        <div className="mt-5 pt-4 border-t border-white/[0.06] flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex flex-wrap items-center justify-center gap-2.5" role="group" aria-label="Visualizer glow color">
            {GLOW_THEMES.map((theme) => {
              const selected = theme.hex.toLowerCase() === glowHex.toLowerCase();
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => onGlowHexChange(theme.hex)}
                  aria-label={`Set visualizer glow to ${theme.label}`}
                  className={`flex flex-col items-center gap-1 px-1.5 py-1 rounded-md transition-colors cursor-pointer ${
                    selected ? 'bg-white/[0.07]' : 'hover:bg-white/[0.04]'
                  }`}
                >
                  <span
                    className={`w-3.5 h-3.5 rounded-full transition-transform ${
                      selected ? 'scale-110 ring-2 ring-white/80 ring-offset-2 ring-offset-[#120b0d]' : ''
                    }`}
                    style={{
                      backgroundColor: theme.hex,
                      boxShadow: selected ? `0 0 12px ${theme.hex}` : undefined,
                    }}
                  />
                  <span className="text-[9px] font-medium uppercase tracking-wider text-[#9d8d91]">
                    {theme.label}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 w-full sm:w-56">
            <label htmlFor="glow-intensity" className="text-[11px] text-[#9d8d91] whitespace-nowrap">
              Glow
            </label>
            <input
              id="glow-intensity"
              type="range"
              min={15}
              max={100}
              value={glowIntensity}
              onChange={(e) => onGlowIntensityChange(Number(e.target.value))}
              className="crimson-slider w-full"
            />
            <span className="font-mono text-xs text-[#e5dce0] w-8 text-right">{glowIntensity}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
