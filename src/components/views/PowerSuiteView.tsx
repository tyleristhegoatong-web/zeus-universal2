import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Cpu,
  Download,
  Gauge,
  Layers,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Terminal,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  CUSTOM_POWER_PLANS,
  I5_13400F_CORES,
  PREMIUM_UTILITY_COMMANDS,
  PROCESS_REDUCER_SERVICES,
  PROTECTED_WHITELIST,
  ZERO_DELAY_ITEMS,
  generatePowerPlanScript,
  generateProcessReducerScript,
  type CustomPowerPlanDef,
  type ServiceReduceItem,
} from '../../data/aphroditeSuite';
import { TWEAK_CATALOG } from '../../data/suiteData';

interface PowerSuiteViewProps {
  appliedTweakIds: string[];
  onQuickOptimizeMax: () => Promise<void>;
  onNavigateTweaks: () => void;
}

type SubTabId =
  | 'fps-boost'
  | 'power-plans'
  | 'zero-delay'
  | 'process-reducer'
  | 'cpu-opt'
  | 'gaming-os';

const SUB_TABS: Array<{
  id: SubTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'fps-boost', label: 'FPS Boost', icon: Gauge },
  { id: 'power-plans', label: 'Power Plans', icon: Zap },
  { id: 'zero-delay', label: 'Zero Delay', icon: Sliders },
  { id: 'process-reducer', label: 'Process Reducer', icon: Layers },
  { id: 'cpu-opt', label: 'CPU Optimization', icon: Cpu },
  { id: 'gaming-os', label: 'Gaming OS & Utility', icon: Wrench },
];

const SERVICE_GROUPS: ServiceReduceItem['group'][] = [
  'Telemetria',
  'Indici & RAM',
  'Rete & Periferiche',
  'Windows Extra',
];

