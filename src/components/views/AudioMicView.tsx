import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Headphones,
  Mic,
  MicOff,
  Music,
  Play,
  RotateCcw,
  Sliders,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { MODULE_TWEAKS, type ModuleTweakDef } from '../../data/tweakModules';
import { ModuleTweakList } from '../ModuleTweakList';

interface AudioMicViewProps {
  appliedTweakIds: string[];
  onToggleTweak: (tweak: ModuleTweakDef, nextState: boolean) => void;
  onRestoreTweak: (tweak: ModuleTweakDef) => void;
  onRestoreModule: (moduleIds: string[]) => void;
  dryRunMode: boolean;
}

const EQ_BANDS = [
  { freq: '64 Hz', defaultGain: -5.0, label: 'Sub-bass (Esplosioni)', color: '#ffffff' },
  { freq: '125 Hz', defaultGain: -3.5, label: 'Bassi (Muri/Rumble)', color: '#ffffff' },
  { freq: '250 Hz', defaultGain: -2.0, label: 'Bassi medi (Casse)', color: '#e5e5e5' },
  { freq: '500 Hz', defaultGain: 0.0, label: 'Medi bassi', color: '#e5e5e5' },
  { freq: '1 kHz', defaultGain: 1.0, label: 'Medi vocali', color: '#f5f5f5' },
  { freq: '2 kHz', defaultGain: 4.0, label: 'Passi legno/terra', color: '#10b981' },
  { freq: '4 kHz', defaultGain: 5.0, label: 'Passi metallo/crunch', color: '#10b981' },
  { freq: '8 kHz', defaultGain: 3.0, label: 'Shield crack & reload', color: '#38bdf8' },
  { freq: '16 kHz', defaultGain: 0.5, label: 'Aria & dettaglio', color: '#38bdf8' },
];

