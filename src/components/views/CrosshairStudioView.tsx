import React, { useMemo, useState } from 'react';
import { Copy, Check, Search, Eye, EyeOff } from 'lucide-react';
import {
  CROSSHAIR_CATEGORIES,
  CROSSHAIR_PRESETS,
  decodeCrosshairCode,
  encodeCrosshairCode,
  type CrosshairCategory,
  type CrosshairConfig,
  type CrosshairShape,
} from '../../lib/crosshair';
import { CrosshairSvg } from '../CrosshairSvg';

interface CrosshairStudioViewProps {
  activeCrosshair: CrosshairConfig;
  onChangeCrosshair: (cfg: CrosshairConfig) => void;
  overlayEnabled: boolean;
  onToggleOverlay: () => void;
}

const PREVIEW_BACKGROUNDS = [
  { id: 'black', label: 'Void Black', className: 'bg-black' },
  { id: 'arena', label: 'Dark Boxfight', className: 'bg-gradient-to-br from-[#231914] via-[#171212] to-[#0a0808]' },
  { id: 'sky', label: 'Bright Sky', className: 'bg-gradient-to-b from-[#6ea8d6] to-[#cbe2f2]' },
  { id: 'build', label: 'Wood Build', className: 'bg-gradient-to-br from-[#7c5634] via-[#5e3f24] to-[#3f2916]' },
];

