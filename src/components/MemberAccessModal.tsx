import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Lock,
  LogOut,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  getRemainingDays,
  type ActiveLicenseSession,
} from '../lib/license';
import {
  invokeChangeLicensePassword,
  invokeGetPcId,
  isTauriDesktop,
} from '../lib/tauriInvoke';

interface MemberAccessModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: ActiveLicenseSession;
  onOpenUpgrade: () => void;
  onOpenLogin: () => void;
  onLogout: () => void;
}

export function MemberAccessModal({
  isOpen,
  onClose,
  session,
  onOpenUpgrade,
  onOpenLogin,
  onLogout,
}: MemberAccessModalProps) {
  const [pcId, setPcId] = useState('...');
  const [copiedPc, setCopiedPc] = useState(false);
  const [showPwdForm, setShowPwdForm] = useState(false);
  const [oldPwd, setOldPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
    setShowPwdForm(false);
    setOldPwd('');
    setNewPwd('');
    invokeGetPcId().then((id) => setPcId(id));
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const remainingDays = getRemainingDays(session.expiresAt);

  const handleCopyPcId = async () => {
    try {
      await navigator.clipboard.writeText(pcId);
      setCopiedPc(true);
      window.setTimeout(() => setCopiedPc(false), 1800);
    } catch {
      setCopiedPc(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!oldPwd || newPwd.length < 4) {
      setFeedback({ ok: false, text: 'Inserisci la password attuale e una nuova di almeno 4 caratteri.' });
      return;
    }
    if (!isTauriDesktop() || session.isGuestFree) {
      setFeedback({
        ok: false,
        text: 'Cambio password disponibile solo con una licenza attiva sull\'app desktop Windows.',
      });
      return;
    }
    try {
      const msg = await invokeChangeLicensePassword(oldPwd, newPwd, session.key || undefined);
      setFeedback({ ok: true, text: msg || 'Password aggiornata.' });
      setOldPwd('');
      setNewPwd('');
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : String(err) });
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md my-auto rounded-2xl bg-[#0a0a0a] border border-[#2a2a2a] p-6"
      >
        <div className="flex items-center justify-between pb-4 border-b border-[#222222]">
          <span className="flex items-center gap-2 text-[11px] font-mono tracking-wider text-neutral-300 uppercase">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            Account &amp; Licenza
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi"
            className="p-1 rounded-lg text-neutral-400 hover:text-white hover:bg-[#1a1a1a] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 rounded-xl bg-[#121212] border border-[#2a2a2a] p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-neutral-400">Utente</p>
            <p className="text-base font-bold text-white">{session.username}</p>
            <p className="text-[11px] text-neutral-400 mt-0.5 font-mono">
              {session.plan === 'owner'
                ? 'Unica licenza esclusiva · Gratis a vita'
                : remainingDays === null
                  ? 'Piano permanente'
                  : `${remainingDays} giorni rimasti`}
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-lg text-xs font-extrabold font-mono uppercase tracking-wider border ${
              session.plan === 'owner' || session.plan === 'admin'
                ? 'bg-white text-black border-white'
                : session.plan === 'pro'
                  ? 'bg-[#222222] text-white border-[#404040]'
                  : 'bg-[#141414] text-neutral-300 border-[#2a2a2a]'
            }`}
          >
            {session.plan}
          </span>
        </div>

        <div className="mt-3 rounded-xl bg-[#121212] border border-[#2a2a2a] p-3">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
              ID PC (SHA-256)
            </span>
            <button
              type="button"
              onClick={handleCopyPcId}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white text-black text-[10px] font-bold hover:bg-neutral-200 cursor-pointer"
            >
              {copiedPc ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              {copiedPc ? 'Copiato' : 'Copia'}
            </button>
          </div>
          <p className="font-mono text-[10.5px] text-neutral-300 break-all">{pcId}</p>
        </div>

        <div className="mt-4 space-y-2">
          {session.plan !== 'owner' && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenUpgrade();
              }}
              className="w-full py-2.5 rounded-xl bg-white text-black text-xs font-bold hover:bg-neutral-200 transition-colors cursor-pointer"
            >
              Passa a Pro / Admin
            </button>
          )}

          {session.isGuestFree ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenLogin();
              }}
              className="w-full py-2.5 rounded-xl bg-[#161616] border border-[#2a2a2a] text-white text-xs font-semibold hover:bg-[#262626] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Inserisci License Key
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowPwdForm((v) => !v)}
              className="w-full py-2.5 rounded-xl bg-[#161616] border border-[#2a2a2a] text-white text-xs font-semibold hover:bg-[#262626] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              Cambia password
            </button>
          )}
        </div>

        {showPwdForm && (
          <form onSubmit={handleChangePassword} className="mt-3 space-y-2.5 rounded-xl bg-[#111111] border border-[#2a2a2a] p-3">
            <input
              type="password"
              value={oldPwd}
              onChange={(e) => setOldPwd(e.target.value)}
              placeholder="Password attuale"
              className="w-full rounded-lg bg-black border border-[#2a2a2a] px-3 py-2 text-xs text-white focus:outline-none focus:border-white"
            />
            <input
              type="password"
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
              placeholder="Nuova password (min. 4 caratteri)"
              className="w-full rounded-lg bg-black border border-[#2a2a2a] px-3 py-2 text-xs text-white focus:outline-none focus:border-white"
            />
            <button
              type="submit"
              className="w-full py-2 rounded-lg bg-white text-black text-xs font-bold hover:bg-neutral-200 cursor-pointer"
            >
              Salva nuova password
            </button>
          </form>
        )}

        {feedback && (
          <p className={`mt-3 text-xs font-mono ${feedback.ok ? 'text-emerald-400' : 'text-red-400'}`}>
            {feedback.text}
          </p>
        )}

        <div className="mt-4 pt-4 border-t border-[#222222]">
          <button
            type="button"
            onClick={() => {
              onClose();
              onLogout();
            }}
            className="w-full py-2 rounded-xl bg-[#141414] border border-red-500/35 text-red-400 text-xs font-semibold hover:bg-red-500/10 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Esci
          </button>
        </div>
      </div>
    </div>
  );
}