export function AudioMicView({
  appliedTweakIds,
  onToggleTweak,
  onRestoreTweak,
  onRestoreModule,
  dryRunMode,
}: AudioMicViewProps) {
  const audioTweaks = MODULE_TWEAKS.filter((t) => t.moduleId === 'audio');
  const appliedCount = audioTweaks.filter((t) => appliedTweakIds.includes(t.id)).length;

  // EQ state
  const [eqGains, setEqGains] = useState<number[]>(EQ_BANDS.map((b) => b.defaultGain));
  const [copiedEq, setCopiedEq] = useState(false);

  // Audio stereo test states
  const [playingStereo, setPlayingStereo] = useState<'left' | 'right' | 'both' | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  // Mic test states
  const [micActive, setMicActive] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const [isPlayingRecording, setIsPlayingRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const animFrameRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const toneTimeoutRef = useRef<number | null>(null);
  const recordTimeoutRef = useRef<number | null>(null);
  const copyTimeoutRef = useRef<number | null>(null);
  const recordedUrlRef = useRef<string | null>(null);

  const getAudioContext = () => {
    if (!audioCtxRef.current) {
      const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtxRef.current = new AudioContextClass();
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume();
    }
    return audioCtxRef.current;
  };

  const playTone = (side: 'left' | 'right' | 'both') => {
    try {
      const ctx = getAudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const panner = ctx.createStereoPanner();

      const freq = side === 'left' ? 520 : side === 'right' ? 880 : 660;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);

      const panValue = side === 'left' ? -1 : side === 'right' ? 1 : 0;
      panner.pan.setValueAtTime(panValue, ctx.currentTime);

      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.25, ctx.currentTime + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.65);

      osc.connect(panner);
      panner.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.7);

      setPlayingStereo(side);
      if (toneTimeoutRef.current !== null) window.clearTimeout(toneTimeoutRef.current);
      toneTimeoutRef.current = window.setTimeout(() => setPlayingStereo(null), 700);
    } catch {
      // Audio autoplay restrictions fallback
    }
  };

  // Mic Live Visualizer via getUserMedia
  const toggleMicMonitor = async () => {
    if (micActive) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
      setMicActive(false);
      setMicLevel(0);
      return;
    }

    setMicError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      streamRef.current = stream;

      const ctx = getAudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const buffer = new Uint8Array(analyser.frequencyBinCount);
      setMicActive(true);

      const checkVolume = () => {
        analyser.getByteFrequencyData(buffer);
        let sum = 0;
        for (let i = 0; i < buffer.length; i++) {
          sum += buffer[i];
        }
        const avg = sum / buffer.length;
        const normalized = Math.min(100, Math.round((avg / 128) * 100));
        setMicLevel(normalized);
        animFrameRef.current = requestAnimationFrame(checkVolume);
      };
      checkVolume();
    } catch (err) {
      setMicError('Impossibile accedere al microfono nel browser (verifica permessi).');
      setMicActive(false);
    }
  };

  // 4-second voice record & playback
  const startRecordingTest = async () => {
    try {
      const stream =
        streamRef.current ||
        (await navigator.mediaDevices.getUserMedia({ audio: true }));
      streamRef.current = stream;

      audioChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        if (recordedUrlRef.current) {
          URL.revokeObjectURL(recordedUrlRef.current);
        }
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const url = URL.createObjectURL(audioBlob);
        recordedUrlRef.current = url;
        setRecordedAudioUrl(url);
        setIsRecording(false);
      };

      recorder.start();
      setIsRecording(true);

      if (recordTimeoutRef.current !== null) window.clearTimeout(recordTimeoutRef.current);
      recordTimeoutRef.current = window.setTimeout(() => {
        if (recorder.state === 'recording') {
          recorder.stop();
        }
      }, 4000);
    } catch {
      setMicError('Registrazione microfono non disponibile.');
      setIsRecording(false);
    }
  };

  const playRecordedVoice = () => {
    if (!recordedAudioUrl) return;
    const audio = new Audio(recordedAudioUrl);
    setIsPlayingRecording(true);
    audio.onended = () => setIsPlayingRecording(false);
    audio.play().catch(() => {
      setIsPlayingRecording(false);
      setMicError('Riproduzione audio bloccata dal browser.');
    });
  };

  useEffect(() => {
    return () => {
      if (toneTimeoutRef.current !== null) window.clearTimeout(toneTimeoutRef.current);
      if (recordTimeoutRef.current !== null) window.clearTimeout(recordTimeoutRef.current);
      if (copyTimeoutRef.current !== null) window.clearTimeout(copyTimeoutRef.current);
      if (recordedUrlRef.current) {
        URL.revokeObjectURL(recordedUrlRef.current);
        recordedUrlRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  const handleCopyApoConfig = () => {
    const apo = [
      '# ApexPulse Universal — Equalizer APO Preset "Passi Fortnite" (Razer BlackShark V2)',
      'Preamp: -2.0 dB',
      ...EQ_BANDS.map((b, i) => `GraphicEQ: ${b.freq.replace(' ', '')} ${eqGains[i].toFixed(1)}`),
    ].join('\r\n');

    navigator.clipboard?.writeText(apo).catch(() => {});
    setCopiedEq(true);
    if (copyTimeoutRef.current !== null) window.clearTimeout(copyTimeoutRef.current);
    copyTimeoutRef.current = window.setTimeout(() => setCopiedEq(false), 2000);
  };

  const handleResetEq = () => {
    setEqGains(EQ_BANDS.map((b) => b.defaultGain));
  };

  return (
    <div className="space-y-6">
      {/* Header View */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-[#ffffff]/15 text-[#e5e5e5] border border-[#ffffff]/30">
              Modulo 12 · Audio &amp; Mic Suite
            </span>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
              100% EAC Safe
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Razer BlackShark V2 &amp; Footsteps Optimizer
          </h1>
          <p className="text-xs sm:text-sm text-[#a3a3a3] max-w-2xl mt-1 leading-relaxed">
            Ottimizzazione hardware per Razer BlackShark V2 (scheda audio USB DAC) e microfono HyperClear Cardioid: campionamento studio 48 kHz / 24 bit, curve EQ dedicate ai passi di Fortnite, zero delay DSP e controllo canali WASAPI.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onRestoreModule(audioTweaks.map((t) => t.id))}
            className="btn-ghost px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#a3a3a3]" />
            Ripristina Audio
          </button>
        </div>
      </div>

      {/* Hardware Status Card with Image */}
      <div className="luxury-glass-card rounded-2xl p-5 sm:p-6 border border-white/[0.1] relative overflow-hidden">
        <div className="flex flex-col lg:flex-row items-center gap-6">
          <div className="w-full lg:w-64 h-48 sm:h-52 rounded-xl overflow-hidden bg-black/40 border border-white/[0.08] relative shrink-0 flex items-center justify-center p-2">
            <img
              src="/assets/images/razer_blackshark_v2.jpg"
              alt="Razer BlackShark V2 Gaming Headset con USB Sound Card"
              className="w-full h-full object-contain filter drop-shadow-[0_10px_25px_rgba(0,0,0,0.8)]"
              onError={(e) => {
                // Fallback icon if image path takes a second to sync
                e.currentTarget.style.display = 'none';
              }}
            />
            <div className="absolute top-2 left-2 px-2 py-0.5 rounded text-[9px] font-mono uppercase bg-black/75 text-emerald-400 border border-emerald-500/30 backdrop-blur-md">
              USB Sound Card DAC
            </div>
          </div>

          <div className="flex-1 min-w-0 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <Headphones className="w-4 h-4 text-[#ffffff]" />
                  Razer BlackShark V2 USB Audio Endpoint
                </h3>
                <p className="text-xs text-[#a3a3a3]">
                  Driver: <span className="text-[#ffffff] font-mono">RzAudio.sys (Windows 11 WASAPI)</span> · Interfaccia: <span className="text-[#ffffff] font-mono">USB High-Speed DAC</span>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#1f1f1f] text-[#e5e5e5] border border-[#ffffff]/40">
                  {appliedCount} / {audioTweaks.length} Tweak Attivi
                </span>
              </div>
            </div>

            {/* Target Recommended Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
              <div className="p-2.5 rounded-xl bg-black/40 border border-white/[0.06]">
                <p className="text-[10px] font-mono uppercase text-[#737373]">Target Sample Rate</p>
                <p className="text-sm font-bold text-white font-mono">48000 Hz</p>
                <p className="text-[10px] text-emerald-400">24-Bit Studio</p>
              </div>
              <div className="p-2.5 rounded-xl bg-black/40 border border-white/[0.06]">
                <p className="text-[10px] font-mono uppercase text-[#737373]">Target Buffer</p>
                <p className="text-sm font-bold text-white font-mono">~10 ms</p>
                <p className="text-[10px] text-emerald-400">WASAPI Consigliato</p>
              </div>
              <div className="p-2.5 rounded-xl bg-black/40 border border-white/[0.06]">
                <p className="text-[10px] font-mono uppercase text-[#737373]">THX Spatial Consigliato</p>
                <p className="text-sm font-bold text-white font-mono">OFF / Bypass</p>
                <p className="text-[10px] text-[#e5e5e5]">Zero Riverbero 3D</p>
              </div>
              <div className="p-2.5 rounded-xl bg-black/40 border border-white/[0.06]">
                <p className="text-[10px] font-mono uppercase text-[#737373]">Target Ducking Comm</p>
                <p className="text-sm font-bold text-white font-mono">Disattivato</p>
                <p className="text-[10px] text-emerald-400">Non fare nulla (100%)</p>
              </div>
            </div>

            {/* Competitive Audio Guidance Banner */}
            <div className="p-3 rounded-xl bg-[#1b1029]/80 border border-[#ffffff]/30 text-xs text-[#d4d4d4] flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-white">Regola d'oro Pro Player per Fortnite:</span> Mantieni THX Spatial disattivato (off) in Synapse e attiva nelle impostazioni audio di Fortnite <strong className="text-white">"Audio 3D per cuffie: Sì"</strong> e <strong className="text-white">"Visualizza effetti sonori: Sì"</strong>. In questo modo ottieni la massima precisione millimetrica dei passi verticali senza l'effetto eco artificiale.
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2 Interactive Studio Labs: 1) Footsteps EQ Curve, 2) Mic & Stereo Diagnostic */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Footsteps EQ Studio */}
        <div className="luxury-glass-card rounded-2xl p-5 border border-white/[0.08] space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-[#ffffff]/15 text-[#e5e5e5] border border-[#ffffff]/30">
                <Music className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Curve EQ "Passi Fortnite" (Footsteps Pro)</h3>
                <p className="text-[11px] text-[#a3a3a3]">Equalizzatore 9 bande per BlackShark V2 / Equalizer APO</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleResetEq}
                className="p-1.5 rounded-lg btn-ghost text-xs text-[#a3a3a3] hover:text-white"
                title="Ripristina valori consigliati"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleCopyApoConfig}
                className="px-2.5 py-1.5 rounded-lg bg-[#1f1f1f] text-xs font-semibold text-white border border-[#ffffff]/40 hover:bg-[#341656] flex items-center gap-1.5 cursor-pointer"
              >
                {copiedEq ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedEq ? 'Copiato!' : 'Copia APO'}</span>
              </button>
            </div>
          </div>

          {/* Interactive Visual EQ Graph */}
          <div className="h-44 p-3 rounded-xl bg-black/60 border border-white/[0.08] flex items-end justify-between gap-1 sm:gap-2">
            {EQ_BANDS.map((band, idx) => {
              const gain = eqGains[idx];
              // Map -6dB..+6dB to 10%..90% height
              const heightPct = Math.max(12, Math.min(95, Math.round(((gain + 8) / 16) * 100)));
              const isBoost = gain > 0;
              const isCut = gain < 0;

              return (
                <div key={band.freq} className="flex-1 flex flex-col items-center h-full justify-end group">
                  <span className="text-[10px] font-mono text-[#ffffff] font-semibold mb-1 tabular-nums">
                    {gain > 0 ? `+${gain.toFixed(1)}` : gain.toFixed(1)}
                  </span>
                  <div className="w-full max-w-[28px] h-28 bg-white/[0.03] rounded-t-lg relative flex items-end overflow-hidden">
                    <div
                      className="w-full rounded-t-md transition-all duration-150"
                      style={{
                        height: `${heightPct}%`,
                        backgroundColor: isBoost ? '#10b981' : isCut ? '#ffffff' : '#94a3b8',
                        opacity: isBoost ? 0.9 : 0.65,
                      }}
                    />
                  </div>
                  <span className="text-[9px] font-mono text-[#a3a3a3] mt-1.5 whitespace-nowrap">
                    {band.freq}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Gain Sliders Grid */}
          <div className="space-y-2 pt-1 max-h-48 overflow-y-auto pr-1">
            {EQ_BANDS.map((band, idx) => (
              <div key={band.freq} className="flex items-center justify-between gap-3 text-xs">
                <span className="w-16 font-mono text-[11px] text-white shrink-0">{band.freq}</span>
                <span className="text-[10px] text-[#737373] truncate flex-1">{band.label}</span>
                <input
                  type="range"
                  min="-8"
                  max="8"
                  step="0.5"
                  value={eqGains[idx]}
                  onChange={(e) => {
                    const next = [...eqGains];
                    next[idx] = parseFloat(e.target.value);
                    setEqGains(next);
                  }}
                  className="w-28 sm:w-36 violet-slider cursor-pointer shrink-0"
                />
                <span className="w-12 text-right font-mono text-[11px] text-[#d4d4d4] shrink-0 tabular-nums">
                  {eqGains[idx] > 0 ? `+${eqGains[idx].toFixed(1)}` : eqGains[idx].toFixed(1)} dB
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Diagnostic & Mic Lab */}
        <div className="space-y-4">
          {/* Stereo Panning Audio Test */}
          <div className="luxury-glass-card rounded-2xl p-5 border border-white/[0.08] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  <Volume2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Test Audio Stereo Sinistra / Destra</h3>
                  <p className="text-[11px] text-[#a3a3a3]">Verifica il posizionamento spaziale preciso delle cuffie</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => playTone('left')}
                className={`p-3 rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-1 cursor-pointer transition-all ${
                  playingStereo === 'left'
                    ? 'bg-emerald-500/25 border-emerald-400 text-white shadow-[0_0_20px_rgba(16,185,129,0.3)]'
                    : 'bg-black/40 border-white/[0.08] text-[#f5f5f5] hover:bg-white/[0.05]'
                }`}
              >
                <span className="text-sm font-bold">LEFT (L)</span>
                <span className="text-[10px] font-mono text-[#a3a3a3]">520 Hz Sinistra</span>
              </button>

              <button
                type="button"
                onClick={() => playTone('both')}
                className={`p-3 rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-1 cursor-pointer transition-all ${
                  playingStereo === 'both'
                    ? 'bg-[#ffffff]/30 border-[#e5e5e5] text-white shadow-[0_0_20px_rgba(255,255,255,0.12)]'
                    : 'bg-black/40 border-white/[0.08] text-[#f5f5f5] hover:bg-white/[0.05]'
                }`}
              >
                <span className="text-sm font-bold">CENTER (C)</span>
                <span className="text-[10px] font-mono text-[#a3a3a3]">660 Hz Centro</span>
              </button>

              <button
                type="button"
                onClick={() => playTone('right')}
                className={`p-3 rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-1 cursor-pointer transition-all ${
                  playingStereo === 'right'
                    ? 'bg-emerald-500/25 border-emerald-400 text-white shadow-[0_0_20px_rgba(168,85,129,0.3)]'
                    : 'bg-black/40 border-white/[0.08] text-[#f5f5f5] hover:bg-white/[0.05]'
                }`}
              >
                <span className="text-sm font-bold">RIGHT (R)</span>
                <span className="text-[10px] font-mono text-[#a3a3a3]">880 Hz Destra</span>
              </button>
            </div>
          </div>

          {/* Real-time Microphone VU Meter & 4s Record Test */}
          <div className="luxury-glass-card rounded-2xl p-5 border border-white/[0.08] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
                  <Mic className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Microfono HyperClear Cardioid Test</h3>
                  <p className="text-[11px] text-[#a3a3a3]">VU Meter real-time &amp; riascolto voce istantaneo</p>
                </div>
              </div>

              <button
                type="button"
                onClick={toggleMicMonitor}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer border transition-colors ${
                  micActive
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'btn-ghost text-[#a3a3a3]'
                }`}
              >
                {micActive ? <Mic className="w-3.5 h-3.5 text-emerald-400 animate-pulse" /> : <MicOff className="w-3.5 h-3.5" />}
                <span>{micActive ? 'Live ON' : 'Attiva VU'}</span>
              </button>
            </div>

            {/* Live Volume Bar */}
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-mono text-[#a3a3a3]">
                <span>Livello Input Microfono</span>
                <span className="text-white font-bold">{micLevel}%</span>
              </div>
              <div className="h-3 w-full bg-black/60 rounded-full overflow-hidden border border-white/[0.08] p-0.5">
                <div
                  className="h-full rounded-full transition-all duration-75"
                  style={{
                    width: `${micLevel}%`,
                    background:
                      micLevel > 80
                        ? 'linear-gradient(90deg, #10b981 0%, #eab308 70%, #ef4444 100%)'
                        : micLevel > 40
                          ? 'linear-gradient(90deg, #10b981 0%, #eab308 100%)'
                          : '#10b981',
                  }}
                />
              </div>
            </div>

            {micError && <p className="text-xs text-amber-400">{micError}</p>}

            {/* Record / Playback Actions */}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={startRecordingTest}
                disabled={isRecording}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition-all cursor-pointer ${
                  isRecording
                    ? 'bg-red-500/25 border-red-500/50 text-white animate-pulse'
                    : 'bg-white/[0.04] border-white/[0.08] text-white hover:bg-white/[0.08]'
                }`}
              >
                {isRecording ? <Square className="w-3.5 h-3.5 text-red-400" /> : <Play className="w-3.5 h-3.5 text-emerald-400" />}
                <span>{isRecording ? 'Registrazione in corso (4s)...' : 'Registra 4s Voce'}</span>
              </button>

              {recordedAudioUrl && (
                <button
                  type="button"
                  onClick={playRecordedVoice}
                  disabled={isPlayingRecording}
                  className="py-2 px-4 rounded-xl text-xs font-semibold bg-[#1f1f1f] text-[#e5e5e5] border border-[#ffffff]/40 hover:bg-[#341656] flex items-center gap-1.5 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{isPlayingRecording ? 'In ascolto...' : 'Riascolta'}</span>
                </button>
              )}
            </div>

            {/* Discord & Fortnite Recommended Settings Note */}
            <div className="p-2.5 rounded-xl bg-black/30 border border-white/[0.06] text-[11px] text-[#a3a3a3] space-y-1">
              <p className="font-semibold text-white">Consigli Discord per BlackShark V2:</p>
              <p>• Soppressione rumore: <strong>Krisp Attivo</strong> (filtra i click della Tastiera)</p>
              <p>• Sensibilità input: <strong>-45 dB manuale</strong> · Controllo automatico guadagno: <strong>OFF</strong></p>
            </div>
          </div>
        </div>
      </div>

      {/* Tweak List for Module 12 */}
      <div className="space-y-4 pt-2">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#ffffff]" />
            Tutti i {audioTweaks.length} Tweak Audio &amp; Microfono (Registro &amp; WASAPI)
          </h2>
          <span className="text-xs text-[#a3a3a3]">Punto di Ripristino + Backup JSON automatici</span>
        </div>

        <ModuleTweakList
          tweaks={audioTweaks}
          appliedTweakIds={appliedTweakIds}
          onToggleTweak={onToggleTweak}
          onRestoreTweak={onRestoreTweak}
          dryRunMode={dryRunMode}
        />
      </div>
    </div>
  );
}
