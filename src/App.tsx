import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Code2,
  Cpu,
  Crosshair,
  Crown,
  Download,
  Flame,
  Headphones,
  Keyboard,
  Layers,
  LayoutGrid,
  Loader2,
  Menu,
  Monitor,
  MousePointer2,
  Network,
  RefreshCw,
  RotateCcw,
  Sliders,
  Snowflake,
  Sparkles,
  X,
} from 'lucide-react';
import {
  type ProfileDef,
} from './data/suiteData';
import {
  MODULE_TWEAKS,
  type ModulePageId,
  type ModuleTweakDef,
} from './data/tweakModules';
import {
  buildSnapshotRecord,
  type SnapshotRecord,
} from './lib/backup';
import type { FpsSampleMetrics, TweakBenchmarkRecord } from './lib/benchmark';
import {
  type CrosshairConfig,
  DEFAULT_CROSSHAIR,
} from './lib/crosshair';
import {
  DEFAULT_KBM_DELAY_SETTINGS,
  getFilterKeysFlags,
  KBM_DELAY_PRESETS,
  type CustomKbmDelaySettings,
} from './lib/kbmDelayConfig';
import { getLowRiskTweakIds } from './lib/optimizerCore';
import { CrosshairSvg } from './components/CrosshairSvg';
import { SnowfallOverlay } from './components/SnowfallOverlay';
import { DashboardView } from './components/views/DashboardView';
import { ZeroDelayKbmView } from './components/views/ZeroDelayKbmView';
import { KbmDelayStudioView } from './components/views/KbmDelayStudioView';
import { AimTweaksView } from './components/views/AimTweaksView';
import { CpuOptimizationView } from './components/views/CpuOptimizationView';
import { GpuTuningView } from './components/views/GpuTuningView';
import { TimerLatencyView } from './components/views/TimerLatencyView';
import { PingReducerView } from './components/views/PingReducerView';
import { ProcessReducerView } from './components/views/ProcessReducerView';
import { FpsBoostView } from './components/views/FpsBoostView';
import { CrosshairStudioView } from './components/views/CrosshairStudioView';
import { BenchmarkView } from './components/views/BenchmarkView';
import { ProfilesRestoreView } from './components/views/ProfilesRestoreView';
import { TweaksView } from './components/views/TweaksView';
import { DownloadsView } from './components/views/DownloadsView';
import { RustBackendView } from './components/views/RustBackendView';
import { AudioMicView } from './components/views/AudioMicView';
import { MemberAccessModal } from './components/MemberAccessModal';
import { LoginLicenseModal } from './components/LoginLicenseModal';
import { UpgradePlansModal } from './components/UpgradePlansModal';
import { ExtremeConfirmModal } from './components/ExtremeConfirmModal';
import { OneClickOptimizeModal } from './components/OneClickOptimizeModal';
import { OneClickSectionProvider } from './components/ModuleTweakList';
import type { OptimizeLevel } from './lib/oneClick';
import {
  canAccessTweak,
  checkClockAndExpiry,
  createGuestFreeSession,
  getRemainingDays,
  getTweakAccessMeta,
  type ActiveLicenseSession,
  type LicensePlan,
} from './lib/license';
import {
  invokeApplyPowerPlan,
  invokeAuditTweaks,
  invokeCheckLicenseStatus,
  invokeCustomKbmDelay,
  invokeLoadRememberedSession,
  invokeLogoutLicense,
  invokeRunPingBenchmark,
  invokeSetGuestFreeSession,
  invokeTweakCommand,
  invokeTweaksBatch,
  isTauriDesktop,
  listenTauriEvent,
  ONECLICK_PROGRESS_EVENT,
  type BatchProgressEvent,
  type BatchTweakResult,
} from './lib/tauriInvoke';

const PRIMARY_MODULES: Array<{
  id: ModulePageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: '1. Dashboard', icon: LayoutGrid },
  { id: 'kbm', label: '2. Zero Delay KBM', icon: Keyboard },
  { id: 'kbm_delay', label: '2B. Delay Mouse & Tastiera', icon: Sliders },
  { id: 'aim', label: '3. Aim Tweaks', icon: MousePointer2 },
  { id: 'cpu', label: '4. CPU Optimization', icon: Cpu },
  { id: 'gpu', label: '5. GPU Tuning', icon: Monitor },
  { id: 'timer', label: '6. Timer & Latenza', icon: Clock },
  { id: 'ping', label: '7. Ping Reducer', icon: Network },
  { id: 'process', label: '8. Process Reducer', icon: Layers },
  { id: 'fps', label: '9. FPS Boost', icon: Flame },
  { id: 'crosshair', label: '10. Custom Crosshair', icon: Crosshair },
  { id: 'benchmark', label: '11. Benchmark Prima/Dopo', icon: BarChart3 },
  { id: 'audio', label: '12. Audio e Mic', icon: Headphones },
];

const UTILITY_MODULES: Array<{
  id: ModulePageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'catalog', label: `Catalogo Completo (${MODULE_TWEAKS.length})`, icon: Sparkles },
  { id: 'profiles', label: 'Profili & Backup JSON', icon: RotateCcw },
  { id: 'downloads', label: '18 App Gratuite', icon: Download },
  { id: 'rust', label: 'Moduli Rust', icon: Code2 },
];

const STORAGE_KEY = 'apexpulse_13400f_v2_modules';

interface PersistedState {
  activeProfileId: string;
  appliedTweakIds: string[];
  snapshots: SnapshotRecord[];
  customProfiles: ProfileDef[];
  benchmarks: Record<string, TweakBenchmarkRecord>;
  glowHex: string;
  glowIntensity: number;
  crosshair: CrosshairConfig;
  kbmDelayConfig?: CustomKbmDelaySettings;
  snowEnabled?: boolean;
  lastSeenUtc?: number;
}

function loadState(): Partial<PersistedState> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<PersistedState>;
  } catch {
    return {};
  }
}

