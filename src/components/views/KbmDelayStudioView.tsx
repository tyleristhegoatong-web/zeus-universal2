import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  Keyboard,
  Mouse,
  RotateCcw,
  Sliders,
  Zap,
} from 'lucide-react';
import {
  clampKbmDelaySettings,
  DEFAULT_KBM_DELAY_SETTINGS,
  estimatePollingIntervalMs,
  generateKbmDelayPowerShell,
  KBM_DELAY_PRESETS,
  type CustomKbmDelaySettings,
  type KbmDelayPresetId,
} from '../../lib/kbmDelayConfig';
import { DeviceDelayVisualizer } from '../DeviceDelayVisualizer';

interface KbmDelayStudioViewProps {
  config: CustomKbmDelaySettings;
  onChangeConfig: (next: CustomKbmDelaySettings) => void;
  onApplyConfig: (config: CustomKbmDelaySettings) => Promise<void>;
  onResetDefaults: () => Promise<void>;
  dryRunMode?: boolean;
}

function downloadScript(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const KbmDelayStudioView: React.FC<KbmDelayStudioViewProps> = ({
  config,
  onChangeConfig,
  onApplyConfig,
  onResetDefaults,
  dryRunMode = false,
}) => {
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Live keyboard repeat latency tester state
  const [kbTestKey, setKbTestKey] = useState<string>('—');
  const [kbFirstRepeatMs, setKbFirstRepeatMs] = useState<number | null>(null);
  const [kbRepeatIntervalMs, setKbRepeatIntervalMs] = useState<number | null>(null);
  const [kbHoldMs, setKbHoldMs] = useState<number | null>(null);
  const kbDownTimeRef = useRef<number | null>(null);
  const kbLastRepeatTimeRef = useRef<number | null>(null);
  const kbFirstRepeatCapturedRef = useRef<boolean>(false);

  // Live mouse delay & polling tester state
  const [mouseLiveHz, setMouseLiveHz] = useState<number>(0);
  const [mouseLiveDeltaMs, setMouseLiveDeltaMs] = useState<number | null>(null);
  const [mouseClickHoldMs, setMouseClickHoldMs] = useState<number | null>(null);
  const [mouseDblGapMs, setMouseDblGapMs] = useState<number | null>(null);
  const mouseMovesRef = useRef<number[]>([]);
  const mouseClickDownRef = useRef<number | null>(null);
  const mouseLastClickUpRef = useRef<number | null>(null);

  const updateField = <K extends keyof CustomKbmDelaySettings>(
    key: K,
    value: CustomKbmDelaySettings[K]
  ) => {
    onChangeConfig(clampKbmDelaySettings({ ...config, [key]: value }));
  };

  const applyPreset = (presetId: KbmDelayPresetId) => {
    const preset = KBM_DELAY_PRESETS[presetId];
    onChangeConfig({
      presetId,
      ...preset.settings,
    });
    setStatusBanner(`Preset "${preset.label}" caricato. Premi "Applica Configurazione Delay KBM" per salvare lo snapshot e scrivere i parametri.`);
  };

  const handleApplyClick = async () => {
    setBusy(true);
    try {
      await onApplyConfig(config);
      setStatusBanner(
        dryRunMode
          ? 'Anteprima Dry Run generata nella Dashboard (zero modifiche applicate al PC).'
          : `Configurazione Delay KBM salvata (Backup JSON + Punto di Ripristino Windows pronti · Queue ${config.mouseQueueSize}/${config.keyboardQueueSize} · Delay ${config.keyboardDelay}).`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleResetClick = async () => {
    setBusy(true);
    try {
      await onResetDefaults();
      onChangeConfig({
        presetId: 'win11_default',
        ...KBM_DELAY_PRESETS.win11_default.settings,
      });
      setStatusBanner('Parametri Delay Mouse & Tastiera ripristinati ai default Windows 11.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportPs1 = () => {
    const ps1 = generateKbmDelayPowerShell(config, dryRunMode);
    const filename = dryRunMode
      ? 'apexpulse-kbm-delay-dryrun.ps1'
      : 'apexpulse-kbm-delay-apply.ps1';
    downloadScript(filename, ps1);
    setStatusBanner(`Esportato script Windows PowerShell: ${filename}`);
  };

  const handleTestKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const now = performance.now();
    if (!e.repeat) {
      kbDownTimeRef.current = now;
      kbLastRepeatTimeRef.current = now;
      kbFirstRepeatCapturedRef.current = false;
      setKbTestKey(e.code);
      setKbHoldMs(null);
      return;
    }
    if (!kbFirstRepeatCapturedRef.current && kbDownTimeRef.current !== null) {
      setKbFirstRepeatMs(Math.round((now - kbDownTimeRef.current) * 10) / 10);
      kbFirstRepeatCapturedRef.current = true;
    } else if (kbLastRepeatTimeRef.current !== null) {
      setKbRepeatIntervalMs(Math.round((now - kbLastRepeatTimeRef.current) * 10) / 10);
    }
    kbLastRepeatTimeRef.current = now;
  };

  const handleTestKeyUp = (e: React.KeyboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (kbDownTimeRef.current !== null) {
      setKbHoldMs(Math.round((performance.now() - kbDownTimeRef.current) * 10) / 10);
    }
    kbDownTimeRef.current = null;
  };

  const handleMousePadMove = () => {
    const now = performance.now();
    const arr = mouseMovesRef.current;
    if (arr.length > 0) {
      const dt = now - arr[arr.length - 1];
      if (dt > 0.05 && dt < 200) {
        setMouseLiveDeltaMs(Math.round(dt * 100) / 100);
      }
    }
    arr.push(now);
    const cutoff = now - 1000;
    while (arr.length > 0 && arr[0] < cutoff) {
      arr.shift();
    }
    setMouseLiveHz(arr.length);
  };

  const handleMousePadDown = () => {
    const now = performance.now();
    if (mouseLastClickUpRef.current !== null) {
      const gap = now - mouseLastClickUpRef.current;
      if (gap < 1500) {
        setMouseDblGapMs(Math.round(gap * 10) / 10);
      }
    }
    mouseClickDownRef.current = now;
  };

  const handleMousePadUp = () => {
    const now = performance.now();
    if (mouseClickDownRef.current !== null) {
      setMouseClickHoldMs(Math.round((now - mouseClickDownRef.current) * 10) / 10);
    }
    mouseLastClickUpRef.current = now;
    mouseClickDownRef.current = null;
  };

  const theoreticalIntervalMs = estimatePollingIntervalMs(config.targetPollingHz);

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#e5e5e5] mb-1">
            Modulo 2B · Configuratore Delay Mouse &amp; Tastiera
          </p>
          <h1 className="text-2xl md:text-[30px] font-bold tracking-tight text-white">
            Controllo Precisione Delay Input (KBM Studio)
          </h1>
          <p className="text-sm text-[#a3a3a3] mt-1 max-w-2xl">
            Regola in millisecondi il ritardo di ripetizione tastiera, FilterKeys, code HID del kernel (<span className="font-mono text-white">mouclass</span> / <span className="font-mono text-white">kbdclass</span>), curva cursore 1:1 e polling wireless per azzerare il delay di reazione.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={handleResetClick}
            className="btn-ghost px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#e5e5e5]" />
            Ripristina Default Win11
          </button>

          <button
            type="button"
            onClick={handleExportPs1}
            className="btn-ghost px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#e5e5e5]" />
            Esporta .ps1 KBM Delay
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={handleApplyClick}
            data-testid="kbm-delay-apply-btn"
            className="btn-violet px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            {dryRunMode ? <Eye className="w-3.5 h-3.5" /> : <Zap className="w-3.5 h-3.5" />}
            {dryRunMode ? 'Simula Delay KBM (Dry Run)' : 'Applica Configurazione Delay KBM'}
          </button>
        </div>
      </div>

      {statusBanner && (
        <div
          data-testid="kbm-delay-status-banner"
          className="rounded-xl border border-[#ffffff]/45 bg-[#1f1f1f]/70 px-4 py-3 text-xs text-[#ffffff] flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{statusBanner}</span>
        </div>
      )}

      {/* Presets Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {(Object.keys(KBM_DELAY_PRESETS) as KbmDelayPresetId[]).map((pid) => {
          const item = KBM_DELAY_PRESETS[pid];
          const active = config.presetId === pid;
          return (
            <button
              key={pid}
              type="button"
              onClick={() => applyPreset(pid)}
              data-testid={`kbm-preset-${pid}`}
              className={`rounded-xl p-3.5 text-left border transition-colors cursor-pointer ${
                active
                  ? 'cockpit-card-violet border-[#ffffff]/70'
                  : 'cockpit-card hover:border-white/20'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-white">{item.label}</span>
                {active && (
                  <span className="text-[10px] font-mono text-[#e5e5e5] uppercase tracking-wider">
                    Attivo
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#a3a3a3] mt-1">{item.subtitle}</p>
            </button>
          );
        })}
      </div>
      {/* Interactive Hardware Delay Visualizer (Mouse / Keyboard tabs with central ye. logo) */}
      <DeviceDelayVisualizer config={config} onChangeConfig={onChangeConfig} />

      {/* Main 2-Column Interactive Tuning Studio */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* LEFT: KEYBOARD DELAY & REPEAT */}
        <section className="cockpit-card rounded-2xl p-5 flex flex-col gap-5">
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] pb-3">
            <div className="flex items-center gap-2">
              <Keyboard className="w-4 h-4 text-[#e5e5e5]" />
              <h2 className="text-sm font-bold text-white">
                Tastiera Delay &amp; Repeat (Tastiera)
              </h2>
            </div>
            <span className="font-mono text-[11px] text-[#e5e5e5]">
              kbdclass · Queue {config.keyboardQueueSize}
            </span>
          </div>

          {/* Standard KeyboardDelay 0..3 */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-white">KeyboardDelay (Ritardo Iniziale)</span>
              <span className="font-mono tabular-nums text-[#e5e5e5]">
                Valore {config.keyboardDelay} ({250 * (config.keyboardDelay + 1)} ms)
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {([0, 1, 2, 3] as const).map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => updateField('keyboardDelay', val)}
                  className={`py-2 rounded-lg text-xs font-mono font-bold border cursor-pointer ${
                    config.keyboardDelay === val
                      ? 'bg-white border-[#e5e5e5] text-black'
                      : 'bg-white/[0.03] border-white/10 text-[#a3a3a3] hover:text-white'
                  }`}
                >
                  {val} · {250 * (val + 1)}ms
                </button>
              ))}
            </div>
          </div>

          {/* Standard KeyboardSpeed 0..31 */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="kb-speed-slider" className="font-semibold text-white">
                KeyboardSpeed (Velocità Ripetizione)
              </label>
              <span className="font-mono tabular-nums text-white">
                {config.keyboardSpeed} / 31
              </span>
            </div>
            <input
              id="kb-speed-slider"
              type="range"
              min={0}
              max={31}
              value={config.keyboardSpeed}
              onChange={(e) => updateField('keyboardSpeed', Number(e.target.value))}
              className="w-full accent-[#ffffff] cursor-pointer"
            />
          </div>

          {/* FilterKeys Precision Timer */}
          <div className="rounded-xl bg-[#0a0a0a] border border-white/[0.08] p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-[#e5e5e5]" />
                  FilterKeys Precision Repeat Timer (ms esatti)
                </p>
                <p className="text-[11px] text-[#a3a3a3] mt-0.5">
                  Scavalca il limite Windows a 250 ms usando Flags=59 con AutoRepeatDelay e AutoRepeatRate in millisecondi.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={config.filterKeysFastRepeat}
                aria-label="Attiva FilterKeys Precision Repeat"
                onClick={() => updateField('filterKeysFastRepeat', !config.filterKeysFastRepeat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer shrink-0 whitespace-nowrap ${
                  config.filterKeysFastRepeat
                    ? 'bg-white border-[#e5e5e5] text-black'
                    : 'bg-white/[0.04] border-white/10 text-[#a3a3a3]'
                }`}
              >
                {config.filterKeysFastRepeat ? 'FilterKeys ON' : 'FilterKeys OFF'}
              </button>
            </div>

            {config.filterKeysFastRepeat && config.filterKeysRepeatRateMs < 15 && (
              <div className="rounded-lg bg-amber-950/50 border border-amber-400/40 px-3 py-2 text-[11px] text-amber-200 flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                <span>
                  Repeat Rate sotto 15 ms può causare doppi caratteri quando scrivi in chat; ideale solo durante building/editing veloce.
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <div className="flex justify-between">
                  <span className="text-[#d4d4d4]">Wait Acceptance</span>
                  <span className="font-mono tabular-nums text-white">{config.filterKeysWaitMs} ms</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={config.filterKeysWaitMs}
                  onChange={(e) => updateField('filterKeysWaitMs', Number(e.target.value))}
                  className="w-full accent-[#ffffff] cursor-pointer"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between">
                  <span className="text-[#d4d4d4]">Repeat Delay</span>
                  <span className="font-mono tabular-nums text-white">{config.filterKeysRepeatDelayMs} ms</span>
                </div>
                <input
                  type="range"
                  min={80}
                  max={400}
                  step={10}
                  value={config.filterKeysRepeatDelayMs}
                  onChange={(e) => updateField('filterKeysRepeatDelayMs', Number(e.target.value))}
                  className="w-full accent-[#ffffff] cursor-pointer"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between">
                  <span className="text-[#d4d4d4]">Repeat Rate Interval</span>
                  <span className="font-mono tabular-nums text-white">{config.filterKeysRepeatRateMs} ms</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={60}
                  step={1}
                  value={config.filterKeysRepeatRateMs}
                  onChange={(e) => updateField('filterKeysRepeatRateMs', Number(e.target.value))}
                  className="w-full accent-[#ffffff] cursor-pointer"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between">
                  <span className="text-[#d4d4d4]">Debounce Time</span>
                  <span className="font-mono tabular-nums text-white">{config.filterKeysBounceMs} ms</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={20}
                  step={1}
                  value={config.filterKeysBounceMs}
                  onChange={(e) => updateField('filterKeysBounceMs', Number(e.target.value))}
                  className="w-full accent-[#ffffff] cursor-pointer"
                />
              </label>
            </div>
          </div>

          {/* KeyboardDataQueueSize */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-white">KeyboardDataQueueSize (Buffer Driver kbdclass)</span>
              <span className="font-mono tabular-nums text-[#e5e5e5]">
                {config.keyboardQueueSize} pacchetti
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {([16, 24, 32, 50, 100] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => updateField('keyboardQueueSize', sz)}
                  className={`flex-1 min-w-[54px] py-1.5 rounded-lg text-xs font-mono font-bold border cursor-pointer ${
                    config.keyboardQueueSize === sz
                      ? 'bg-[#1f1f1f] border-[#ffffff] text-white'
                      : 'bg-white/[0.03] border-white/10 text-[#a3a3a3] hover:text-white'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[#737373]">
              Consiglio Tastiera: Attuazione WASD a 0.1 mm + Rapid Trigger ON, queue size 16 pacchetti (richiede riavvio).
            </p>
          </div>

          {/* Interactive Live Keyboard Repeat Tester */}
          <div
            tabIndex={0}
            onKeyDown={handleTestKeyDown}
            onKeyUp={handleTestKeyUp}
            data-testid="keyboard-delay-tester-pad"
            className="rounded-xl border border-dashed border-[#ffffff]/45 bg-[#12091E]/75 p-4 focus:outline-none focus:border-[#e5e5e5] cursor-pointer select-none"
          >
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="font-bold text-white">Tester Latenza Ripetizione Tastiera</span>
              <span className="font-mono text-[#e5e5e5]">Ultimo tasto: {kbTestKey}</span>
            </div>
            <p className="text-[11px] text-[#a3a3a3] mb-3">
              Clicca questo riquadro e tieni premuto un tasto (es. E o W) per misurare dal vivo il ritardo prima ripetizione e l’intervallo ms.
            </p>
            <div className="grid grid-cols-3 gap-2 font-mono text-xs">
              <div className="rounded-lg bg-[#0a0a0a] border border-white/[0.07] p-2">
                <span className="block text-[10px] text-[#737373]">1st Repeat Delay</span>
                <strong className="text-white tabular-nums">
                  {kbFirstRepeatMs !== null ? `${kbFirstRepeatMs} ms` : '—'}
                </strong>
              </div>
              <div className="rounded-lg bg-[#0a0a0a] border border-white/[0.07] p-2">
                <span className="block text-[10px] text-[#737373]">Repeat Interval</span>
                <strong className="text-[#e5e5e5] tabular-nums">
                  {kbRepeatIntervalMs !== null ? `${kbRepeatIntervalMs} ms` : '—'}
                </strong>
              </div>
              <div className="rounded-lg bg-[#0a0a0a] border border-white/[0.07] p-2">
                <span className="block text-[10px] text-[#737373]">Key Hold</span>
                <strong className="text-emerald-400 tabular-nums">
                  {kbHoldMs !== null ? `${kbHoldMs} ms` : '—'}
                </strong>
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT: MOUSE DELAY, POLLING & QUEUE */}
        <section className="cockpit-card rounded-2xl p-5 flex flex-col gap-5">
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] pb-3">
            <div className="flex items-center gap-2">
              <Mouse className="w-4 h-4 text-[#e5e5e5]" />
              <h2 className="text-sm font-bold text-white">
                Mouse Delay, Queue &amp; Polling (Mouse)
              </h2>
            </div>
            <span className="font-mono text-[11px] text-[#e5e5e5] tabular-nums">
              {config.targetPollingHz} Hz · {theoreticalIntervalMs} ms
            </span>
          </div>

          {/* MouseDataQueueSize */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-white">MouseDataQueueSize (Buffer Driver mouclass)</span>
              <span className="font-mono tabular-nums text-[#e5e5e5]">
                {config.mouseQueueSize} pacchetti
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {([12, 16, 24, 32, 50, 100] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => updateField('mouseQueueSize', sz)}
                  className={`flex-1 min-w-[46px] py-1.5 rounded-lg text-xs font-mono font-bold border cursor-pointer ${
                    config.mouseQueueSize === sz
                      ? 'bg-[#1f1f1f] border-[#ffffff] text-white'
                      : 'bg-white/[0.03] border-white/10 text-[#a3a3a3] hover:text-white'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>

          {/* Mouse Polling Hz & Click Debounce */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-white">
                Target USB Polling Rate
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {([1000, 2000, 4000, 8000] as const).map((hz) => (
                  <button
                    key={hz}
                    type="button"
                    onClick={() => updateField('targetPollingHz', hz)}
                    className={`py-1.5 rounded-lg text-[11px] font-mono font-bold border cursor-pointer ${
                      config.targetPollingHz === hz
                        ? 'bg-white border-[#e5e5e5] text-black'
                        : 'bg-white/[0.03] border-white/10 text-[#a3a3a3] hover:text-white'
                    }`}
                  >
                    {hz / 1000}K
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-semibold text-white">
                Target Click Debounce (Firmware Mouse)
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {([0, 1, 2, 4] as const).map((ms) => (
                  <button
                    key={ms}
                    type="button"
                    onClick={() => updateField('clickDebounceMs', ms)}
                    className={`py-1.5 rounded-lg text-[11px] font-mono font-bold border cursor-pointer ${
                      config.clickDebounceMs === ms
                        ? 'bg-[#1f1f1f] border-[#ffffff] text-white'
                        : 'bg-white/[0.03] border-white/10 text-[#a3a3a3] hover:text-white'
                    }`}
                  >
                    {ms} ms
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Hover, DoubleClick & Cursor Sensitivity sliders */}
          <div className="space-y-3 text-xs">
            <label className="block space-y-1">
              <div className="flex justify-between">
                <span className="font-semibold text-white">MouseHoverTime</span>
                <span className="font-mono tabular-nums text-[#e5e5e5]">
                  {config.mouseHoverTimeMs} ms
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={400}
                step={5}
                value={config.mouseHoverTimeMs}
                onChange={(e) => updateField('mouseHoverTimeMs', Number(e.target.value))}
                className="w-full accent-[#ffffff] cursor-pointer"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between">
                <span className="font-semibold text-white">DoubleClickSpeed Window</span>
                <span className="font-mono tabular-nums text-[#e5e5e5]">
                  {config.doubleClickSpeedMs} ms
                </span>
              </div>
              <input
                type="range"
                min={200}
                max={900}
                step={10}
                value={config.doubleClickSpeedMs}
                onChange={(e) => updateField('doubleClickSpeedMs', Number(e.target.value))}
                className="w-full accent-[#ffffff] cursor-pointer"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between">
                <span className="font-semibold text-white">Windows Pointer Notch (MouseSensitivity)</span>
                <span className="font-mono tabular-nums text-white">
                  {config.mouseSensitivityNotch}/20 {config.mouseSensitivityNotch === 10 ? '(6/11 Raw 1:1)' : ''}
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={20}
                step={1}
                value={config.mouseSensitivityNotch}
                onChange={(e) => updateField('mouseSensitivityNotch', Number(e.target.value))}
                className="w-full accent-[#ffffff] cursor-pointer"
              />
            </label>
          </div>

          {/* EPP Off + MarkC DPI Scale */}
          <div className="rounded-xl bg-[#0a0a0a] border border-white/[0.08] p-3.5 flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs text-white cursor-pointer">
              <input
                type="checkbox"
                checked={config.eppOff}
                onChange={(e) => updateField('eppOff', e.target.checked)}
                className="accent-[#ffffff] cursor-pointer"
              />
              <span>Disattiva EPP &amp; Accel 1:1 (MouseSpeed=0)</span>
            </label>

            <div className="flex items-center gap-1.5">
              {([100, 125, 150] as const).map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => updateField('markcScalePct', pct)}
                  className={`px-2.5 py-1 rounded text-[11px] font-mono border cursor-pointer ${
                    config.markcScalePct === pct
                      ? 'bg-[#1f1f1f] border-[#ffffff] text-white'
                      : 'bg-white/[0.03] border-white/10 text-[#a3a3a3]'
                  }`}
                >
                  MarkC {pct}%
                </button>
              ))}
            </div>
          </div>

          {/* Interactive Live Mouse Click & Polling Tester */}
          <div
            onMouseMove={handleMousePadMove}
            onMouseDown={handleMousePadDown}
            onMouseUp={handleMousePadUp}
            data-testid="mouse-delay-tester-pad"
            className="rounded-xl border border-dashed border-[#ffffff]/45 bg-[#12091E]/75 p-4 cursor-crosshair select-none"
          >
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="font-bold text-white">Tester Polling &amp; Click Delay Mouse</span>
              <span className="font-mono text-emerald-400">Live PointerEvents</span>
            </div>
            <p className="text-[11px] text-[#a3a3a3] mb-3">
              Muovi velocemente e clicca in quest’area per verificare la frequenza reale di report, la durata del click e il doppio-click gap.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs">
              <div className="rounded-lg bg-[#0a0a0a] border border-white/[0.07] p-2">
                <span className="block text-[10px] text-[#737373]">Hz Live</span>
                <strong className="text-white tabular-nums">{mouseLiveHz} Hz</strong>
              </div>
              <div className="rounded-lg bg-[#0a0a0a] border border-white/[0.07] p-2">
                <span className="block text-[10px] text-[#737373]">Delta Eventi</span>
                <strong className="text-[#e5e5e5] tabular-nums">
                  {mouseLiveDeltaMs !== null ? `${mouseLiveDeltaMs} ms` : '—'}
                </strong>
              </div>
              <div className="rounded-lg bg-[#0a0a0a] border border-white/[0.07] p-2">
                <span className="block text-[10px] text-[#737373]">Click Hold</span>
                <strong className="text-emerald-400 tabular-nums">
                  {mouseClickHoldMs !== null ? `${mouseClickHoldMs} ms` : '—'}
                </strong>
              </div>
              <div className="rounded-lg bg-[#0a0a0a] border border-white/[0.07] p-2">
                <span className="block text-[10px] text-[#737373]">Double Gap</span>
                <strong className="text-white tabular-nums">
                  {mouseDblGapMs !== null ? `${mouseDblGapMs} ms` : '—'}
                </strong>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

export { DEFAULT_KBM_DELAY_SETTINGS };