function downloadScript(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const PowerSuiteView: React.FC<PowerSuiteViewProps> = ({
  appliedTweakIds,
  onQuickOptimizeMax,
  onNavigateTweaks,
}) => {
  const [subTab, setSubTab] = useState<SubTabId>('fps-boost');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [busyBoost, setBusyBoost] = useState(false);

  // Power Plan Builder state
  const [selectedPlanId, setSelectedPlanId] = useState<string>('apexpulse_13400f_6p');
  const [customPlan, setCustomPlan] = useState<CustomPowerPlanDef>(
    () => CUSTOM_POWER_PLANS.find((p) => p.id === 'apexpulse_13400f_6p') ?? CUSTOM_POWER_PLANS[0]
  );

  // Process Reducer state
  const [selectedServices, setSelectedServices] = useState<string[]>(() =>
    PROCESS_REDUCER_SERVICES.filter((s) => s.safeDefaultOn).map((s) => s.name)
  );

  // CPU Topology filter / Thread Director guide
  const [coreFilter, setCoreFilter] = useState<'all' | 'P-Core' | 'E-Core'>('all');
  const [threadMode, setThreadMode] = useState<'auto' | 'prefer_p' | 'lasso_safe'>('prefer_p');

  const totalTweaks = TWEAK_CATALOG.length;
  const appliedCount = appliedTweakIds.length;
  const readyCount = Math.max(0, totalTweaks - appliedCount);
  const readinessPct = totalTweaks > 0 ? Math.round((appliedCount / totalTweaks) * 100) : 0;

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((cur) => (cur === key ? null : cur));
      }, 1500);
    } catch {
      // Clipboard blocked in non-secure context
    }
  };

  const handleSelectPlanPreset = (plan: CustomPowerPlanDef) => {
    setSelectedPlanId(plan.id);
    setCustomPlan({ ...plan });
  };

  const powerPlanScript = useMemo(() => generatePowerPlanScript(customPlan), [customPlan]);

  const zeroDelayApplyScript = useMemo(() => {
    const lines = [
      '#Requires -RunAsAdministrator',
      '# ApexPulse Universal — Zero Delay Suite (Apply)',
      'Enable-ComputerRestore -Drive "$env:SystemDrive\\" -ErrorAction SilentlyContinue',
      'Checkpoint-Computer -Description "ApexPulse Pre Zero Delay" -RestorePointType "MODIFY_SETTINGS" -ErrorAction Stop',
      '',
      ...ZERO_DELAY_ITEMS.flatMap((item) => [`# ${item.title}`, item.command, '']),
      'Write-Host "Zero Delay Suite applicata. Riavvia Windows 11." -ForegroundColor Green',
    ];
    return lines.join('\n');
  }, []);

  const zeroDelayRestoreScript = useMemo(() => {
    const lines = [
      '#Requires -RunAsAdministrator',
      '# ApexPulse Universal — Zero Delay Suite (Restore)',
      '',
      ...ZERO_DELAY_ITEMS.flatMap((item) => [`# Restore ${item.title}`, item.restore, '']),
      'Write-Host "Valori predefiniti Zero Delay ripristinati." -ForegroundColor Green',
    ];
    return lines.join('\n');
  }, []);

  const toggleService = (name: string) => {
    setSelectedServices((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]
    );
  };

  const handleRunBoost = async () => {
    if (busyBoost) return;
    setBusyBoost(true);
    try {
      await onQuickOptimizeMax();
    } finally {
      setBusyBoost(false);
    }
  };

  const visibleCores = useMemo(
    () =>
      coreFilter === 'all'
        ? I5_13400F_CORES
        : I5_13400F_CORES.filter((c) => c.kind === coreFilter),
    [coreFilter]
  );

  const ringCircumference = 2 * Math.PI * 86;
  const ringOffset = ringCircumference * (1 - readinessPct / 100);

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FF2A4A] mb-1">
            Aphrodite-Inspired Tuning Suite · CPU &amp; GPU
          </p>
          <h1 className="text-2xl md:text-[30px] font-bold tracking-tight text-[#F6F1F2]">
            Power &amp; Zero Delay
          </h1>
          <p className="text-sm text-[#9e8f93] mt-1 max-w-2xl">
            Hub unificato per Power Plans personalizzati, Zero Delay kernel/timer, Process Reducer reversibile, topologia ibrida 6P+4E e manutenzione Gaming OS sicura.
          </p>
        </div>

        <button
          type="button"
          onClick={onNavigateTweaks}
          className="btn-ghost px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer w-fit"
        >
          <Sliders className="w-3.5 h-3.5 text-[#FF2A4A]" />
          Apri Catalogo {totalTweaks} Tweaks
        </button>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#140d0f] border border-white/[0.07] w-fit">
        {SUB_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#E11D48] text-white'
                  : 'text-[#a39397] hover:text-white hover:bg-white/[0.04]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* =================== FPS BOOST =================== */}
      {subTab === 'fps-boost' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div
            className="lg:col-span-6 rounded-xl border border-white/[0.08] p-8 flex flex-col items-center justify-center relative overflow-hidden min-h-[340px]"
            style={{
              background:
                'radial-gradient(circle at 50% 45%, rgba(255,255,255,0.12) 0%, rgba(225, 29, 72, 0.16) 42%, rgba(12, 7, 10, 0.96) 76%)',
            }}
          >
            <div className="relative flex items-center justify-center">
              <svg width="212" height="212" viewBox="0 0 212 212" className="-rotate-90">
                <defs>
                  <linearGradient id="fpsBoostArc" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#FF2A4A" />
                    <stop offset="100%" stopColor="#ffffff" />
                  </linearGradient>
                </defs>
                <circle
                  cx="106"
                  cy="106"
                  r="86"
                  fill="rgba(10,6,10,0.88)"
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="6"
                />
                <circle
                  cx="106"
                  cy="106"
                  r="86"
                  fill="none"
                  stroke="url(#fpsBoostArc)"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="transition-all duration-300"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono tabular-nums text-5xl font-bold text-white">
                  {readinessPct}%
                </span>
                <span className="text-xs text-[#b9a9ae] mt-1 font-mono tabular-nums">
                  {appliedCount}/{totalTweaks} attivi
                </span>
              </div>
            </div>

            <p className="text-sm font-semibold text-[#F6F1F2] mt-5 text-center">
              {readyCount > 0
                ? `${readyCount} ottimizzazioni pronte per il tuo PC`
                : `Profilo competitivo completo attivo (${totalTweaks}/${totalTweaks})`}
            </p>
            <p className="text-xs text-[#9e8f93] mt-1 text-center max-w-sm">
              Crea automaticamente backup JSON SHA-256 e abilita lo script Windows con Punto di Ripristino obbligatorio prima di ogni modifica.
            </p>

            <button
              type="button"
              onClick={handleRunBoost}
              disabled={busyBoost}
              className="btn-crimson mt-5 px-5 py-2.5 rounded-lg text-xs font-bold flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Zap className="w-4 h-4" />
              {busyBoost
                ? 'Preparazione Boost…'
                : `1-Click FPS Boost (${totalTweaks} Tweaks)`}
            </button>
          </div>

          <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-3 content-start">
            {[
              {
                title: 'CPU',
                metric: '6P + 4E Core',
                note: 'Priorità P-Core Thread Director, Core Parking off, EPP=0 e ramp-up Rocket.',
                action: () => setSubTab('cpu-opt'),
                actionLabel: 'Apri CPU Topology',
              },
              {
                title: 'GPU',
                metric: 'Performance Mode',
                note: 'HAGS, MSI Mode, MPO off, Shader Cache 100 GB, PCIe ASPM L0 e Reflex.',
                action: onNavigateTweaks,
                actionLabel: 'Vedi GPU Tweaks',
              },
              {
                title: 'Zero Delay Kernel',
                metric: '0.500 ms Timer',
                note: 'GlobalTimerResolutionRequests, disabledynamictick, CSRSS High & Queue 16.',
                action: () => setSubTab('zero-delay'),
                actionLabel: 'Apri Zero Delay',
              },
              {
                title: 'Process Reducer',
                metric: `${selectedServices.length}/18 selezionati`,
                note: 'Disattiva solo servizi sicuri mantenendo Fortnite, EAC, Discord e Audio protetti.',
                action: () => setSubTab('process-reducer'),
                actionLabel: 'Configura Servizi',
              },
            ].map((card) => (
              <div key={card.title} className="cockpit-card rounded-xl p-4 flex flex-col justify-between gap-3">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#e5e5e5]">
                    {card.metric}
                  </p>
                  <h2 className="text-sm font-semibold text-[#F6F1F2] mt-1">{card.title}</h2>
                  <p className="text-xs text-[#9e8f93] mt-1.5 leading-relaxed">{card.note}</p>
                </div>
                <button
                  type="button"
                  onClick={card.action}
                  className="text-xs font-semibold text-[#FF2A4A] hover:underline text-left cursor-pointer w-fit"
                >
                  {card.actionLabel} →
                </button>
              </div>
            ))}

            <div className="sm:col-span-2 cockpit-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-[#F6F1F2]">
                    100% Anti-Cheat Safe · Zero numeri finti
                  </p>
                  <p className="text-[11px] text-[#9e8f93]">
                    Misura i reali guadagni di FPS, 1% low e frametime nella scheda PC Delay &amp; FPS importando CSV PresentMon / CapFrameX.
                  </p>
                </div>
              </div>
              <span className="font-mono text-[11px] text-emerald-400 whitespace-nowrap">
                EAC · BattlEye OK
              </span>
            </div>
          </div>
        </div>
      )}

      {/* =================== POWER PLANS =================== */}
      {subTab === 'power-plans' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-7 flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {CUSTOM_POWER_PLANS.map((plan) => {
                const active = selectedPlanId === plan.id;
                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => handleSelectPlanPreset(plan)}
                    className={`rounded-xl p-4 text-left transition-all cursor-pointer ${
                      active ? 'cockpit-card-crimson' : 'cockpit-card hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#F6F1F2]">{plan.name}</span>
                      {active && <Check className="w-4 h-4 text-[#FF2A4A] shrink-0" />}
                    </div>
                    <p className="font-mono text-[10px] text-[#e5e5e5] mt-0.5">{plan.tagline}</p>
                    <p className="text-xs text-[#9e8f93] mt-2 leading-relaxed">{plan.description}</p>
                    <p className="text-[10px] font-mono text-[#7c6d71] mt-2">
                      Best for: {plan.bestFor}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Live tunable controls */}
            <div className="cockpit-card rounded-xl p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#F6F1F2]">
                  Parametri Avanzati Piano Energetico ({customPlan.name})
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    const preset =
                      CUSTOM_POWER_PLANS.find((p) => p.id === selectedPlanId) ?? CUSTOM_POWER_PLANS[0];
                    setCustomPlan({ ...preset });
                  }}
                  className="text-[11px] font-mono text-[#9e8f93] hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset preset
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  {
                    key: 'minProcAc' as const,
                    label: 'Min Processor State (AC %)',
                    min: 5,
                    max: 100,
                    step: 5,
                  },
                  {
                    key: 'cpMinCores' as const,
                    label: 'Core Parking Min Cores (%)',
                    min: 0,
                    max: 100,
                    step: 10,
                  },
                  {
                    key: 'cpMinCoresClass1' as const,
                    label: 'P-Core Class 1 Min (%)',
                    min: 0,
                    max: 100,
                    step: 10,
                  },
                  {
                    key: 'perfEpp' as const,
                    label: 'Energy Perf Preference (EPP, 0 = Max)',
                    min: 0,
                    max: 100,
                    step: 1,
                  },
                  {
                    key: 'idleDemote' as const,
                    label: 'Idle Demote Threshold (%)',
                    min: 0,
                    max: 100,
                    step: 5,
                  },
                ].map((ctrl) => (
                  <label key={ctrl.key} className="flex flex-col gap-1.5 text-xs text-[#b7a9ad]">
                    <span className="flex items-center justify-between gap-2">
                      <span>{ctrl.label}</span>
                      <span className="font-mono tabular-nums text-white font-semibold">
                        {customPlan[ctrl.key]}
                      </span>
                    </span>
                    <input
                      type="range"
                      min={ctrl.min}
                      max={ctrl.max}
                      step={ctrl.step}
                      value={customPlan[ctrl.key]}
                      onChange={(e) =>
                        setCustomPlan((prev) => ({ ...prev, [ctrl.key]: Number(e.target.value) }))
                      }
                      className="accent-[#FF2A4A] cursor-pointer"
                    />
                  </label>
                ))}

                <div className="grid grid-cols-2 gap-2">
                  <label className="flex flex-col gap-1 text-[11px] text-[#9e8f93]">
                    Hetero Policy
                    <select
                      value={customPlan.heteroPolicy}
                      onChange={(e) =>
                        setCustomPlan((p) => ({ ...p, heteroPolicy: Number(e.target.value) }))
                      }
                      className="rounded-lg bg-black/60 border border-white/15 px-2 py-1.5 text-xs text-white font-mono"
                    >
                      <option value={0}>0 · Auto</option>
                      <option value={2}>2 · Prefer P</option>
                      <option value={4}>4 · Strict P</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-[11px] text-[#9e8f93]">
                    PCIe ASPM
                    <select
                      value={customPlan.aspm}
                      onChange={(e) =>
                        setCustomPlan((p) => ({ ...p, aspm: Number(e.target.value) }))
                      }
                      className="rounded-lg bg-black/60 border border-white/15 px-2 py-1.5 text-xs text-white font-mono"
                    >
                      <option value={0}>0 · Off (L0)</option>
                      <option value={1}>1 · Moderate</option>
                      <option value={2}>2 · Max Save</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-[11px] text-[#9e8f93]">
                    USB Suspend
                    <select
                      value={customPlan.usbSuspend}
                      onChange={(e) =>
                        setCustomPlan((p) => ({ ...p, usbSuspend: Number(e.target.value) }))
                      }
                      className="rounded-lg bg-black/60 border border-white/15 px-2 py-1.5 text-xs text-white font-mono"
                    >
                      <option value={0}>0 · Disabled</option>
                      <option value={1}>1 · Enabled</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-[11px] text-[#9e8f93]">
                    Boost Mode
                    <select
                      value={customPlan.boostMode}
                      onChange={(e) =>
                        setCustomPlan((p) => ({ ...p, boostMode: Number(e.target.value) }))
                      }
                      className="rounded-lg bg-black/60 border border-white/15 px-2 py-1.5 text-xs text-white font-mono"
                    >
                      <option value={1}>1 · Enabled</option>
                      <option value={2}>2 · Aggressive</option>
                    </select>
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* Live Script Preview */}
          <div className="xl:col-span-5 cockpit-card rounded-xl p-5 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#F6F1F2] flex items-center gap-2">
                <Terminal className="w-4 h-4 text-[#FF2A4A]" />
                Script PowerShell (.ps1) Live
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void copyText('powerplan', powerPlanScript)}
                  className="btn-ghost px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedKey === 'powerplan' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedKey === 'powerplan' ? 'Copiato' : 'Copia'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadScript(`apexpulse-powerplan-${customPlan.id}.ps1`, powerPlanScript)
                  }
                  className="btn-crimson px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Scarica .ps1
                </button>
              </div>
            </div>
            <p className="text-[11px] text-[#9e8f93]">
              Include creazione automatica Punto di Ripristino Windows (<code className="text-[#f0c7d0]">-ErrorAction Stop</code>) prima di applicare <code className="text-[#f0c7d0]">powercfg</code>.
            </p>
            <pre className="flex-1 rounded-lg bg-black/70 border border-white/[0.08] p-3.5 font-mono text-[11px] text-[#e7dde0] overflow-auto max-h-[430px] leading-relaxed">
              {powerPlanScript}
            </pre>
          </div>
        </div>
      )}

      {/* =================== ZERO DELAY =================== */}
      {subTab === 'zero-delay' && (
        <div className="flex flex-col gap-4">
          <div className="cockpit-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#F6F1F2]">
                Timer Resolution 0.500 ms &amp; Kernel Latency Checklist (Win 11 23H2/24H2)
              </h2>
              <p className="text-xs text-[#9e8f93] mt-0.5">
                Su Windows 11 moderno serve <code className="text-[#f0c7d0]">GlobalTimerResolutionRequests=1</code> + riavvio affinché TimerTool / ISLC mantengano 0.5 ms globalmente.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => downloadScript('apexpulse-zero-delay-apply.ps1', zeroDelayApplyScript)}
                className="btn-crimson px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Apply .ps1
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadScript('apexpulse-zero-delay-restore.ps1', zeroDelayRestoreScript)
                }
                className="btn-ghost px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-emerald-400" />
                Restore .ps1
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {ZERO_DELAY_ITEMS.map((item) => (
              <div key={item.id} className="cockpit-card rounded-xl p-4 flex flex-col gap-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#e5e5e5]">
                      {item.area}
                    </p>
                    <h3 className="text-sm font-semibold text-[#F6F1F2] mt-0.5">{item.title}</h3>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void copyText(`${item.id}_a`, item.command)}
                      className="btn-ghost px-2 py-1 rounded text-[11px] flex items-center gap-1 cursor-pointer"
                    >
                      {copiedKey === `${item.id}_a` ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      Apply
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyText(`${item.id}_r`, item.restore)}
                      className="btn-ghost px-2 py-1 rounded text-[11px] flex items-center gap-1 cursor-pointer"
                    >
                      {copiedKey === `${item.id}_r` ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <RotateCcw className="w-3 h-3" />
                      )}
                      Undo
                    </button>
                  </div>
                </div>
                <p className="text-xs text-[#a5969a] leading-relaxed">{item.detail}</p>
                <div className="rounded-lg bg-black/60 border border-white/[0.06] px-3 py-2 font-mono text-[11px] text-[#e7dde0] break-all">
                  {item.command}
                </div>
                <p className="font-mono text-[10px] text-emerald-400/80 break-all">
                  restore: {item.restore}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =================== PROCESS REDUCER =================== */}
      {subTab === 'process-reducer' && (
        <div className="flex flex-col gap-4">
          <div className="cockpit-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#F6F1F2] font-mono tabular-nums">
                Servizi selezionati: {selectedServices.length} / {PROCESS_REDUCER_SERVICES.length}
              </h2>
              <p className="text-xs text-[#9e8f93] mt-0.5">
                Riduce processi e handle in background sui 16 GB DDR4. Lo script include Punto di Ripristino Windows e Restore 1-Click.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setSelectedServices(
                    PROCESS_REDUCER_SERVICES.filter((s) => s.safeDefaultOn).map((s) => s.name)
                  )
                }
                className="btn-ghost px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                Safe Defaults
              </button>
              <button
                type="button"
                onClick={() => setSelectedServices([])}
                className="btn-ghost px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                Deseleziona tutti
              </button>
              <button
                type="button"
                disabled={selectedServices.length === 0}
                onClick={() =>
                  downloadScript(
                    'apexpulse-process-reducer-disable.ps1',
                    generateProcessReducerScript(selectedServices, 'disable')
                  )
                }
                className="btn-crimson px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-45"
              >
                <Download className="w-3.5 h-3.5" />
                Disable .ps1
              </button>
              <button
                type="button"
                disabled={selectedServices.length === 0}
                onClick={() =>
                  downloadScript(
                    'apexpulse-process-reducer-restore.ps1',
                    generateProcessReducerScript(selectedServices, 'restore')
                  )
                }
                className="btn-ghost px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-45"
              >
                <RotateCcw className="w-3.5 h-3.5 text-emerald-400" />
                Restore .ps1
              </button>
            </div>
          </div>

          {/* Protected Whitelist */}
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/15 px-4 py-3 flex flex-col gap-1.5">
            <p className="text-[11px] font-semibold text-emerald-300 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              Whitelist Protetta (MAI toccata dal Process Reducer)
            </p>
            <p className="font-mono text-[11px] text-emerald-100/80 leading-relaxed">
              {PROTECTED_WHITELIST.join(' · ')}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {SERVICE_GROUPS.map((group) => {
              const items = PROCESS_REDUCER_SERVICES.filter((s) => s.group === group);
              return (
                <div key={group} className="cockpit-card rounded-xl p-4 flex flex-col gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.1em] text-[#FF2A4A] mb-1">
                    {group} ({items.length})
                  </h3>
                  <div className="flex flex-col divide-y divide-white/[0.06]">
                    {items.map((svc) => {
                      const checked = selectedServices.includes(svc.name);
                      return (
                        <button
                          key={svc.name}
                          type="button"
                          onClick={() => toggleService(svc.name)}
                          className="py-2.5 flex items-start gap-3 text-left cursor-pointer hover:bg-white/[0.02] rounded px-1"
                        >
                          <span
                            className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                              checked
                                ? 'bg-[#E11D48] border-[#FF2A4A] text-white'
                                : 'border-white/25 bg-black/40'
                            }`}
                          >
                            {checked && <Check className="w-3 h-3" />}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-[#F6F1F2]">
                              {svc.label}{' '}
                              <span className="font-mono text-[10px] text-[#7c6d71]">
                                ({svc.name})
                              </span>
                            </p>
                            <p className="text-[11px] text-[#9e8f93] mt-0.5">{svc.description}</p>
                            <p className="font-mono text-[10px] text-emerald-400/75 mt-0.5">
                              restore startup: {svc.restoreStart}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =================== CPU OPTIMIZATION (CPU 6P+4E) =================== */}
      {subTab === 'cpu-opt' && (
        <div className="flex flex-col gap-4">
          <div className="cockpit-card rounded-xl p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#e5e5e5]">
                  CPU · Hybrid Architecture (10 Core / 16 Thread)
                </p>
                <h2 className="text-base font-bold text-[#F6F1F2] mt-0.5">
                  Topologia 6 P-Core + 4 E-Core &amp; Thread Director Role Map
                </h2>
              </div>

              <div className="flex items-center gap-1 p-1 rounded-lg bg-black/50 border border-white/[0.08]">
                {(['all', 'P-Core', 'E-Core'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setCoreFilter(f)}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                      coreFilter === f ? 'bg-[#E11D48] text-white' : 'text-[#9e8f93] hover:text-white'
                    }`}
                  >
                    {f === 'all' ? 'Tutti (10)' : f === 'P-Core' ? 'P-Core (6)' : 'E-Core (4)'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {visibleCores.map((core) => {
                const isP = core.kind === 'P-Core';
                return (
                  <div
                    key={core.label}
                    className={`rounded-xl p-3 border ${
                      isP
                        ? 'bg-[#220c14]/80 border-[#E11D48]/35'
                        : 'bg-[#13101a]/80 border-[#ffffff]/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono text-sm font-bold text-white">{core.label}</span>
                      <span
                        className={`font-mono text-[10px] ${
                          isP ? 'text-[#FF2A4A]' : 'text-[#e5e5e5]'
                        }`}
                      >
                        {core.kind}
                      </span>
                    </div>
                    <p className="font-mono text-[10px] text-[#9e8f93] mt-1">{core.threads}</p>
                    <p className="text-[11px] text-[#e7dde0] mt-2 leading-snug">{core.role}</p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="cockpit-card rounded-xl p-5 flex flex-col gap-3">
              <h3 className="text-sm font-semibold text-[#F6F1F2]">
                Profilo Thread Director Consigliato
              </h3>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'auto' as const, label: 'Auto Windows 11' },
                  { id: 'prefer_p' as const, label: 'Prefer P-Core (Consigliato)' },
                  { id: 'lasso_safe' as const, label: 'Process Lasso Split' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setThreadMode(opt.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer whitespace-nowrap ${
                      threadMode === opt.id
                        ? 'bg-[#E11D48] border-[#FF2A4A] text-white'
                        : 'bg-black/40 border-white/10 text-[#a39397] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-[#b7a9ad] leading-relaxed">
                {threadMode === 'auto' &&
                  'Lascia gestire a Windows 11 la distribuzione standard. Ideale solo se tieni aperti browser, OBS o app pesanti durante il gioco.'}
                {threadMode === 'prefer_p' &&
                  'Imposta HETEROPOLICY=4, SHORTSCHEDPOLICY=2 e CPMINCORES1=100 nel piano energetico: i thread critici di Fortnite, audio e input restano sui 6 P-Core (4.6 GHz max boost) senza rischi anti-cheat.'}
                {threadMode === 'lasso_safe' &&
                  'Usa Process Lasso (app #9 in 18 Free Apps) per spostare solo Discord, browser e utility sugli E-Core (CPU 12–15). Non modificare mai direttamente la CPU affinity dell’eseguibile protetto da EasyAntiCheat.'}
              </p>
            </div>

            <div className="cockpit-card rounded-xl p-5 flex flex-col gap-2.5">
              <h3 className="text-sm font-semibold text-[#F6F1F2]">
                PL1 / PL2 &amp; Stabilità Termica (CPU Non-K Bloccata)
              </h3>
              <ul className="text-xs text-[#b7a9ad] space-y-2 leading-relaxed">
                <li>
                  • <strong className="text-white">Moltiplicatore bloccato:</strong> nessun overclock manuale necessario né sicuro; la massima prestazione si ottiene evitando throttling dopo 28 secondi di carico continuo.
                </li>
                <li>
                  • <strong className="text-white">HWiNFO64 Sensors-only:</strong> controlla che <code className="text-[#f0c7d0]">Core Thermal Throttling = No</code> e che i P-Core restino vicini a ~4.1–4.6 GHz in game.
                </li>
                <li>
                  • <strong className="text-white">Raffreddamento &amp; XMP DDR4:</strong> verifica nel BIOS che XMP sia attivo per i 16 GB DDR4 (impatto diretto sugli 1% low in Fortnite Performance Mode).
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* =================== GAMING OS & UTILITY =================== */}
      {subTab === 'gaming-os' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-5 cockpit-card rounded-xl p-5 flex flex-col gap-3">
            <h2 className="text-sm font-semibold text-[#F6F1F2]">
              Gaming OS Checklist (Senza ISO Modificate)
            </h2>
            <p className="text-xs text-[#9e8f93] leading-relaxed">
              Le ISO “custom gaming OS” comportano rischi di sicurezza, aggiornamenti rotti e potenziali incompatibilità con EasyAntiCheat. Questa checklist ottiene lo stesso snellimento mantenendo Windows 11 ufficiale e reversibile:
            </p>
            <div className="flex flex-col divide-y divide-white/[0.06] text-xs text-[#d6c9cd]">
              {[
                'Disattiva Widget meteo, ricerche Bing nel menu Start e app UWP in background',
                'Usa O&O ShutUp10++ con profilo "Only Recommended" (no rimozione Defender)',
                'Rimuovi updater e launcher superflui da Autoruns → Logon',
                'Disattiva Delivery Optimization P2P per azzerare upload Windows Update',
                'Usa Everything di Voidtools al posto di Windows Search Indexing continuo',
                'Verifica Periodicamente in HWiNFO64 e LatencyMon (<0.5 ms DPC)',
              ].map((line) => (
                <div key={line} className="py-2 flex items-start gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{line}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="xl:col-span-7 flex flex-col gap-3">
            {PREMIUM_UTILITY_COMMANDS.map((cmd) => (
              <div key={cmd.id} className="cockpit-card rounded-xl p-4 flex flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#e5e5e5]">
                      {cmd.category}
                    </p>
                    <h3 className="text-sm font-semibold text-[#F6F1F2]">{cmd.title}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyText(cmd.id, cmd.command)}
                    className="btn-ghost px-2.5 py-1 rounded-md text-xs flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    {copiedKey === cmd.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedKey === cmd.id ? 'Copiato' : 'Copia'}
                  </button>
                </div>
                <div className="rounded-lg bg-black/65 border border-white/[0.06] px-3 py-2 font-mono text-[11px] text-[#e7dde0] break-all">
                  {cmd.command}
                </div>
                <p className="text-[11px] text-[#9e8f93]">{cmd.note}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