export default function App() {
  const initial = useMemo(() => loadState(), []);

  const [activeTab, setActiveTab] = useState<ModulePageId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [activeProfileId, setActiveProfileId] = useState<string>(
    initial.activeProfileId ?? 'balanced_daily'
  );
  const [appliedTweakIds, setAppliedTweakIds] = useState<string[]>(
    initial.appliedTweakIds ?? []
  );
  const [snapshots, setSnapshots] = useState<SnapshotRecord[]>(initial.snapshots ?? []);
  const [customProfiles, setCustomProfiles] = useState<ProfileDef[]>(initial.customProfiles ?? []);
  const [benchmarks, setBenchmarks] = useState<Record<string, TweakBenchmarkRecord>>(
    initial.benchmarks ?? {}
  );
  const [glowHex, setGlowHex] = useState<string>(initial.glowHex ?? '#FFFFFF');
  const [glowIntensity, setGlowIntensity] = useState<number>(initial.glowIntensity ?? 82);
  const [activeCrosshair, setActiveCrosshair] = useState<CrosshairConfig>(
    initial.crosshair ?? DEFAULT_CROSSHAIR
  );
  const [kbmDelayConfig, setKbmDelayConfig] = useState<CustomKbmDelaySettings>(
    initial.kbmDelayConfig ?? DEFAULT_KBM_DELAY_SETTINGS
  );
  const [overlayEnabled, setOverlayEnabled] = useState(false);
  const [snowEnabled, setSnowEnabled] = useState<boolean>(initial.snowEnabled ?? false);
  const [rescanning, setRescanning] = useState(false);
  const [lastRestorePointStatus, setLastRestorePointStatus] = useState<string | null>(null);
  const [dryRunMode, setDryRunMode] = useState(false);
  const [dryRunPreview, setDryRunPreview] = useState<{
    label: string;
    tweaks: ModuleTweakDef[];
  } | null>(null);
  const [lastScanComplete, setLastScanComplete] = useState(false);
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState<boolean>(() => isTauriDesktop());
  const [licenseBanner, setLicenseBanner] = useState<string | null>(null);
  const [applyingProfileId, setApplyingProfileId] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'ok' | 'error' | 'info';
    message: string;
  } | null>(null);
  const [batchProgress, setBatchProgress] = useState<{
    label: string;
    current: number;
    total: number;
    message: string;
  } | null>(null);
  const [upgradeModal, setUpgradeModal] = useState<{ open: boolean; tweakTitle?: string | null }>({
    open: false,
    tweakTitle: null,
  });
  const [pendingExtreme, setPendingExtreme] = useState<{
    tweak: ModuleTweakDef;
    strongConfirm: boolean;
  } | null>(null);
  const [session, setSession] = useState<ActiveLicenseSession>(() => createGuestFreeSession());
  const [oneClickState, setOneClickState] = useState<{
    open: boolean;
    scopeLabel: string;
    tweaks: ModuleTweakDef[];
    initialLevel: OptimizeLevel;
  }>({
    open: false,
    scopeLabel: 'Tutto il sistema',
    tweaks: MODULE_TWEAKS,
    initialLevel: 'safe',
  });

  // Live top-bar telemetry
  const [pingMs, setPingMs] = useState<number | null>(null);
  const [jitterMs, setJitterMs] = useState<number | null>(null);

  // Live keyboard/mouse visualizer state
  const [pressedKeys, setPressedKeys] = useState<Set<string>>(() => new Set());
  const [recentKeys, setRecentKeys] = useState<Set<string>>(() => new Set());
  const [mouseButtons, setMouseButtons] = useState({
    left: false,
    middle: false,
    right: false,
    back: false,
    forward: false,
  });
  const [mouseVector, setMouseVector] = useState({ x: 0, y: 0 });
  const [kps, setKps] = useState(0);
  const [cps, setCps] = useState(0);
  const [mouseReportsPerSec, setMouseReportsPerSec] = useState(0);
  const [rolloverPeak, setRolloverPeak] = useState(0);

  const keyTimesRef = useRef<number[]>([]);
  const clickTimesRef = useRef<number[]>([]);
  const moveTimesRef = useRef<number[]>([]);
  const lastMovePosRef = useRef<{ x: number; y: number } | null>(null);

  // Persist user configuration locally
  useEffect(() => {
    const payload: PersistedState = {
      activeProfileId,
      appliedTweakIds,
      snapshots,
      customProfiles,
      benchmarks,
      glowHex,
      glowIntensity,
      crosshair: activeCrosshair,
      kbmDelayConfig,
      snowEnabled,
      lastSeenUtc: Math.max(initial.lastSeenUtc ?? 0, Math.floor(Date.now() / 1000)),
    };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    activeProfileId,
    appliedTweakIds,
    snapshots,
    customProfiles,
    benchmarks,
    glowHex,
    glowIntensity,
    activeCrosshair,
    kbmDelayConfig,
    snowEnabled,
    initial.lastSeenUtc,
  ]);

  // Revert active Pro/Admin tweaks when a license expires or clock rollback is detected
  const revertNonFreeTweaks = async (reason: string) => {
    const nonFreeIds = appliedTweakIds.filter((id) => {
      const def = MODULE_TWEAKS.find((t) => t.id === id);
      if (!def) return false;
      return getTweakAccessMeta(def).tier !== 'free';
    });
    if (nonFreeIds.length > 0 && isTauriDesktop()) {
      try {
        await invokeTweaksBatch(nonFreeIds, `Ripristino automatico: ${reason}`, false, false);
      } catch {
        for (const id of nonFreeIds) {
          const def = MODULE_TWEAKS.find((t) => t.id === id);
          if (def) {
            try {
              await invokeTweakCommand(def.tauriCommand, false, false);
            } catch {
              // continue
            }
          }
        }
      }
    }
    setAppliedTweakIds((prev) =>
      prev.filter((id) => {
        const def = MODULE_TWEAKS.find((t) => t.id === id);
        return def ? getTweakAccessMeta(def).tier === 'free' : false;
      })
    );
    setSession(createGuestFreeSession());
    setLicenseBanner(reason);
    setLastRestorePointStatus(reason);
  };

  // Synchronizes UI applied state directly with real Windows Registry / Powercfg audit
  const syncAppliedTweaksFromDesktop = async (): Promise<string[] | null> => {
    if (!isTauriDesktop()) return null;
    try {
      const items = await invokeAuditTweaks();
      if (!items) return null;
      const realIds = items.filter((item) => item.applied).map((item) => item.id);
      setAppliedTweakIds(realIds);
      return realIds;
    } catch {
      return null;
    }
  };

  // Startup audit & remembered-session check (Windows Credential Manager via keyring)
  useEffect(() => {
    if (!isTauriDesktop()) return;
    let active = true;
    invokeAuditTweaks()
      .then((items) => {
        if (!active || !items) return;
        setAppliedTweakIds(items.filter((item) => item.applied).map((item) => item.id));
      })
      .catch(() => {
        // Keep cached state if audit fails transiently
      });

    invokeLoadRememberedSession().then((status) => {
      if (!active || !status) return;
      if (status.valid) {
        setSession({
          username: status.username,
          plan: status.plan as LicensePlan,
          key: '',
          issuedAt: status.issued_at,
          expiresAt: status.expires_at,
          remembered: true,
          clockTampered: false,
          expired: false,
          lastSeenUtc: Math.floor(Date.now() / 1000),
          isGuestFree: false,
        });
        setLoginModalOpen(false);
      } else if (status.expired || status.clock_tampered) {
        void revertNonFreeTweaks(status.message || 'Il tuo piano è scaduto');
        setLoginModalOpen(true);
      }
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Hourly license expiry & anti-rollback check
  useEffect(() => {
    if (session.plan === 'free' || session.isGuestFree) return;
    const runCheck = async () => {
      if (isTauriDesktop() && !session.isGuestFree) {
        const status = await invokeCheckLicenseStatus(session.key || undefined);
        if (status && (status.expired || status.clock_tampered) && session.plan !== 'owner') {
          await revertNonFreeTweaks(status.message || 'Il tuo piano è scaduto');
          return;
        }
      }
      const localCheck = checkClockAndExpiry(session);
      if (localCheck.status !== 'ok') {
        await revertNonFreeTweaks(localCheck.message || 'Il tuo piano è scaduto');
      } else {
        setSession((prev) => ({
          ...prev,
          lastSeenUtc: Math.floor(Date.now() / 1000),
        }));
      }
    };
    const timer = window.setInterval(runCheck, 3_600_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.plan, session.isGuestFree, session.key, session.expiresAt]);

  // Global keyboard/mouse listeners driving live cockpit visualizer & F8 overlay hotkey
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'F8') {
        e.preventDefault();
        setOverlayEnabled((prev) => !prev);
        return;
      }
      if (!e.repeat) {
        keyTimesRef.current.push(performance.now());
      }
      setPressedKeys((prev) => {
        const next = new Set(prev);
        next.add(e.code);
        if (next.size > 0) {
          setRolloverPeak((p) => Math.max(p, next.size));
        }
        return next;
      });
      setRecentKeys((prev) => {
        const next = new Set(prev);
        next.add(e.code);
        return next;
      });
    };

    const onKeyUp = (e: KeyboardEvent) => {
      setPressedKeys((prev) => {
        if (!prev.has(e.code)) return prev;
        const next = new Set(prev);
        next.delete(e.code);
        return next;
      });
      window.setTimeout(() => {
        setRecentKeys((prev) => {
          if (!prev.has(e.code)) return prev;
          const next = new Set(prev);
          next.delete(e.code);
          return next;
        });
      }, 280);
    };

    const onMouseDown = (e: MouseEvent) => {
      clickTimesRef.current.push(performance.now());
      setMouseButtons((prev) => ({
        ...prev,
        left: e.button === 0 ? true : prev.left,
        middle: e.button === 1 ? true : prev.middle,
        right: e.button === 2 ? true : prev.right,
        back: e.button === 3 ? true : prev.back,
        forward: e.button === 4 ? true : prev.forward,
      }));
    };

    const onMouseUp = (e: MouseEvent) => {
      setMouseButtons((prev) => ({
        ...prev,
        left: e.button === 0 ? false : prev.left,
        middle: e.button === 1 ? false : prev.middle,
        right: e.button === 2 ? false : prev.right,
        back: e.button === 3 ? false : prev.back,
        forward: e.button === 4 ? false : prev.forward,
      }));
    };

    const onMouseMove = (e: MouseEvent) => {
      moveTimesRef.current.push(performance.now());
      const prev = lastMovePosRef.current;
      if (prev) {
        setMouseVector({
          x: (e.clientX - prev.x) * 2.2,
          y: (e.clientY - prev.y) * 2.2,
        });
      }
      lastMovePosRef.current = { x: e.clientX, y: e.clientY };
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);

    const ticker = window.setInterval(() => {
      const now = performance.now();
      keyTimesRef.current = keyTimesRef.current.filter((t) => now - t <= 1000);
      clickTimesRef.current = clickTimesRef.current.filter((t) => now - t <= 1000);
      moveTimesRef.current = moveTimesRef.current.filter((t) => now - t <= 1000);
      setKps(keyTimesRef.current.length);
      setCps(clickTimesRef.current.length);
      setMouseReportsPerSec(moveTimesRef.current.length);
      setMouseVector((v) => ({ x: v.x * 0.72, y: v.y * 0.72 }));
    }, 180);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.clearInterval(ticker);
    };
  }, []);

  const createBackupForIds = async (
    tweakIds: string[],
    label: string,
    mergedAppliedIds: string[],
    profileId: string | null = null
  ) => {
    const entries = tweakIds.map((id) => {
      const t = MODULE_TWEAKS.find((item) => item.id === id);
      return {
        tweakId: id,
        keyPath: t?.registryOrCommand ?? id,
        previousValue: t?.defaultValue ?? 'Default',
        appliedValue: t?.targetValue ?? '1',
      };
    });
    const snap = await buildSnapshotRecord(label, profileId, entries, mergedAppliedIds);
    setSnapshots((prev) => [snap, ...prev].slice(0, 25));
    setLastRestorePointStatus(
      `Punto di ripristino pronto · Snapshot ${snap.id.slice(-8)}`
    );
    return snap;
  };

  const handleOpenOneClick = (
    tweaksScope: ModuleTweakDef[],
    label: string,
    initialLevel: OptimizeLevel = 'safe'
  ) => {
    setOneClickState({
      open: true,
      scopeLabel: label,
      tweaks: tweaksScope,
      initialLevel,
    });
  };

  const handleCreatePreRunSnapshot = async (
    targetIds: string[],
    label: string,
    previousIds: string[]
  ) => {
    const snap = await createBackupForIds(targetIds, label, previousIds);
    return { snapshotId: snap.id, hash: snap.sha256Hash };
  };

  const handleUndoOneClick = (previousIds: string[], label: string) => {
    setAppliedTweakIds(previousIds);
    setLastRestorePointStatus(`Ripristinato stato precedente · ${label}`);
  };

  const runDesktopBatchWithProgress = async (
    tweakIds: string[],
    label: string,
    apply: boolean
  ): Promise<BatchTweakResult | null> => {
    if (!isTauriDesktop() || tweakIds.length === 0) return null;
    setBatchProgress({
      label,
      current: 0,
      total: tweakIds.length,
      message: apply ? 'Avvio applicazione in background...' : 'Avvio ripristino in background...',
    });
    const unlisten = await listenTauriEvent<BatchProgressEvent>(
      ONECLICK_PROGRESS_EVENT,
      (evt) => {
        setBatchProgress({
          label,
          current: evt.current,
          total: evt.total > 0 ? evt.total : tweakIds.length,
          message: evt.message || evt.title,
        });
      }
    );
    try {
      return await invokeTweaksBatch(tweakIds, label, apply, false);
    } finally {
      unlisten();
      setBatchProgress(null);
    }
  };

  const executeToggleTweak = async (tweak: ModuleTweakDef, nextState: boolean) => {
    if (dryRunMode) {
      setDryRunPreview({
        label: `Anteprima Dry Run: ${nextState ? 'Attiva' : 'Disattiva'} "${tweak.title}"`,
        tweaks: [tweak],
      });
      return;
    }
    if (isTauriDesktop()) {
      try {
        await invokeTweakCommand(tweak.tauriCommand, nextState, false);
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        const msg = `${tweak.title}: ${reason}`;
        setLastRestorePointStatus(`Errore: ${msg}`);
        setActionFeedback({ type: 'error', message: msg });
        await syncAppliedTweaksFromDesktop();
        return;
      }
    }
    const mergedIds = nextState
      ? Array.from(new Set([...appliedTweakIds, tweak.id]))
      : appliedTweakIds.filter((id) => id !== tweak.id);
    setAppliedTweakIds(mergedIds);
    setActionFeedback({
      type: 'ok',
      message: `${tweak.title} ${nextState ? 'applicato e verificato' : 'ripristinato ai valori originali'}.`,
    });
    await createBackupForIds(
      [tweak.id],
      `${nextState ? 'Attiva' : 'Disattiva'}: ${tweak.title}`,
      mergedIds
    );
  };

  const handleToggleTweak = async (tweak: ModuleTweakDef, nextState: boolean) => {
    const access = getTweakAccessMeta(tweak);
    if (nextState && !canAccessTweak(session.plan, access.tier)) {
      setUpgradeModal({ open: true, tweakTitle: tweak.title });
      return;
    }
    if (nextState && access.level === 'Estremo' && !dryRunMode) {
      setPendingExtreme({ tweak, strongConfirm: access.strongConfirm });
      return;
    }
    await executeToggleTweak(tweak, nextState);
  };

  const handleRestoreTweak = async (tweak: ModuleTweakDef) => {
    if (isTauriDesktop()) {
      try {
        await invokeTweakCommand(tweak.tauriCommand, false, false);
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        const msg = `Errore ripristino ${tweak.title}: ${reason}`;
        setLastRestorePointStatus(msg);
        setActionFeedback({ type: 'error', message: msg });
        await syncAppliedTweaksFromDesktop();
        return;
      }
    }
    const mergedIds = appliedTweakIds.filter((id) => id !== tweak.id);
    setAppliedTweakIds(mergedIds);
    setActionFeedback({
      type: 'ok',
      message: `${tweak.title} ripristinato al valore originale.`,
    });
    await createBackupForIds(
      [tweak.id],
      `Ripristina: ${tweak.title}`,
      mergedIds
    );
  };

  const handleRestoreModule = async (moduleIds: string[]) => {
    const removeSet = new Set(moduleIds);
    if (isTauriDesktop()) {
      try {
        const res = await runDesktopBatchWithProgress(
          moduleIds,
          `Ripristino Modulo (${moduleIds.length} voci)`,
          false
        );
        const audited = await syncAppliedTweaksFromDesktop();
        const mergedIds = audited ?? appliedTweakIds.filter((id) => !res || !res.applied_ids.includes(id));
        if (res && res.error_count > 0) {
          setActionFeedback({
            type: 'error',
            message: `Ripristinati ${res.applied_count}/${res.total} tweak. Primo errore: ${res.failed[0]?.message ?? 'verifica log'}`,
          });
        } else {
          setActionFeedback({
            type: 'ok',
            message: `Modulo ripristinato (${res?.applied_count ?? moduleIds.length} tweak).`,
          });
        }
        await createBackupForIds(moduleIds, `Ripristino Modulo (${moduleIds.length} voci)`, mergedIds);
        return;
      } catch (err) {
        setActionFeedback({
          type: 'error',
          message: `Errore ripristino modulo: ${err instanceof Error ? err.message : String(err)}`,
        });
        return;
      }
    }
    const mergedIds = appliedTweakIds.filter((id) => !removeSet.has(id));
    setAppliedTweakIds(mergedIds);
    await createBackupForIds(
      moduleIds,
      `Ripristino Modulo (${moduleIds.length} voci)`,
      mergedIds
    );
  };

  const handleOptimizeAllLowRisk = async () => {
    const lowRiskTweaks = MODULE_TWEAKS.filter((t) => t.riskLevel === 'Basso');
    if (dryRunMode) {
      setDryRunPreview({
        label: `Anteprima Dry Run: Ottimizza Tutto (${lowRiskTweaks.length} Tweak Rischio Basso)`,
        tweaks: lowRiskTweaks,
      });
      return;
    }
    const lowRiskIds = getLowRiskTweakIds(MODULE_TWEAKS, 'Basso');
    if (isTauriDesktop()) {
      try {
        const res = await runDesktopBatchWithProgress(
          lowRiskIds,
          `Ottimizza Tutto (${lowRiskIds.length} Tweak Rischio Basso)`,
          true
        );
        const audited = await syncAppliedTweaksFromDesktop();
        const mergedIds = audited ?? Array.from(new Set([...appliedTweakIds, ...(res?.applied_ids ?? [])]));
        if (res && res.error_count > 0) {
          setActionFeedback({
            type: 'error',
            message: `Applicati ${res.applied_count}/${res.total} tweak sicuri. Errore: ${res.failed[0]?.message ?? 'verifica log'}`,
          });
        } else {
          setActionFeedback({
            type: 'ok',
            message: `Ottimizzazione sicura completata: ${res?.applied_count ?? lowRiskIds.length} tweak applicati e verificati.`,
          });
        }
        await createBackupForIds(
          res?.applied_ids ?? lowRiskIds,
          `Ottimizza Tutto (${lowRiskIds.length} Tweak Rischio Basso)`,
          mergedIds,
          'low_risk_auto'
        );
        return;
      } catch (err) {
        setActionFeedback({
          type: 'error',
          message: `Errore One-Click sicuri: ${err instanceof Error ? err.message : String(err)}`,
        });
        return;
      }
    }
    const mergedIds = Array.from(new Set([...appliedTweakIds, ...lowRiskIds]));
    setAppliedTweakIds(mergedIds);
    await createBackupForIds(
      lowRiskIds,
      `Ottimizza Tutto (${lowRiskIds.length} Tweak Rischio Basso)`,
      mergedIds,
      'low_risk_auto'
    );
  };

  const handleApplyTweaksWithBackup = async (tweakIds: string[], label: string) => {
    if (isTauriDesktop()) {
      try {
        const res = await runDesktopBatchWithProgress(tweakIds, label, true);
        const audited = await syncAppliedTweaksFromDesktop();
        const mergedIds = audited ?? Array.from(new Set([...appliedTweakIds, ...(res?.applied_ids ?? [])]));
        if (res && res.error_count > 0) {
          setActionFeedback({
            type: 'error',
            message: `${label}: applicati ${res.applied_count}/${res.total}. Errore: ${res.failed[0]?.message ?? 'verifica permessi'}`,
          });
        } else {
          setActionFeedback({
            type: 'ok',
            message: `${label}: ${res?.applied_count ?? tweakIds.length} tweak applicati e verificati.`,
          });
        }
        await createBackupForIds(res?.applied_ids ?? tweakIds, label, mergedIds);
        return;
      } catch (err) {
        setActionFeedback({
          type: 'error',
          message: `Errore ${label}: ${err instanceof Error ? err.message : String(err)}`,
        });
        return;
      }
    }
    const mergedIds = Array.from(new Set([...appliedTweakIds, ...tweakIds]));
    setAppliedTweakIds(mergedIds);
    await createBackupForIds(tweakIds, label, mergedIds);
  };

  const handleQuickOptimizeMax = async () => {
    const allIds = MODULE_TWEAKS.map((t) => t.id);
    if (isTauriDesktop()) {
      try {
        const res = await runDesktopBatchWithProgress(
          allIds,
          `1-Click Optimize Max (${allIds.length} Tweaks)`,
          true
        );
        const audited = await syncAppliedTweaksFromDesktop();
        const mergedIds = audited ?? (res?.applied_ids ?? []);
        if (res && res.error_count > 0) {
          setActionFeedback({
            type: 'error',
            message: `Optimize Max: ${res.applied_count}/${res.total} applicati (${res.error_count} saltati/errori: ${res.failed[0]?.message ?? ''}).`,
          });
        } else {
          setActionFeedback({
            type: 'ok',
            message: `Optimize Max completato: ${res?.applied_count ?? allIds.length} tweak applicati e verificati.`,
          });
        }
        await createBackupForIds(
          res?.applied_ids ?? allIds,
          `1-Click Optimize Max (${allIds.length} Tweaks)`,
          mergedIds,
          'fortnite_cash_cup'
        );
        return;
      } catch (err) {
        setActionFeedback({
          type: 'error',
          message: `Errore Optimize Max: ${err instanceof Error ? err.message : String(err)}`,
        });
        return;
      }
    }
    setAppliedTweakIds(allIds);
    setActiveProfileId('fortnite_cash_cup');
    await createBackupForIds(
      allIds,
      `1-Click Optimize Max (${allIds.length} Tweaks)`,
      allIds,
      'fortnite_cash_cup'
    );
  };

  const handleApplyProfile = async (profile: ProfileDef) => {
    setApplyingProfileId(profile.id);
    try {
      if (isTauriDesktop()) {
        const planOutcome = await invokeApplyPowerPlan(profile.id);
        if (!planOutcome || !planOutcome.verified) {
          throw new Error(
            planOutcome?.message ?? `Verifica powercfg /getactivescheme fallita per ${profile.name}.`
          );
        }

        let batchRes: BatchTweakResult | null = null;
        if (profile.tweakIds.length === 0) {
          if (appliedTweakIds.length > 0) {
            batchRes = await runDesktopBatchWithProgress(
              appliedTweakIds,
              `Ripristino ${profile.name}`,
              false
            );
          }
        } else {
          batchRes = await runDesktopBatchWithProgress(
            profile.tweakIds,
            `Profilo: ${profile.name}`,
            true
          );
        }

        const audited = await syncAppliedTweaksFromDesktop();
        const finalIds = audited ?? (batchRes?.applied_ids ?? (profile.tweakIds.length === 0 ? [] : appliedTweakIds));
        setActiveProfileId(profile.id);

        const summaryText = batchRes
          ? `${planOutcome.message} · Tweak ${batchRes.applied_count}/${batchRes.total}${
              batchRes.error_count > 0
                ? ` (${batchRes.error_count} saltati/errori: ${batchRes.failed[0]?.message ?? ''})`
                : ''
            }`
          : planOutcome.message;

        setActionFeedback({
          type: batchRes && batchRes.error_count > 0 ? 'info' : 'ok',
          message: summaryText,
        });
        setLastRestorePointStatus(planOutcome.message);
        await createBackupForIds(
          batchRes?.applied_ids ?? profile.tweakIds,
          `Profilo: ${profile.name}`,
          finalIds,
          profile.id
        );
        return;
      }

      setAppliedTweakIds([...profile.tweakIds]);
      setActiveProfileId(profile.id);
      setActionFeedback({
        type: 'ok',
        message: `Profilo "${profile.name}" selezionato (${profile.tweakIds.length} tweak). Avvia l'app desktop Windows per applicare il power plan con powercfg.`,
      });
      await createBackupForIds(
        profile.tweakIds,
        `Profilo: ${profile.name}`,
        [...profile.tweakIds],
        profile.id
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setActionFeedback({
        type: 'error',
        message: `Errore applicazione profilo ${profile.name}: ${msg}`,
      });
    } finally {
      setApplyingProfileId(null);
    }
  };

  const handleRestoreSnapshot = async (snap: SnapshotRecord) => {
    if (isTauriDesktop()) {
      setApplyingProfileId('snapshot');
      try {
        const nextSet = new Set(snap.appliedTweakIds);
        const toRestore = MODULE_TWEAKS.filter(
          (t) => appliedTweakIds.includes(t.id) && !nextSet.has(t.id)
        ).map((t) => t.id);
        const toApply = MODULE_TWEAKS.filter(
          (t) => nextSet.has(t.id) && !appliedTweakIds.includes(t.id)
        ).map((t) => t.id);

        if (toRestore.length > 0) {
          await runDesktopBatchWithProgress(toRestore, `Ripristina snapshot ${snap.id.slice(-8)}`, false);
        }
        if (toApply.length > 0) {
          await runDesktopBatchWithProgress(toApply, `Applica snapshot ${snap.id.slice(-8)}`, true);
        }
        await syncAppliedTweaksFromDesktop();
        if (snap.profileId) setActiveProfileId(snap.profileId);
        const msg = `Ripristinato snapshot ${snap.id.slice(-8)}`;
        setLastRestorePointStatus(msg);
        setActionFeedback({ type: 'ok', message: msg });
        return;
      } catch (err) {
        setActionFeedback({
          type: 'error',
          message: `Errore ripristino snapshot: ${err instanceof Error ? err.message : String(err)}`,
        });
        return;
      } finally {
        setApplyingProfileId(null);
      }
    }
    setAppliedTweakIds(snap.appliedTweakIds);
    if (snap.profileId) setActiveProfileId(snap.profileId);
    setLastRestorePointStatus(`Ripristinato snapshot ${snap.id.slice(-8)}`);
  };

  const handleRestoreEverything = async () => {
    if (isTauriDesktop()) {
      setApplyingProfileId('restore_all');
      try {
        const targets = appliedTweakIds.length > 0
          ? appliedTweakIds
          : MODULE_TWEAKS.map((t) => t.id);
        const res = await runDesktopBatchWithProgress(targets, 'Ripristina Tutto Default', false);
        const planRes = await invokeApplyPowerPlan('safe_default');
        await syncAppliedTweaksFromDesktop();
        setActiveProfileId('safe_default');
        const msg = res && res.error_count > 0
          ? `Ripristinati ${res.applied_count}/${res.total} tweak (${res.error_count} errori: ${res.failed[0]?.message ?? ''})`
          : `Tutti i tweak ripristinati ai valori Windows originali · ${planRes?.scheme_name ?? 'Bilanciato'}`;
        setLastRestorePointStatus(msg);
        setActionFeedback({ type: res && res.error_count > 0 ? 'error' : 'ok', message: msg });
        return;
      } catch (err) {
        setActionFeedback({
          type: 'error',
          message: `Errore Ripristina Tutto: ${err instanceof Error ? err.message : String(err)}`,
        });
        return;
      } finally {
        setApplyingProfileId(null);
      }
    }
    setAppliedTweakIds([]);
    setActiveProfileId('safe_default');
    setLastRestorePointStatus('Tutti i tweak riportati ai valori Windows originali');
  };

  const handleApplyCustomKbmDelay = async (cfg: CustomKbmDelaySettings) => {
    setKbmDelayConfig(cfg);
    const affectedIds = [
      'kbm_epp_off',
      'kbm_markc_fix',
      'kbm_mouse_sensitivity_raw_10',
      'kbm_mouse_hover_time_min',
      'kbm_mouse_queue',
      'kbm_keyboard_queue',
      'kbm_keyboard_repeat_max',
      'kbm_accessibility_keys_off',
    ];
    const affectedTweaks = MODULE_TWEAKS.filter((t) => affectedIds.includes(t.id));
    if (dryRunMode) {
      setDryRunPreview({
        label: `Anteprima Dry Run: Delay Mouse & Tastiera (Delay ${cfg.keyboardDelay} · Queue ${cfg.mouseQueueSize}/${cfg.keyboardQueueSize} · ${cfg.targetPollingHz} Hz)`,
        tweaks: affectedTweaks,
      });
      return;
    }

    if (isTauriDesktop()) {
      try {
        await invokeCustomKbmDelay(cfg, false);
      } catch (err) {
        const msg = `Errore Delay Studio: ${err instanceof Error ? err.message : String(err)}`;
        setLastRestorePointStatus(msg);
        setActionFeedback({ type: 'error', message: msg });
        return;
      }
    }

    const nextSet = new Set(appliedTweakIds);
    if (cfg.eppOff) nextSet.add('kbm_epp_off');
    else nextSet.delete('kbm_epp_off');
    nextSet.add('kbm_markc_fix');
    if (cfg.mouseSensitivityNotch === 10) nextSet.add('kbm_mouse_sensitivity_raw_10');
    else nextSet.delete('kbm_mouse_sensitivity_raw_10');
    if (cfg.mouseHoverTimeMs <= 20) nextSet.add('kbm_mouse_hover_time_min');
    else nextSet.delete('kbm_mouse_hover_time_min');
    if (cfg.mouseQueueSize <= 32) nextSet.add('kbm_mouse_queue');
    else nextSet.delete('kbm_mouse_queue');
    if (cfg.keyboardQueueSize <= 32) nextSet.add('kbm_keyboard_queue');
    else nextSet.delete('kbm_keyboard_queue');
    if (cfg.keyboardDelay === 0 && cfg.keyboardSpeed === 31) nextSet.add('kbm_keyboard_repeat_max');
    else nextSet.delete('kbm_keyboard_repeat_max');
    if (!cfg.filterKeysFastRepeat) nextSet.add('kbm_accessibility_keys_off');
    else nextSet.delete('kbm_accessibility_keys_off');

    const mergedIds = Array.from(nextSet);
    setAppliedTweakIds(mergedIds);

    const customEntries = [
      {
        tweakId: 'kbm_delay_keyboard',
        keyPath: 'HKCU\\Control Panel\\Keyboard',
        previousValue: 'Default (1 / 31)',
        appliedValue: `KeyboardDelay=${cfg.keyboardDelay}; KeyboardSpeed=${cfg.keyboardSpeed}`,
      },
      {
        tweakId: 'kbm_delay_filter_keys',
        keyPath: 'HKCU\\Control Panel\\Accessibility\\Keyboard Response',
        previousValue: 'Flags=122 (OFF)',
        appliedValue: `Flags=${getFilterKeysFlags(cfg.filterKeysFastRepeat)}; Wait=${cfg.filterKeysWaitMs}ms; RepeatDelay=${cfg.filterKeysRepeatDelayMs}ms; RepeatRate=${cfg.filterKeysRepeatRateMs}ms; Bounce=${cfg.filterKeysBounceMs}ms`,
      },
      {
        tweakId: 'kbm_delay_queues',
        keyPath: 'HKLM\\SYSTEM\\CurrentControlSet\\Services\\mouclass+kbdclass\\Parameters',
        previousValue: '100 / 100',
        appliedValue: `Mouse=${cfg.mouseQueueSize}; Keyboard=${cfg.keyboardQueueSize}`,
      },
      {
        tweakId: 'kbm_delay_mouse',
        keyPath: 'HKCU\\Control Panel\\Mouse',
        previousValue: 'Hover=400ms / Dbl=500ms / Sens=10',
        appliedValue: `Hover=${cfg.mouseHoverTimeMs}ms; Dbl=${cfg.doubleClickSpeedMs}ms; Sens=${cfg.mouseSensitivityNotch}; EPP=${cfg.eppOff ? 'OFF' : 'ON'}; MarkC=${cfg.markcScalePct}%`,
      },
    ];
    const snap = await buildSnapshotRecord(
      `Delay KBM Studio (${cfg.presetId} · Queue ${cfg.mouseQueueSize}/${cfg.keyboardQueueSize})`,
      null,
      customEntries,
      mergedIds
    );
    setSnapshots((prev) => [snap, ...prev].slice(0, 25));
    setLastRestorePointStatus(
      `Punto di ripristino pronto · Snapshot ${snap.id.slice(-8)}`
    );
  };

  const handleResetKbmDelayDefaults = async () => {
    const winDefault: CustomKbmDelaySettings = {
      presetId: 'win11_default',
      ...KBM_DELAY_PRESETS.win11_default.settings,
    };
    setKbmDelayConfig(winDefault);
    const resetIds = [
      'kbm_epp_off',
      'kbm_markc_fix',
      'kbm_mouse_sensitivity_raw_10',
      'kbm_mouse_hover_time_min',
      'kbm_mouse_queue',
      'kbm_keyboard_queue',
      'kbm_keyboard_repeat_max',
    ];
    await handleRestoreModule(resetIds);
  };

  const handleAddCustomProfile = (name: string, subtitle: string) => {
    const id = `custom_${Date.now()}`;
    const next: ProfileDef = {
      id,
      name,
      subtitle,
      description: `Profilo personalizzato con ${appliedTweakIds.length} ottimizzazioni attive.`,
      recommendedTimerMs: 0.5,
      fortniteFpsCap: 240,
      nvidiaReflexMode: 'On + Boost',
      tweakIds: [...appliedTweakIds],
      builtin: false,
    };
    setCustomProfiles((prev) => [next, ...prev]);
    setActiveProfileId(id);
  };

  const handleDeleteCustomProfile = (id: string) => {
    setCustomProfiles((prev) => prev.filter((p) => p.id !== id));
    if (activeProfileId === id) {
      setActiveProfileId('balanced_daily');
    }
  };

  const handleSaveBenchmark = (
    tweakId: string,
    phase: 'before' | 'after',
    metrics: FpsSampleMetrics
  ) => {
    setBenchmarks((prev) => ({
      ...prev,
      [tweakId]: {
        ...(prev[tweakId] ?? { tweakId }),
        tweakId,
        [phase]: metrics,
      },
    }));
  };

  const handleRescan = async () => {
    setRescanning(true);
    try {
      const [, pingData] = await Promise.all([
        syncAppliedTweaksFromDesktop(),
        invokeRunPingBenchmark(),
      ]);
      const rows = pingData.results ?? [];
      const first =
        rows.find((r) => r.id.startsWith('fn-') && r.reachable && r.avgMs !== null) ??
        rows.find((r) => r.reachable && r.avgMs !== null);
      if (first && first.avgMs !== null) {
        setPingMs(first.avgMs);
        setJitterMs(first.jitterMs ?? 0);
      }
    } catch {
      // Ignore transient offline probe error
    } finally {
      window.setTimeout(() => setRescanning(false), 350);
    }
  };

  const handleSelectNav = (id: ModulePageId) => {
    setActiveTab(id);
    setMobileMenuOpen(false);
  };

  const allNavItems = [...PRIMARY_MODULES, ...UTILITY_MODULES];

  const remainingDays = getRemainingDays(session.expiresAt);

  return (
    <div className="min-h-dvh bg-black text-white flex flex-col relative">
      <SnowfallOverlay enabled={snowEnabled} />

      <div className="relative z-10 flex flex-col flex-1 min-h-dvh">
      {/* Click-through window overlay preview (F8 hotkey, gated by login) */}
      {overlayEnabled && !loginModalOpen && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center">
          <CrosshairSvg config={activeCrosshair} size={120} />
        </div>
      )}

      {/* Top Cockpit Bar */}
      <header className="sticky top-0 z-30 h-14 bg-[#0a0a0a]/95 border-b border-[#2a2a2a] px-2.5 sm:px-4 md:px-5 flex items-center justify-between gap-2 overflow-hidden">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Apri menu navigazione"
            className="lg:hidden btn-ghost p-1.5 sm:p-2 rounded-lg cursor-pointer shrink-0"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>

          <span className="text-sm sm:text-[15px] font-extrabold tracking-tight text-white whitespace-nowrap truncate min-w-0">
            Zeus <span className="text-neutral-400">v1</span>
          </span>

          {/* Hardware strip */}
          <div className="hidden xl:flex items-center gap-2 ml-3 text-[11px] font-mono text-neutral-300">
            <span className="px-2.5 py-1 rounded-md bg-[#141414] border border-[#2a2a2a] whitespace-nowrap">
              CPU (6P+4E)
            </span>
            <span className="px-2.5 py-1 rounded-md bg-[#141414] border border-[#2a2a2a] whitespace-nowrap">
              GPU
            </span>
            <span className="px-2.5 py-1 rounded-md bg-[#141414] border border-[#2a2a2a] whitespace-nowrap">
              Tastiera
            </span>
            <span className="px-2.5 py-1 rounded-md bg-[#141414] border border-[#2a2a2a] whitespace-nowrap">
              Mouse
            </span>
            <span className="px-2.5 py-1 rounded-md bg-[#141414] border border-[#2a2a2a] whitespace-nowrap">
              {pingMs !== null ? `${pingMs} ms / ${jitterMs ?? 0} j` : 'Ping: —'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Active Plan + Remaining Days badge */}
          <button
            type="button"
            data-testid="plan-status-btn"
            onClick={() => setMemberModalOpen(true)}
            className={`px-2 sm:px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 border ${
              session.plan === 'owner'
                ? 'bg-white border-white text-black hover:bg-neutral-200'
                : 'bg-[#141414] border-[#2a2a2a] text-white hover:bg-[#262626]'
            }`}
            title="Account, Licenza & Cambia Password"
          >
            <Crown className={`w-3.5 h-3.5 shrink-0 ${session.plan === 'owner' ? 'text-black' : 'text-white'}`} />
            <span className="text-[10px] font-mono font-extrabold uppercase tracking-wider whitespace-nowrap">
              {session.plan.toUpperCase()}
            </span>
            <span
              className={`hidden min-[420px]:inline text-[10px] font-mono whitespace-nowrap ${
                session.plan === 'owner' ? 'text-neutral-700' : 'text-neutral-400'
              }`}
            >
              {session.plan === 'owner'
                ? '· A vita'
                : remainingDays === null
                  ? '· Sempre'
                  : `· ${remainingDays}g`}
            </span>
          </button>

          <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-medium text-emerald-400 whitespace-nowrap mr-1">
            <span className="w-2 h-2 rounded-full bg-emerald-400" aria-hidden="true" />
            EAC Safe
          </div>
          <button
            type="button"
            data-testid="snow-toggle-btn"
            onClick={() => setSnowEnabled((v) => !v)}
            aria-label={snowEnabled ? 'Disattiva neve' : 'Attiva neve'}
            className={`p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border whitespace-nowrap cursor-pointer transition-colors ${
              snowEnabled
                ? 'bg-white text-black border-white hover:bg-neutral-200'
                : 'btn-ghost text-neutral-300'
            }`}
          >
            <Snowflake className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{snowEnabled ? 'Neve ON' : 'Neve OFF'}</span>
          </button>
          <button
            type="button"
            onClick={handleRescan}
            aria-label="Rescan ping e sistema"
            className="btn-ghost p-1.5 sm:px-3 sm:py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${rescanning ? 'animate-spin text-white' : ''}`} />
            <span className="hidden sm:inline">Rescan</span>
          </button>
        </div>
      </header>

      {/* Expired / Tampered License Banner */}
      {licenseBanner && (
        <div className="bg-red-500/15 border-b border-red-500/40 px-3 py-2 text-center text-xs text-red-300 flex items-center justify-center gap-2">
          <span className="font-bold">{licenseBanner}</span>
          <button
            type="button"
            onClick={() => setUpgradeModal({ open: true, tweakTitle: null })}
            className="underline text-white font-semibold cursor-pointer"
          >
            Rinnova piano
          </button>
          <button
            type="button"
            onClick={() => setLicenseBanner(null)}
            className="ml-2 text-neutral-400 hover:text-white cursor-pointer"
            aria-label="Chiudi avviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Web Preview Demo Banner */}
      {!isTauriDesktop() && (
        <div className="bg-[#0a0a0a]/95 border-b border-[#222222] px-3 py-1.5 text-center text-[11px] text-neutral-300 flex items-center justify-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />
          <span className="truncate">
            <strong>Dati demo:</strong> avvia l'app desktop su Windows per i valori hardware reali (WMI, NVML, P-Cores, WASAPI, timer 0.5 ms).
          </span>
        </div>
      )}

      {/* Action Feedback Banner (exact errors / confirmations) */}
      {actionFeedback && (
        <div
          data-testid="action-feedback-banner"
          className={`border-b px-4 py-2 text-xs flex items-center justify-between gap-3 ${
            actionFeedback.type === 'error'
              ? 'bg-red-950/70 border-red-500/45 text-red-200'
              : actionFeedback.type === 'ok'
                ? 'bg-emerald-950/55 border-emerald-500/40 text-emerald-200'
                : 'bg-[#141414] border-[#2a2a2a] text-neutral-200'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {actionFeedback.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span className="truncate">{actionFeedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            aria-label="Chiudi notifica"
            className="p-1 rounded hover:bg-white/10 text-neutral-300 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Non-blocking Background Progress Bar for Batch / Profiles */}
      {batchProgress && (
        <div
          data-testid="batch-progress-banner"
          className="bg-[#121212] border-b border-[#3a3a3a] px-4 py-2 text-xs flex items-center gap-3"
        >
          <Loader2 className="w-3.5 h-3.5 animate-spin text-white shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="font-semibold text-white truncate">
                {batchProgress.label} · {batchProgress.message}
              </span>
              <span className="font-mono text-neutral-300 shrink-0 ml-2">
                {batchProgress.current}/{batchProgress.total}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-white transition-all duration-150"
                style={{
                  width: `${
                    batchProgress.total > 0
                      ? Math.min(100, Math.round((batchProgress.current / batchProgress.total) * 100))
                      : 0
                  }%`,
                }}
              />
            </div>
          </div>
        </div>
      )}

      <LoginLicenseModal
        isOpen={loginModalOpen}
        expiredBanner={licenseBanner}
        onAuthenticated={(newSession) => {
          setSession(newSession);
          setLicenseBanner(null);
          setLoginModalOpen(false);
        }}
        onContinueFree={() => {
          void invokeSetGuestFreeSession();
          setSession(createGuestFreeSession());
          setLoginModalOpen(false);
        }}
        onOpenUpgrade={() => setUpgradeModal({ open: true, tweakTitle: null })}
      />

      <UpgradePlansModal
        isOpen={upgradeModal.open}
        currentPlan={session.plan}
        lockedTweakTitle={upgradeModal.tweakTitle}
        onClose={() => setUpgradeModal({ open: false, tweakTitle: null })}
      />

      <ExtremeConfirmModal
        tweak={pendingExtreme?.tweak ?? null}
        strongConfirm={pendingExtreme?.strongConfirm ?? false}
        onCancel={() => setPendingExtreme(null)}
        onConfirm={async (tweak) => {
          setPendingExtreme(null);
          await executeToggleTweak(tweak, true);
        }}
      />

      <MemberAccessModal
        isOpen={memberModalOpen}
        onClose={() => setMemberModalOpen(false)}
        session={session}
        onOpenUpgrade={() => setUpgradeModal({ open: true, tweakTitle: null })}
        onOpenLogin={() => setLoginModalOpen(true)}
        onLogout={async () => {
          await invokeLogoutLicense();
          await invokeSetGuestFreeSession();
          setSession(createGuestFreeSession());
          setOverlayEnabled(false);
          setLoginModalOpen(true);
        }}
      />

      <OneClickOptimizeModal
        isOpen={oneClickState.open}
        scopeLabel={oneClickState.scopeLabel}
        tweaks={oneClickState.tweaks}
        appliedTweakIds={appliedTweakIds}
        initialLevel={oneClickState.initialLevel}
        dryRunMode={dryRunMode}
        onClose={() => setOneClickState((prev) => ({ ...prev, open: false }))}
        onCreatePreRunSnapshot={handleCreatePreRunSnapshot}
        onCommitAppliedIds={(nextIds) => {
          setAppliedTweakIds(nextIds);
          void syncAppliedTweaksFromDesktop();
        }}
        onUndoToPrevious={handleUndoOneClick}
      />

      {/* Mobile Horizontal Quick Strip */}
      <nav
        aria-label="Navigazione rapida mobile"
        className="lg:hidden sticky top-14 z-20 flex items-center gap-1.5 overflow-x-auto bg-[#0a0a0a]/95 border-b border-[#2a2a2a] px-3 py-2"
      >
        {allNavItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={`mob_${item.id}`}
              type="button"
              onClick={() => handleSelectNav(item.id)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                active
                  ? 'bg-white text-black border-white font-bold'
                  : 'bg-[#141414] text-neutral-400 border-[#2a2a2a] hover:text-white'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-black' : 'text-neutral-500'}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="flex flex-1 min-h-0 relative">
        {mobileMenuOpen && (
          <button
            type="button"
            aria-label="Chiudi menu navigazione"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden fixed inset-0 top-14 z-30 bg-black/75 backdrop-blur-xs"
          />
        )}
        {/* Left Sidebar Navigation */}
        <aside
          className={`${
            mobileMenuOpen
              ? 'fixed top-14 bottom-0 left-0 z-40 flex overflow-y-auto overscroll-contain pb-24 shadow-2xl'
              : 'hidden lg:flex lg:relative lg:z-20 lg:pb-3'
          } w-64 lg:w-60 shrink-0 flex-col justify-between bg-[#0a0a0a] border-r border-[#2a2a2a] p-3`}
        >
          <div className="space-y-4">
            <div>
              <p className="px-2.5 pb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-500">
                Moduli Principali
              </p>
              <nav aria-label="Moduli Zeus v1" className="flex flex-col gap-1">
                {PRIMARY_MODULES.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectNav(item.id)}
                      className={`w-full px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2.5 text-left transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-white text-black font-bold'
                          : 'text-neutral-400 border border-transparent hover:bg-[#1a1a1a] hover:text-white'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${active ? 'text-black' : 'text-neutral-500'}`}
                      />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="pt-2 border-t border-[#222222]">
              <p className="px-2.5 pb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-500">
                Sistema &amp; Utility
              </p>
              <nav aria-label="Utility e Ripristino" className="flex flex-col gap-1">
                {UTILITY_MODULES.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectNav(item.id)}
                      className={`w-full px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2.5 text-left transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-white text-black font-bold'
                          : 'text-neutral-400 border border-transparent hover:bg-[#1a1a1a] hover:text-white'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${active ? 'text-black' : 'text-neutral-500'}`}
                      />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
          </div>

          {/* Bottom Hardware Stamp */}
          <div className="mt-4 pt-3 border-t border-[#222222] flex items-center gap-2.5 px-1 shrink-0">
            <span className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center text-xs font-extrabold shrink-0">
              ZV
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">Windows 10 / 11</p>
              <p className="text-[10px] text-neutral-500 truncate">Tauri v2 · Rust Nativi</p>
            </div>
          </div>
        </aside>

        {mobileMenuOpen && (
          <div
            className="fixed inset-0 top-14 z-30 bg-black/70 lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
        )}

        {/* Main Viewport */}
        <OneClickSectionProvider
          userPlan={session.plan}
          onRequestUpgrade={(tweak) =>
            setUpgradeModal({ open: true, tweakTitle: tweak.title })
          }
          onOptimizeSection={(sectionTweaks, label) =>
            handleOpenOneClick(sectionTweaks, label, 'safe')
          }
        >
        <main className="flex-1 min-w-0 p-4 pb-28 sm:p-6 sm:pb-24 lg:p-7 lg:pb-8 max-w-[1440px]">
          {activeTab === 'dashboard' && (
            <DashboardView
              tweaks={MODULE_TWEAKS}
              appliedTweakIds={appliedTweakIds}
              lastSnapshotHash={snapshots[0]?.sha256Hash}
              lastRestorePointStatus={lastRestorePointStatus}
              onOptimizeAllLowRisk={handleOptimizeAllLowRisk}
              onOpenOneClick={(level) =>
                handleOpenOneClick(MODULE_TWEAKS, 'Tutto il sistema', level)
              }
              onNavigateModule={(id) => setActiveTab(id as ModulePageId)}
              pressedKeys={pressedKeys}
              recentKeys={recentKeys}
              mouseButtons={mouseButtons}
              mouseVector={mouseVector}
              glowHex={glowHex}
              glowIntensity={glowIntensity}
              onGlowHexChange={setGlowHex}
              onGlowIntensityChange={setGlowIntensity}
              pingMs={pingMs}
              jitterMs={jitterMs}
              kps={kps}
              cps={cps}
              mouseReportsPerSec={mouseReportsPerSec}
              rolloverPeak={rolloverPeak}
              dryRunMode={dryRunMode}
              onToggleDryRunMode={() => {
                setDryRunMode((prev) => {
                  const next = !prev;
                  if (!next) setDryRunPreview(null);
                  return next;
                });
              }}
              dryRunPreview={dryRunPreview}
              onDismissDryRunPreview={() => setDryRunPreview(null)}
            />
          )}

          {activeTab === 'kbm' && (
            <ZeroDelayKbmView
              appliedTweakIds={appliedTweakIds}
              onToggleTweak={handleToggleTweak}
              onRestoreTweak={handleRestoreTweak}
              onRestoreModule={handleRestoreModule}
              onOpenDelayStudio={() => setActiveTab('kbm_delay')}
              livePollingHz={mouseReportsPerSec}
              rolloverPeak={rolloverPeak}
              kps={kps}
              dryRunMode={dryRunMode}
              kbmDelayConfig={kbmDelayConfig}
              onChangeKbmDelayConfig={setKbmDelayConfig}
            />
          )}

          {activeTab === 'kbm_delay' && (
            <KbmDelayStudioView
              config={kbmDelayConfig}
              onChangeConfig={setKbmDelayConfig}
              onApplyConfig={handleApplyCustomKbmDelay}
              onResetDefaults={handleResetKbmDelayDefaults}
              dryRunMode={dryRunMode}
            />
          )}

          {activeTab === 'aim' && (
            <AimTweaksView
              appliedTweakIds={appliedTweakIds}
              onToggleTweak={handleToggleTweak}
              onRestoreTweak={handleRestoreTweak}
              dryRunMode={dryRunMode}
            />
          )}

          {activeTab === 'cpu' && (
            <CpuOptimizationView
              appliedTweakIds={appliedTweakIds}
              onToggleTweak={handleToggleTweak}
              onRestoreTweak={handleRestoreTweak}
              onRestoreModule={handleRestoreModule}
              dryRunMode={dryRunMode}
            />
          )}

          {activeTab === 'gpu' && (
            <GpuTuningView
              appliedTweakIds={appliedTweakIds}
              onToggleTweak={handleToggleTweak}
              onRestoreTweak={handleRestoreTweak}
              onRestoreModule={handleRestoreModule}
              dryRunMode={dryRunMode}
            />
          )}

          {activeTab === 'timer' && (
            <TimerLatencyView
              appliedTweakIds={appliedTweakIds}
              onToggleTweak={handleToggleTweak}
              onRestoreTweak={handleRestoreTweak}
              onRestoreModule={handleRestoreModule}
              dryRunMode={dryRunMode}
            />
          )}

          {activeTab === 'ping' && (
            <PingReducerView
              appliedTweakIds={appliedTweakIds}
              onToggleTweak={handleToggleTweak}
              onRestoreTweak={handleRestoreTweak}
              onRestoreModule={handleRestoreModule}
              onPingUpdate={(avg, jit) => {
                setPingMs(avg);
                setJitterMs(jit);
              }}
              dryRunMode={dryRunMode}
            />
          )}

          {activeTab === 'process' && (
            <ProcessReducerView
              appliedTweakIds={appliedTweakIds}
              onToggleTweak={handleToggleTweak}
              onRestoreTweak={handleRestoreTweak}
              onRestoreModule={handleRestoreModule}
              dryRunMode={dryRunMode}
            />
          )}

          {activeTab === 'fps' && (
            <FpsBoostView
              appliedTweakIds={appliedTweakIds}
              onToggleTweak={handleToggleTweak}
              onRestoreTweak={handleRestoreTweak}
              onRestoreModule={handleRestoreModule}
              dryRunMode={dryRunMode}
            />
          )}

          {activeTab === 'crosshair' && (
            <CrosshairStudioView
              activeCrosshair={activeCrosshair}
              onChangeCrosshair={setActiveCrosshair}
              overlayEnabled={overlayEnabled}
              onToggleOverlay={() => setOverlayEnabled((v) => !v)}
            />
          )}

          {activeTab === 'benchmark' && (
            <BenchmarkView
              records={benchmarks}
              onSaveRecord={handleSaveBenchmark}
              onClearAll={() => setBenchmarks({})}
            />
          )}

          {activeTab === 'audio' && (
            <AudioMicView
              appliedTweakIds={appliedTweakIds}
              onToggleTweak={handleToggleTweak}
              onRestoreTweak={handleRestoreTweak}
              onRestoreModule={handleRestoreModule}
              dryRunMode={dryRunMode}
            />
          )}

          {activeTab === 'catalog' && (
            <TweaksView
              appliedTweakIds={appliedTweakIds}
              onApplyTweaksWithBackup={handleApplyTweaksWithBackup}
              onQuickOptimizeMax={handleQuickOptimizeMax}
              onRestoreAll={handleRestoreEverything}
              lastScanComplete={lastScanComplete}
              onScanComplete={() => setLastScanComplete(true)}
              benchmarks={benchmarks}
              onSaveBenchmark={handleSaveBenchmark}
            />
          )}

          {activeTab === 'profiles' && (
            <ProfilesRestoreView
              activeProfileId={activeProfileId}
              appliedTweakIds={appliedTweakIds}
              snapshots={snapshots}
              customProfiles={customProfiles}
              applyingProfileId={applyingProfileId}
              profileFeedback={actionFeedback}
              onApplyProfile={handleApplyProfile}
              onRestoreSnapshot={handleRestoreSnapshot}
              onRestoreEverything={handleRestoreEverything}
              onAddCustomProfile={handleAddCustomProfile}
              onDeleteCustomProfile={handleDeleteCustomProfile}
            />
          )}

          {activeTab === 'downloads' && <DownloadsView />}

          {activeTab === 'rust' && <RustBackendView />}
        </main>
        </OneClickSectionProvider>
      </div>
      </div>
    </div>
  );
}
