import React, { useMemo, useRef, useState } from 'react';
import { Download, Play, RotateCcw, Square, AlertCircle, CheckCircle2, MousePointerClick, Keyboard } from 'lucide-react';
import {
  computeInputStatsFromDeltas,
  formatSamplesAsCsv,
  isChatterClick,
  type TimingSample,
} from '../../lib/inputMath';

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const InputLabView: React.FC = () => {
  const [testing, setTesting] = useState(false);
  const [deviceTab, setDeviceTab] = useState<'mouse' | 'keyboard'>('mouse');
  const [samples, setSamples] = useState<TimingSample[]>([]);
  const [hzHistory, setHzHistory] = useState<number[]>([]);
  const [chatterCount, setChatterCount] = useState(0);
  const [clickCount, setClickCount] = useState(0);
  const [wheelSteps, setWheelSteps] = useState(0);
  const [rolloverPeak, setRolloverPeak] = useState(0);

  const lastPointerMsRef = useRef<number | null>(null);
  const lastClickMsRef = useRef<Record<number, number>>({});
  const activeKeysRef = useRef<Set<string>>(new Set());
  const windowTimestampsRef = useRef<number[]>([]);

  const stats = useMemo(() => {
    const deltas = samples.map((s) => s.deltaUs);
    return computeInputStatsFromDeltas(deltas, samples.length, chatterCount, rolloverPeak);
  }, [samples, chatterCount, rolloverPeak]);

  const startTest = () => {
    setSamples([]);
    setHzHistory([]);
    setChatterCount(0);
    setClickCount(0);
    setWheelSteps(0);
    setRolloverPeak(0);
    lastPointerMsRef.current = null;
    lastClickMsRef.current = {};
    activeKeysRef.current.clear();
    windowTimestampsRef.current = [];
    setTesting(true);
  };

  const stopTest = () => {
    setTesting(false);
  };

  const recordRateSample = (nowMs: number) => {
    const arr = windowTimestampsRef.current;
    arr.push(nowMs);
    while (arr.length > 0 && nowMs - arr[0] > 250) {
      arr.shift();
    }
    const instantHz = arr.length * 4;
    setHzHistory((prev) => [...prev.slice(-79), instantHz]);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!testing || deviceTab !== 'mouse') return;
    const native = e.nativeEvent as PointerEvent;
    const events: Array<{ timeStamp: number }> =
      typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : [native];
    const nextSamples: TimingSample[] = [];
    for (const ev of events) {
      const now = ev.timeStamp || performance.now();
      const prev = lastPointerMsRef.current;
      const deltaUs = prev !== null ? (now - prev) * 1000 : 0;
      lastPointerMsRef.current = now;
      if (deltaUs > 0) {
        nextSamples.push({
          timestampMs: now,
          deltaUs,
          device: 'mouse',
          code: 'move',
        });
      }
      recordRateSample(now);
    }
    if (nextSamples.length > 0) {
      setSamples((prev) => [...prev.slice(-1499), ...nextSamples]);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (deviceTab !== 'keyboard') return;
    if (e.repeat) return;
    const now = e.timeStamp || performance.now();
    activeKeysRef.current.add(e.code);
    if (activeKeysRef.current.size > rolloverPeak) {
      setRolloverPeak(activeKeysRef.current.size);
    }
    if (testing) {
      const prev = lastPointerMsRef.current;
      const deltaUs = prev !== null ? (now - prev) * 1000 : 0;
      lastPointerMsRef.current = now;
      setSamples((prevArr) => [
        ...prevArr.slice(-1499),
        { timestampMs: now, deltaUs, device: 'keyboard', code: `${e.code}_down` },
      ]);
      recordRateSample(now);
    }
  };

  const handleKeyUp = (e: React.KeyboardEvent<HTMLDivElement>) => {
    activeKeysRef.current.delete(e.code);
  };

  const handleMouseButtonDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const now = e.timeStamp || performance.now();
    const prevClick = lastClickMsRef.current[e.button];
    if (isChatterClick(prevClick, now, 40)) {
      setChatterCount((c) => c + 1);
    }
    lastClickMsRef.current[e.button] = now;
    setClickCount((c) => c + 1);
    if (testing) {
      setSamples((prev) => [
        ...prev.slice(-1499),
        { timestampMs: now, deltaUs: prevClick ? (now - prevClick) * 1000 : 0, device: 'mouse_button', code: `btn_${e.button}_down` },
      ]);
    }
  };

  const handleWheel = () => {
    setWheelSteps((w) => w + 1);
  };

  // Build SVG oscilloscope path matching IMG_4417
  const oscPath = useMemo(() => {
    if (hzHistory.length < 2) return '';
    const maxHz = Math.max(250, ...hzHistory);
    return hzHistory
      .map((val, idx) => {
        const x = (idx / Math.max(1, hzHistory.length - 1)) * 700;
        const y = 136 - (val / maxHz) * 116;
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  }, [hzHistory]);

  return (
    <div className="flex flex-col gap-6">
      {/* Header matching IMG_4419 */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FF2A4A] mb-1">
            Input Lab
          </p>
          <h1 className="text-2xl md:text-[30px] font-bold tracking-tight text-[#F6F1F2]">
            Test real input
          </h1>
          <p className="text-sm text-[#9e8f93] mt-1 max-w-2xl">
            Analisi timestamp ad alta risoluzione (microsecondi), deviazione standard jitter, chatter/doppio click &lt; 40 ms ed export CSV/JSON.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center p-1 rounded-lg bg-[#140d0f] border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setDeviceTab('mouse')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                deviceTab === 'mouse' ? 'bg-[#E11D48] text-white' : 'text-[#a39397] hover:text-white'
              }`}
            >
              <MousePointerClick className="w-3.5 h-3.5" />
              Mouse
            </button>
            <button
              type="button"
              onClick={() => setDeviceTab('keyboard')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                deviceTab === 'keyboard' ? 'bg-[#E11D48] text-white' : 'text-[#a39397] hover:text-white'
              }`}
            >
              <Keyboard className="w-3.5 h-3.5" />
              Keyboard
            </button>
          </div>
          <button
            type="button"
            onClick={() =>
              triggerDownload(
                `apexpulse-input-${deviceTab}.csv`,
                formatSamplesAsCsv(samples),
                'text/csv'
              )
            }
            disabled={samples.length === 0}
            className="btn-ghost px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={() =>
              triggerDownload(
                `apexpulse-input-${deviceTab}.json`,
                JSON.stringify({ stats, samples }, null, 2),
                'application/json'
              )
            }
            disabled={samples.length === 0}
            className="btn-ghost px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            JSON
          </button>
        </div>
      </div>

      {/* Main Polling Test Arena + Device Compatibility Sidebar matching IMG_4417/4419 */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8 flex flex-col gap-4">
          <div
            tabIndex={0}
            onPointerMove={handlePointerMove}
            onKeyDown={handleKeyDown}
            onKeyUp={handleKeyUp}
            className={`cockpit-card rounded-xl p-5 flex flex-col gap-4 outline-none focus-visible:ring-2 focus-visible:ring-[#FF2A4A] ${
              testing ? 'cockpit-card-crimson cursor-crosshair' : ''
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[#F6F1F2]">
                  {deviceTab === 'mouse'
                    ? 'Polling-rate tester · Mouse'
                    : 'Report consistency tester · Tastiera'}
                </h2>
                <p className="text-xs text-[#8d7d81] mt-0.5">
                  {deviceTab === 'mouse'
                    ? 'Premi Start test e muovi il mouse in cerchi continui all’interno di questo riquadro.'
                    : 'Premi Start test, clicca nel riquadro e digita rapidamente per misurare rollover e intervallo tasti.'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {!testing ? (
                  <button
                    type="button"
                    onClick={startTest}
                    className="btn-crimson px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Start test
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopTest}
                    className="btn-ghost px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 border-[#FF2A4A]/60 text-[#FF2A4A] cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5" />
                    Stop test
                  </button>
                )}
              </div>
            </div>

            {/* Waveform Oscilloscope matching IMG_4417 */}
            <div className="rounded-lg bg-black/75 border border-white/[0.06] p-3">
              <div className="flex items-center justify-between text-[11px] text-[#8d7d81] mb-2">
                <span>Live polling rate oscilloscope</span>
                <span className="font-mono text-[#FF2A4A]">
                  {stats.pollingHzAvg > 0 ? `${stats.pollingHzAvg} Hz avg` : 'waiting input'}
                </span>
              </div>
              <svg
                viewBox="0 0 700 150"
                className="w-full h-36 overflow-visible"
                role="img"
                aria-label="Real-time polling rate waveform"
              >
                {[30, 65, 100, 136].map((y) => (
                  <line
                    key={y}
                    x1="0"
                    y1={y}
                    x2="700"
                    y2={y}
                    stroke="rgba(255,255,255,0.06)"
                    strokeDasharray="4 4"
                  />
                ))}
                {oscPath ? (
                  <path
                    d={oscPath}
                    fill="none"
                    stroke="#FF2A4A"
                    strokeWidth="2.2"
                    strokeLinejoin="round"
                    style={{ filter: 'drop-shadow(0 0 6px rgba(255,42,74,0.65))' }}
                  />
                ) : (
                  <text
                    x="350"
                    y="80"
                    textAnchor="middle"
                    fill="#6e5e62"
                    fontSize="12"
                    fontFamily="Plus Jakarta Sans, sans-serif"
                  >
                    Premi Start test e genera eventi reali
                  </text>
                )}
              </svg>
            </div>

            {/* Numeric Telemetry Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Polling Avg / Peak', value: `${stats.pollingHzAvg} / ${stats.pollingHzPeak}`, unit: 'Hz' },
                { label: 'Intervallo Avg', value: `${stats.intervalAvgUs}`, unit: 'µs' },
                { label: 'Min / Max', value: `${stats.intervalMinUs} / ${stats.intervalMaxUs}`, unit: 'µs' },
                { label: 'Jitter (Std Dev)', value: `${stats.jitterStdDevUs}`, unit: 'µs' },
              ].map((m) => (
                <div key={m.label} className="rounded-lg bg-[#0d0709] border border-white/[0.06] px-3 py-2.5">
                  <p className="text-[10px] uppercase tracking-wider text-[#8d7d81]">{m.label}</p>
                  <p className="font-mono text-sm font-bold text-[#F6F1F2] mt-1">
                    {m.value} <span className="text-[10px] text-[#9e8f93]">{m.unit}</span>
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Mouse button & wheel chatter test matching IMG_4419 bottom card */}
          <div
            onMouseDown={handleMouseButtonDown}
            onWheel={handleWheel}
            onContextMenu={(e) => e.preventDefault()}
            className="cockpit-card rounded-xl p-5 select-none"
          >
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-sm font-semibold text-[#F6F1F2]">
                  Mouse button &amp; chatter test (&lt; 40 ms)
                </h2>
                <p className="text-xs text-[#8d7d81]">
                  Clicca ripetutamente tasto sinistro, destro, laterali o scorri la rotellina in questa area.
                </p>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setClickCount(0);
                  setChatterCount(0);
                  setWheelSteps(0);
                }}
                className="btn-ghost px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-lg bg-black/55 border border-white/[0.06] p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#8d7d81]">Clicks totali</span>
                <p className="font-mono text-2xl font-bold text-[#F6F1F2] mt-1">{clickCount}</p>
              </div>
              <div className="rounded-lg bg-black/55 border border-white/[0.06] p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#8d7d81]">Double-click risk</span>
                <p
                  className={`font-mono text-2xl font-bold mt-1 ${
                    chatterCount > 0 ? 'text-[#FF2A4A]' : 'text-emerald-400'
                  }`}
                >
                  {chatterCount}
                </p>
                <span className="text-[10px] text-[#7c6d71]">re-press &lt; 40 ms</span>
              </div>
              <div className="rounded-lg bg-black/55 border border-white/[0.06] p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#8d7d81]">Wheel steps</span>
                <p className="font-mono text-2xl font-bold text-[#F6F1F2] mt-1">{wheelSteps}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Compatibility & Hardware Info matching IMG_4417/4418 */}
        <div className="xl:col-span-4 flex flex-col gap-4">
          <div className="cockpit-card rounded-xl p-5">
            <h2 className="text-sm font-semibold text-[#F6F1F2] mb-3">Compatibility &amp; Mode</h2>
            <div className="flex flex-col gap-3 text-xs">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[#F6F1F2]">SteelSeries Tastiera</p>
                  <p className="text-[#9e8f93] mt-0.5">
                    Solo lettura HID/polling. Rapid Trigger e actuation gestiti dal software proprietario (SteelSeries GG non alterato).
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[#F6F1F2]">Mouse</p>
                  <p className="text-[#9e8f93] mt-0.5">
                    Solo lettura HID/polling e test jitter/chatter in microsecondi. Nessun driver invasivo applicato.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5 pt-2 border-t border-white/[0.06]">
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-amber-200">Controllo USB Hub &amp; Risparmio Energetico</p>
                  <p className="text-[#9e8f93] mt-0.5">
                    Collegare ricevitore e tastiera direttamente alle porte posteriori della scheda madre. Su browser il polling è limitato dal refresh rate del display; il backend Rust (<code className="text-[#f0c7d0]">WM_INPUT + QPC</code>) legge ogni pacchetto USB nativo fino a 8000 Hz.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="cockpit-card rounded-xl p-5">
            <h2 className="text-sm font-semibold text-[#F6F1F2] mb-2">Session Diagnostics</h2>
            <dl className="divide-y divide-white/[0.06] text-xs">
              <div className="py-2 flex justify-between">
                <dt className="text-[#8d7d81]">Eventi campionati</dt>
                <dd className="font-mono text-[#F6F1F2]">{stats.totalEvents}</dd>
              </div>
              <div className="py-2 flex justify-between">
                <dt className="text-[#8d7d81]">Report persi stimati</dt>
                <dd className="font-mono text-[#F6F1F2]">{stats.missedReportsEstimate}</dd>
              </div>
              <div className="py-2 flex justify-between">
                <dt className="text-[#8d7d81]">Rollover picco</dt>
                <dd className="font-mono text-[#F6F1F2]">{stats.rolloverPeak} tasti</dd>
              </div>
              <div className="py-2 flex justify-between">
                <dt className="text-[#8d7d81]">Soglia chatter</dt>
                <dd className="font-mono text-[#F6F1F2]">&lt; 40.0 ms</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
};
