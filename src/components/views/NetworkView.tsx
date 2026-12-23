import React, { useState } from 'react';
import { Activity, RefreshCw, ShieldCheck, Wifi } from 'lucide-react';
import { invokeRunPingBenchmark, type PingProbeResult } from '../../lib/tauriInvoke';

interface NetworkViewProps {
  onPingUpdate: (avgMs: number | null, jitterMs: number | null) => void;
}

export const NetworkView: React.FC<NetworkViewProps> = ({ onPingUpdate }) => {
  const [probing, setProbing] = useState(false);
  const [results, setResults] = useState<PingProbeResult[]>([]);
  const [measuredAt, setMeasuredAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nagleDisabled, setNagleDisabled] = useState(false);
  const [eeeDisabled, setEeeDisabled] = useState(true);

  const runProbe = async () => {
    setProbing(true);
    setError(null);
    try {
      const data = await invokeRunPingBenchmark();
      const list = data.results ?? [];
      setResults(list);
      setMeasuredAt(data.measuredAt);
      const firstReachable = list.find((r) => r.reachable && r.avgMs !== null);
      if (firstReachable) {
        onPingUpdate(firstReachable.avgMs, firstReachable.jitterMs);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore probe di rete');
    } finally {
      setProbing(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FF2A4A] mb-1">
            Network &amp; Ping Lab
          </p>
          <h1 className="text-2xl md:text-[30px] font-bold tracking-tight text-[#F6F1F2]">
            Routing DNS &amp; Fortnite EU
          </h1>
          <p className="text-sm text-[#9e8f93] mt-1 max-w-2xl">
            Audit scheda di rete attiva, tuning reversibile Nagle (`TcpAckFrequency` / `TCPNoDelay`) e benchmark TCP reale verso DNS e server Fortnite EU.
          </p>
        </div>

        <button
          type="button"
          onClick={runProbe}
          disabled={probing}
          className="btn-crimson px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${probing ? 'animate-spin' : ''}`} />
          {probing ? 'Test in corso…' : 'Avvia Benchmark Reale'}
        </button>
      </div>

      {/* Adapter Audit + Reversible Registry Tuning */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="cockpit-card rounded-xl p-5">
          <h2 className="text-sm font-semibold text-[#F6F1F2] flex items-center gap-2 mb-3">
            <Wifi className="w-4 h-4 text-[#FF2A4A]" />
            Audit Scheda di Rete Attiva
          </h2>
          <dl className="divide-y divide-white/[0.06] text-xs">
            <div className="py-2 flex justify-between">
              <dt className="text-[#8d7d81]">Interfaccia</dt>
              <dd className="font-mono text-[#F6F1F2]">Ethernet 1 Gbps (GbE)</dd>
            </div>
            <div className="py-2 flex justify-between">
              <dt className="text-[#8d7d81]">Energy Efficient Ethernet (EEE)</dt>
              <dd className="font-mono text-emerald-400">
                {eeeDisabled ? 'Disabled (consigliato)' : 'Enabled'}
              </dd>
            </div>
            <div className="py-2 flex justify-between">
              <dt className="text-[#8d7d81]">TcpAckFrequency / TCPNoDelay</dt>
              <dd className="font-mono text-[#F6F1F2]">
                {nagleDisabled ? '1 / 1 (Low Delay)' : 'Default Windows'}
              </dd>
            </div>
          </dl>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setEeeDisabled((v) => !v)}
              className="btn-ghost px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer"
            >
              Toggle EEE Diff
            </button>
            <button
              type="button"
              onClick={() => setNagleDisabled((v) => !v)}
              className="btn-ghost px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer"
            >
              Toggle Nagle Diff
            </button>
          </div>
        </div>

        <div className="cockpit-card rounded-xl p-5">
          <h2 className="text-sm font-semibold text-[#F6F1F2] flex items-center gap-2 mb-3">
            <ShieldCheck className="w-4 h-4 text-[#FF2A4A]" />
            Anteprima Chiave Registro Reversibile
          </h2>
          <div className="rounded-lg bg-black/60 border border-white/[0.06] p-3 font-mono text-[11px] leading-relaxed overflow-x-auto">
            <p className="text-[#9e8f93]">
              HKLM\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters\Interfaces\&lt;NIC_GUID&gt;
            </p>
            <p className="mt-2 text-amber-300">- &quot;TcpAckFrequency&quot;: (non impostato / default 2)</p>
            <p className="text-emerald-400">
              + &quot;TcpAckFrequency&quot;=dword:{nagleDisabled ? '00000001' : '00000002'}
            </p>
            <p className="text-emerald-400">
              + &quot;TCPNoDelay&quot;=dword:{nagleDisabled ? '00000001' : '00000000'}
            </p>
          </div>
          <p className="text-[11px] text-[#8d7d81] mt-2.5">
            Nota: Fortnite usa principalmente UDP per i pacchetti di gioco; la disabilitazione Nagle aiuta comunque chat/API e connessioni TCP ausiliarie. Ripristino automatico tramite JSON snapshot.
          </p>
        </div>
      </div>

      {/* Live Server-Side TCP Probe Results */}
      <div className="cockpit-card rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="text-sm font-semibold text-[#F6F1F2] flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#FF2A4A]" />
            Risultati Benchmark Ping / Jitter (Server TCP Probe)
          </h2>
          {measuredAt && (
            <span className="font-mono text-[11px] text-[#8d7d81]">
              Misurato alle {new Date(measuredAt).toLocaleTimeString('it-IT')}
            </span>
          )}
        </div>

        {error && (
          <p className="text-xs text-[#FF6B81] bg-[#2a1016] border border-[#E11D48]/35 rounded-lg p-3 mb-3">
            Errore durante il benchmark: {error}
          </p>
        )}

        {results.length === 0 ? (
          <div className="rounded-lg border border-dashed border-white/[0.12] p-8 text-center">
            <p className="text-sm text-[#a8999d]">
              Nessun benchmark eseguito in questa sessione.
            </p>
            <p className="text-xs text-[#756569] mt-1">
              Premi &quot;Avvia Benchmark Reale&quot; per misurare latenza TCP e jitter reali verso 1.1.1.1, 8.8.8.8, 9.9.9.9 e server Fortnite EU.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] text-[#8d7d81] uppercase text-[10px] tracking-wider">
                  <th className="py-2.5 pr-4">Target</th>
                  <th className="py-2.5 pr-4">Host</th>
                  <th className="py-2.5 pr-4 text-right">Min</th>
                  <th className="py-2.5 pr-4 text-right">Avg</th>
                  <th className="py-2.5 pr-4 text-right">Max</th>
                  <th className="py-2.5 pr-4 text-right">Jitter</th>
                  <th className="py-2.5 text-right">Loss</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {results.map((r) => (
                  <tr key={r.id} className="hover:bg-white/[0.02]">
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-[#F6F1F2]">{r.label}</p>
                      <p className="text-[11px] text-[#8d7d81]">{r.region}</p>
                    </td>
                    <td className="py-3 pr-4 font-mono text-[#a8999d]">{r.host}</td>
                    <td className="py-3 pr-4 font-mono text-right text-[#F6F1F2]">
                      {r.minMs !== null ? `${r.minMs} ms` : '—'}
                    </td>
                    <td className="py-3 pr-4 font-mono text-right font-bold text-[#FF2A4A]">
                      {r.avgMs !== null ? `${r.avgMs} ms` : 'timeout'}
                    </td>
                    <td className="py-3 pr-4 font-mono text-right text-[#F6F1F2]">
                      {r.maxMs !== null ? `${r.maxMs} ms` : '—'}
                    </td>
                    <td className="py-3 pr-4 font-mono text-right text-amber-300">
                      {r.jitterMs !== null ? `${r.jitterMs} ms` : '—'}
                    </td>
                    <td className="py-3 font-mono text-right">
                      <span className={r.lossPercent > 0 ? 'text-[#FF6B81]' : 'text-emerald-400'}>
                        {r.lossPercent}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