export const CrosshairStudioView: React.FC<CrosshairStudioViewProps> = ({
  activeCrosshair,
  onChangeCrosshair,
  overlayEnabled,
  onToggleOverlay,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'all' | CrosshairCategory>('all');
  const [search, setSearch] = useState('');
  const [previewBg, setPreviewBg] = useState('black');
  const [copied, setCopied] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);

  const exportCode = useMemo(() => encodeCrosshairCode(activeCrosshair), [activeCrosshair]);

  const filteredPresets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return CROSSHAIR_PRESETS.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.colorHex.toLowerCase().includes(q)
      );
    });
  }, [categoryFilter, search]);

  const update = <K extends keyof CrosshairConfig>(key: K, value: CrosshairConfig[K]) => {
    onChangeCrosshair({ ...activeCrosshair, [key]: value });
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(exportCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const handleImport = () => {
    const decoded = decodeCrosshairCode(importText);
    if (!decoded) {
      setImportError('Codice non valido. Usa una stringa APX1 generata da ApexPulse.');
      return;
    }
    setImportError(null);
    onChangeCrosshair(decoded);
    setImportText('');
  };

  const activeBgClass =
    PREVIEW_BACKGROUNDS.find((b) => b.id === previewBg)?.className ?? 'bg-black';

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#e5e5e5] mb-1">
            Modulo 10 · Custom Crosshair
          </p>
          <h1 className="text-2xl md:text-[30px] font-bold tracking-tight text-white">
            {CROSSHAIR_PRESETS.length} preset &amp; overlay builder
          </h1>
          <p className="text-sm text-[#a3a3a3] mt-1 max-w-2xl">
            Finestra trasparente click-through always-on-top (sicura per Anti-Cheat, nessuna iniezione DLL). Hotkey rapida: <span className="font-mono text-white">F8</span>.
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleOverlay}
          className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            overlayEnabled ? 'btn-violet' : 'btn-ghost'
          }`}
        >
          {overlayEnabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          Overlay F8: {overlayEnabled ? 'ON' : 'OFF'}
        </button>
      </div>

      {/* Live Preview + Manual Builder */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-5 flex flex-col gap-3">
          <div className={`relative rounded-xl border border-white/[0.1] h-72 flex items-center justify-center overflow-hidden ${activeBgClass}`}>
            <CrosshairSvg config={activeCrosshair} size={180} />
            <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-[11px] bg-black/65 backdrop-blur-sm border border-white/10 rounded-lg px-3 py-1.5">
              <span className="text-[#F6F1F2] font-medium truncate">{activeCrosshair.name}</span>
              <span className="font-mono text-[#a8999d]">
                {activeCrosshair.resolutionPreset} · ({activeCrosshair.offsetX},{activeCrosshair.offsetY})
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {PREVIEW_BACKGROUNDS.map((bg) => (
              <button
                key={bg.id}
                type="button"
                onClick={() => setPreviewBg(bg.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer border transition-colors ${
                  previewBg === bg.id
                    ? 'border-[#FF2A4A] bg-[#2a1016] text-white'
                    : 'border-white/[0.08] bg-[#120b0d] text-[#9e8f93] hover:text-white'
                }`}
              >
                {bg.label}
              </button>
            ))}
          </div>

          {/* Export / Import */}
          <div className="cockpit-card rounded-xl p-4 flex flex-col gap-3">
            <div>
              <label htmlFor="export-code" className="text-[11px] font-semibold text-[#b7a9ad] block mb-1">
                Stringa export APX1 (sincronizzata con Aim Trainer)
              </label>
              <div className="flex gap-2">
                <input
                  id="export-code"
                  type="text"
                  readOnly
                  value={exportCode}
                  className="flex-1 rounded-lg bg-black/60 border border-white/10 px-2.5 py-1.5 font-mono text-[11px] text-[#e8dde0]"
                />
                <button
                  type="button"
                  onClick={handleCopy}
                  className="btn-crimson px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copiato' : 'Copia'}
                </button>
              </div>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                aria-label="Importa codice APX1"
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder="Incolla codice APX1 per importare…"
                className="flex-1 rounded-lg bg-black/60 border border-white/10 px-2.5 py-1.5 font-mono text-[11px] text-white focus:outline-none focus:border-[#FF2A4A]"
              />
              <button
                type="button"
                onClick={handleImport}
                className="btn-ghost px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
              >
                Importa
              </button>
            </div>
            {importError && <p className="text-[11px] text-[#FF6B81]">{importError}</p>}
          </div>
        </div>

        {/* Manual Parameter Builder */}
        <div className="xl:col-span-7 cockpit-card rounded-xl p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#F6F1F2]">Builder Manuale</h2>
            <div className="flex items-center gap-2">
              <label htmlFor="res-preset" className="text-xs text-[#8d7d81]">Risoluzione:</label>
              <select
                id="res-preset"
                value={activeCrosshair.resolutionPreset}
                onChange={(e) =>
                  update('resolutionPreset', e.target.value === '1680x1080' ? '1680x1080' : '1920x1080')
                }
                className="rounded-md bg-black/70 border border-white/15 px-2 py-1 text-xs font-mono text-white"
              >
                <option value="1920x1080">1920x1080</option>
                <option value="1680x1080">1680x1080 (Stretched)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-xs">
            <div className="col-span-1 sm:col-span-2 flex flex-wrap gap-1.5">
              {(['cross', 'dot', 't_shape', 'circle', 'x_cross', 'brackets'] as CrosshairShape[]).map((sh) => (
                <button
                  key={sh}
                  type="button"
                  onClick={() => update('shape', sh)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize cursor-pointer ${
                    activeCrosshair.shape === sh
                      ? 'bg-[#E11D48] text-white'
                      : 'bg-black/45 border border-white/10 text-[#a39397] hover:text-white'
                  }`}
                >
                  {sh.replace('_', ' ')}
                </button>
              ))}
            </div>

            {[
              { key: 'thickness', label: 'Spessore', min: 0.5, max: 6, step: 0.5 },
              { key: 'lengthX', label: 'Lunghezza X', min: 0, max: 18, step: 0.5 },
              { key: 'lengthY', label: 'Lunghezza Y', min: 0, max: 18, step: 0.5 },
              { key: 'gap', label: 'Gap Centrale', min: 0, max: 14, step: 0.5 },
              { key: 'dotSize', label: 'Dimensione Dot', min: 1, max: 8, step: 0.5 },
              { key: 'outlineThickness', label: 'Spessore Outline', min: 0, max: 3, step: 0.5 },
              { key: 'rotationDeg', label: 'Rotazione (°)', min: -90, max: 90, step: 5 },
              { key: 'opacity', label: 'Opacità', min: 0.2, max: 1, step: 0.05 },
              { key: 'offsetX', label: 'Offset X (px)', min: -20, max: 20, step: 1 },
              { key: 'offsetY', label: 'Offset Y (px)', min: -20, max: 20, step: 1 },
            ].map((ctrl) => (
              <div key={ctrl.key} className="flex flex-col gap-1.5">
                <div className="flex justify-between">
                  <label htmlFor={`xh-${ctrl.key}`} className="text-[#a39397]">{ctrl.label}</label>
                  <span className="font-mono text-[#F6F1F2]">
                    {String(activeCrosshair[ctrl.key as keyof CrosshairConfig])}
                  </span>
                </div>
                <input
                  id={`xh-${ctrl.key}`}
                  type="range"
                  min={ctrl.min}
                  max={ctrl.max}
                  step={ctrl.step}
                  value={Number(activeCrosshair[ctrl.key as keyof CrosshairConfig])}
                  onChange={(e) =>
                    update(ctrl.key as keyof CrosshairConfig, Number(e.target.value) as never)
                  }
                  className="crimson-slider w-full"
                />
              </div>
            ))}

            <div className="flex items-center gap-4 col-span-1 sm:col-span-2 pt-2 border-t border-white/[0.06] flex-wrap">
              <label className="flex items-center gap-2 cursor-pointer text-[#e8dde0]">
                <input
                  type="checkbox"
                  checked={activeCrosshair.dot}
                  onChange={(e) => update('dot', e.target.checked)}
                  className="accent-[#E11D48]"
                />
                Center Dot
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-[#e8dde0]">
                <input
                  type="checkbox"
                  checked={activeCrosshair.outline}
                  onChange={(e) => update('outline', e.target.checked)}
                  className="accent-[#E11D48]"
                />
                Outline Nero
              </label>
              <label className="flex items-center gap-2 text-[#e8dde0]">
                Colore HEX
                <input
                  type="color"
                  value={activeCrosshair.colorHex}
                  onChange={(e) => update('colorHex', e.target.value.toUpperCase())}
                  className="w-7 h-7 rounded bg-transparent border border-white/20 cursor-pointer"
                />
                <span className="font-mono text-xs">{activeCrosshair.colorHex}</span>
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Filter & 108 Presets Grid */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#140d0f] border border-white/[0.07]">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                categoryFilter === 'all' ? 'bg-[#E11D48] text-white' : 'text-[#a39397] hover:text-white'
              }`}
            >
              Tutti ({CROSSHAIR_PRESETS.length})
            </button>
            {CROSSHAIR_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  categoryFilter === cat ? 'bg-[#E11D48] text-white' : 'text-[#a39397] hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-64">
            <Search className="w-3.5 h-3.5 text-[#7c6d71] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              aria-label="Cerca preset crosshair"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cerca preset o HEX…"
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#140d0f] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF2A4A]"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
          {filteredPresets.map((preset) => {
            const isSelected = activeCrosshair.name === preset.name && activeCrosshair.colorHex === preset.colorHex;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onChangeCrosshair(preset)}
                className={`rounded-xl p-3 flex flex-col items-center gap-2 text-center transition-all cursor-pointer ${
                  isSelected ? 'cockpit-card-crimson' : 'cockpit-card hover:border-white/25'
                }`}
              >
                <div className="w-16 h-16 rounded-lg bg-black/85 border border-white/[0.06] flex items-center justify-center">
                  <CrosshairSvg config={preset} size={52} />
                </div>
                <div className="w-full">
                  <p className="text-[11px] font-semibold text-[#F6F1F2] truncate">{preset.name}</p>
                  <p className="text-[10px] text-[#7f7074] truncate">{preset.category}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
