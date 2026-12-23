import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, Copy, Network, RefreshCw, RotateCcw, Zap } from 'lucide-react';
import { MODULE_TWEAKS, type ModuleTweakDef } from '../../data/tweakModules';
import { pickFastestDns } from '../../lib/optimizerCore';
import { invokeRunPingBenchmark, type PingProbeResult } from '../../lib/tauriInvoke';
import { ModuleTweakList } from '../ModuleTweakList';

interface PingReducerViewProps {
  appliedTweakIds: string[];
  onToggleTweak: (tweak: ModuleTweakDef, nextState: boolean) => void;
  onRestoreTweak: (tweak: ModuleTweakDef) => void;
  onRestoreModule: (tweakIds: string[]) => void;
  onPingUpdate: (avgMs: number, jitterMs: number) => void;
  dryRunMode?: boolean;
}

export const PingReducerView: React.FC<PingReducerViewProps> = ({
  appliedTweakIds,
  onToggleTweak,
  onRestoreTweak,
  onRestoreModule,
  onPingUpdate,
  dryRunMode = false,
}) => {
  const [probing, setProbing] = useState(false);
  const [results, setResults] = useState<PingProbeResult[]>([]);
  const [measuredAt, setMeasuredAt] = useState<string | null>(null);
  const [probeError, setProbeError] = useState<string | null>(null);
  const [copiedDns, setCopiedDns] = useState(false);

  const pingTweaks = MODULE_TWEAKS.filter((t) => t.moduleId === 'ping');

  const fastestDns = useMemo(() => pickFastestDns(results), [results]);

  const runProbe = async () => {
    setProbing(true);
    setProbeError(null);
    try {
      const data = await invokeRunPingBenchmark();
      const rows = data.results ?? [];
      if (rows.length === 0) {
        throw new Error('Nessun risultato restituito dal test TCP Fortnite EU / DNS.');
      }
      setResults(rows);
      setMeasuredAt(data.measuredAt);
      const fn = rows.find((r) => r.id.startsWith('fn-') && r.reachable && r.avgMs !== null);
      const fallback = rows.find((r) => r.reachable && r.avgMs !== null);
      const chosen = fn ?? fallback;
      if (chosen && chosen.avgMs !== null) {
        onPingUpdate(chosen.avgMs, chosen.jitterMs ?? 0);
      }
    } catch (err) {
      setProbeError(
        err instanceof Error
          ? err.message
          : 'Errore durante il test ping verso i server Fortnite EU e DNS.'
      );
    } finally {
      setProbing(false);
    }
  };

  const dnsCommand = fastestDns
    ? `Get-NetAdapter -Physical | Where-Object {$_.Status -eq 'Up'} | Set-DnsClientServerAddress -ServerAddresses ("${fastestDns.host}","1.0.0.1")`
    : `Get-NetAdapter -Physical | Where-Object {$_.Status -eq 'Up'} | Set-DnsClientServerAddress -ServerAddresses ("1.1.1.1","1.0.0.1")`;

  const copyDnsCmd = async () => {
    try {
      await navigator.clipboard.writeText(dnsCommand);
      setCopiedDns(true);
      window.setTimeout(() => setCopiedDns(false), 1600);
    } catch {
      setCopiedDns(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#e5e5e5] mb-1">
            Modulo 7 · Ping Reducer
          </p>
          <h1 className="text-2xl md:text-[30px] font-bold tracking-tight text-white">
            Nagle OFF, Throttling Index, NIC Tuning &amp; Test Server EU
          </h1>
          <p className="text-sm text-[#a3a3a3] mt-1 max-w-2xl">
            Disabilita l’algoritmo di Nagle, rimuove il NetworkThrottlingIndex, azzera SystemResponsiveness, ottimizza la scheda di rete e seleziona il DNS più veloce per i server Fortnite EU.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 self-start">
          <button
            type="button"
            disabled={probing}
            onClick={runProbe}
            data-testid="ping-run-probe-btn"
            className="btn-violet px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${probing ? 'animate-spin' : ''}`} />
            {probing ? 'Test EU in corso...' : 'Test Ping Server Fortnite EU + DNS'}
          </button>
          <button
            type="button"
            onClick={() => onRestoreModule(pingTweaks.map((t) => t.id))}
            className="btn-ghost px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#e5e5e5]" />
            Ripristina Modulo Ping
          </button>
        </div>
      </div>

      {/* Live EU Probe + Fastest DNS Picker */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8 cockpit-card rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="text-xs font-bold text-white flex items-center gap-2">
              <Network className="w-4 h-4 text-[#e5e5e5]" />
              Risultati Ping Reali TCP (Fortnite EU &amp; DNS Resolver)
            </h2>
            <span className="text-[11px] font-mono text-[#a3a3a3]">
              {results.length > 0
                ? `${results.length} endpoint · ${
                    measuredAt ? new Date(measuredAt).toLocaleTimeString('it-IT') : 'adesso'
                  }`
                : 'Premi "Test Ping Server"'}
            </span>
          </div>

          {probeError && (
            <div
              data-testid="ping-probe-error"
              className="mb-3 rounded-xl border border-red-500/45 bg-red-500/15 px-3.5 py-2.5 text-xs text-red-200 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{probeError}</span>
            </div>
          )}

          {results.length === 0 ? (
            <div className="rounded-xl bg-[#0a0a0a] border border-white/[0.06] p-6 text-center text-xs text-[#a3a3a3]">
              Avvia il benchmark TCP per misurare in tempo reale ping medio, jitter e packet loss verso Francoforte, Londra, Cloudflare, Google e Quad9.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5" data-testid="ping-results-grid">
              {results.map((r) => (
                <div
                  key={r.id}
                  data-testid={`ping-card-${r.id}`}
                  className="rounded-xl bg-[#0a0a0a] border border-white/[0.08] p-3 flex flex-col justify-between gap-2"
                >
                  <div>
                    <p className="text-xs font-bold text-white">{r.label}</p>
                    <p className="text-[10px] font-mono text-[#737373] truncate">
                      {r.region} · {r.host}
                    </p>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-lg font-extrabold font-mono text-white tabular-nums">
                      {r.reachable && r.avgMs !== null ? `${r.avgMs} ms` : 'Timeout'}
                    </span>
                    <span
                      className={`text-[10px] font-mono font-semibold tabular-nums ${
                        r.lossPercent > 0 ? 'text-rose-400' : 'text-emerald-400'
                      }`}
                    >
                      Loss {r.lossPercent}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono text-[#a3a3a3] border-t border-white/[0.06] pt-1.5 tabular-nums">
                    <span className={r.reachable ? 'text-emerald-300' : 'text-neutral-500'}>
                      Jitter: {r.reachable && r.jitterMs !== null ? `${r.jitterMs} ms` : '—'}
                    </span>
                    <span>
                      {r.reachable && r.minMs !== null && r.maxMs !== null
                        ? `${r.minMs}/${r.maxMs} ms`
                        : `${r.received}/${r.sent} pkt`}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="xl:col-span-4 cockpit-card-violet rounded-2xl p-4 flex flex-col justify-between gap-3">
          <div>
            <span className="text-xs font-bold text-white flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-[#e5e5e5]" />
              DNS Più Veloce Consigliato
            </span>
            <p className="text-2xl font-extrabold font-mono text-white mt-2">
              {fastestDns ? `${fastestDns.label} (${fastestDns.host})` : '1.1.1.1 (Default Pro)'}
            </p>
            <p className="text-xs text-emerald-300 font-mono mt-0.5">
              {fastestDns && fastestDns.avgMs !== null
                ? `Latenza misurata: ${fastestDns.avgMs} ms`
                : 'Esegui il test ping per misurare il resolver più rapido'}
            </p>
          </div>

          <div className="rounded-lg bg-[#0a0a0a] border border-white/10 p-2.5 font-mono text-[10px] text-[#d4d4d4] break-all">
            {dnsCommand}
          </div>

          <button
            type="button"
            onClick={copyDnsCmd}
            className="btn-ghost w-full py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {copiedDns ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-[#e5e5e5]" />}
            {copiedDns ? 'Comando DNS Copiato!' : 'Copia Comando PowerShell DNS'}
          </button>
        </div>
      </div>

      {/* Per-Tweak Cards with Filter & Search */}
      <ModuleTweakList
        tweaks={pingTweaks}
        appliedTweakIds={appliedTweakIds}
        onToggleTweak={onToggleTweak}
        onRestoreTweak={onRestoreTweak}
        dryRunMode={dryRunMode}
      />
    </div>
  );
};
