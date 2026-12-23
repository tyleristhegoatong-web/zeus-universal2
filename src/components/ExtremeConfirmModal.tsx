import React, { useEffect, useState } from 'react';
import { AlertTriangle, RotateCcw, X } from 'lucide-react';
import type { ModuleTweakDef } from '../data/tweakModules';

interface ExtremeConfirmModalProps {
  tweak: ModuleTweakDef | null;
  strongConfirm: boolean;
  onCancel: () => void;
  onConfirm: (tweak: ModuleTweakDef) => void;
}

export const ExtremeConfirmModal: React.FC<ExtremeConfirmModalProps> = ({
  tweak,
  strongConfirm,
  onCancel,
  onConfirm,
}) => {
  const [typed, setTyped] = useState('');

  useEffect(() => {
    setTyped('');
  }, [tweak?.id]);

  useEffect(() => {
    if (!tweak) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tweak, onCancel]);

  if (!tweak) return null;

  const canApply = !strongConfirm || typed.trim().toUpperCase() === 'CONFERMO';

  return (
    <div
      data-testid="extreme-confirm-modal"
      onClick={onCancel}
      className="fixed inset-0 z-[65] flex items-center justify-center bg-black/85 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-[#0a0a0a] border border-red-500/50 p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2 text-red-400">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <h2 className="text-lg font-bold text-white">Sei sicuro?</h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Annulla"
            className="p-1 rounded-lg text-neutral-400 hover:text-white hover:bg-[#1a1a1a] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-2 inline-flex items-center px-2 py-0.5 rounded bg-red-500/15 border border-red-500/40 text-red-400 text-[10px] font-bold uppercase tracking-wider">
          RISCHIOSO · {strongConfirm ? 'Conferma Forte' : 'Tier Admin'}
        </div>

        <h3 className="mt-3 text-sm font-bold text-white">{tweak.title}</h3>

        <div className="mt-3 space-y-2.5 text-xs text-neutral-300">
          <div className="rounded-xl bg-[#141414] border border-[#2a2a2a] p-3">
            <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-400 mb-1">
              Cosa fa
            </p>
            <p className="leading-relaxed">{tweak.shortExplanation}</p>
          </div>

          <div className="rounded-xl bg-red-500/10 border border-red-500/35 p-3">
            <p className="text-[10px] font-mono uppercase tracking-wider text-red-400 mb-1">
              Rischio
            </p>
            <p className="leading-relaxed text-red-200">
              {tweak.warningNote ||
                'Modifica avanzata di Windows consigliata solo a utenti esperti. Può influire sulla stabilità o sulla sicurezza del sistema.'}
            </p>
          </div>

          <div className="rounded-xl bg-[#141414] border border-[#2a2a2a] p-3">
            <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-400 mb-1 flex items-center gap-1">
              <RotateCcw className="w-3 h-3" />
              Come tornare indietro
            </p>
            <p className="leading-relaxed">
              Usa il pulsante <strong>Ripristina</strong> su questa scheda oppure <strong>Ripristina tutto</strong> nella sezione Profili &amp; Backup JSON.
              {tweak.requiresReboot ? ' Richiede riavvio di Windows.' : ''}
            </p>
          </div>
        </div>

        {strongConfirm && (
          <div className="mt-4">
            <label className="block text-xs text-neutral-300 mb-1.5">
              Scrivi <strong className="text-red-400 font-mono">CONFERMO</strong> per abilitare il tweak:
            </label>
            <input
              type="text"
              data-testid="extreme-confirm-input"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="CONFERMO"
              className="w-full rounded-xl bg-[#141414] border border-red-500/40 px-3 py-2 text-sm font-mono text-white placeholder:text-neutral-600 focus:outline-none focus:border-red-400"
            />
          </div>
        )}

        <div className="mt-5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-xl bg-[#161616] border border-[#2a2a2a] text-xs font-semibold text-white hover:bg-[#262626] cursor-pointer"
          >
            Annulla
          </button>
          <button
            type="button"
            data-testid="extreme-confirm-apply-btn"
            disabled={!canApply}
            onClick={() => onConfirm(tweak)}
            className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-500 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            Applica comunque
          </button>
        </div>
      </div>
    </div>
  );
};
