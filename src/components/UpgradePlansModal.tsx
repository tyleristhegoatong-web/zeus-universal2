import React, { useEffect } from 'react';
import { Check, ExternalLink, Lock, ShieldCheck, X } from 'lucide-react';
import { PLANS_CONFIG, type LicensePlan } from '../lib/license';

interface UpgradePlansModalProps {
  isOpen: boolean;
  currentPlan: LicensePlan;
  lockedTweakTitle?: string | null;
  onClose: () => void;
}

export const UpgradePlansModal: React.FC<UpgradePlansModalProps> = ({
  isOpen,
  currentPlan,
  lockedTweakTitle,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      data-testid="upgrade-plans-modal"
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-4 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl my-auto rounded-2xl bg-[#0a0a0a] border border-[#2a2a2a] p-5 sm:p-7"
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#222222]">
          <div>
            <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-neutral-400">
              Piani Licenza · Zeus v1
            </p>
            <h2 className="text-xl sm:text-2xl font-bold text-white mt-1">
              Passa a Pro / Admin
            </h2>
            {lockedTweakTitle && (
              <p className="mt-1.5 text-xs text-neutral-300 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                <span>
                  Per sbloccare <strong className="text-white">{lockedTweakTitle}</strong> serve un piano superiore.
                </span>
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi piani"
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-[#1a1a1a] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-5">
          {PLANS_CONFIG.plans.map((plan) => {
            const isCurrent = currentPlan === plan.id;
            const isAdmin = plan.id === 'admin';
            return (
              <div
                key={plan.id}
                className={`rounded-xl p-4 flex flex-col justify-between border ${
                  isAdmin
                    ? 'bg-[#141414] border-white'
                    : 'bg-[#111111] border-[#2a2a2a]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-white tracking-wide">
                      {plan.name}
                    </h3>
                    {isCurrent && (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 text-[10px] font-bold uppercase">
                        Attuale
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-neutral-400 mt-1">{plan.tagline}</p>

                  <div className="mt-3 pt-3 border-t border-[#222222] text-xs text-neutral-200 flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>{plan.coverageLabel}</span>
                  </div>

                  <div className="mt-4 space-y-2">
                    {plan.pricing.map((opt) => (
                      <div
                        key={opt.durationLabel}
                        className="flex items-center justify-between rounded-lg bg-black border border-[#242424] px-3 py-2 text-xs"
                      >
                        <span className="text-neutral-300">{opt.durationLabel}</span>
                        <span className="font-mono font-bold text-white">
                          {opt.priceEur === 0 ? 'Gratis' : `€${opt.priceEur}`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {plan.id !== 'free' && (
                  <a
                    href={PLANS_CONFIG.discordUrl}
                    target="_blank"
                    rel="noreferrer"
                    className={`mt-4 w-full py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                      isAdmin
                        ? 'bg-white text-black hover:bg-neutral-200'
                        : 'bg-[#1f1f1f] text-white border border-[#3a3a3a] hover:bg-[#2a2a2a]'
                    }`}
                  >
                    <span>{PLANS_CONFIG.discordLabel}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-5 pt-4 border-t border-[#222222] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-neutral-400">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            Attivazione immediata tramite key Ed25519 legata al tuo ID PC.
          </span>
          <a
            href={PLANS_CONFIG.discordUrl}
            target="_blank"
            rel="noreferrer"
            className="text-white hover:underline font-medium inline-flex items-center gap-1"
          >
            {PLANS_CONFIG.discordLabel}
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>
    </div>
  );
};
