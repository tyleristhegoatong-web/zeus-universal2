import React, { useEffect, useState } from 'react';
import { getTauriInvoke } from '../lib/tauriInvoke';

interface Report {
  hardware: { cpu: string; gpus: string[]; board: string };
  advice: string[];
}

export const HardwarePanel: React.FC = () => {
  const [report, setReport] = useState<Report | null>(null);
  useEffect(() => {
    const invoke = getTauriInvoke();
    if (!invoke) return;
    invoke('cmd_detect_hardware')
      .then((r) => setReport(r as Report))
      .catch(() => setReport(null));
  }, []);
  if (!report) return null;
  const { cpu, gpus, board } = report.hardware;
  return (
    <section className="rounded-xl border border-white/10 bg-black/40 p-4 text-sm text-white">
      <h3 className="font-bold">{cpu || 'Hardware non riconosciuto: solo tweak generici'}</h3>
      <p className="text-white/60">{[...gpus, board].filter(Boolean).join(' · ')}</p>
      <ul className="mt-2 list-disc pl-5 text-white/80">
        {report.advice.map((a) => (
          <li key={a}>{a}</li>
        ))}
      </ul>
    </section>
  );
};
