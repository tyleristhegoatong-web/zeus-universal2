import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  User,
} from 'lucide-react';
import {
  invokeGetPcId,
  invokeVerifyLicenseLogin,
  isTauriDesktop,
} from '../lib/tauriInvoke';
import type { ActiveLicenseSession, LicensePlan } from '../lib/license';

interface LoginLicenseModalProps {
  isOpen: boolean;
  expiredBanner?: string | null;
  onAuthenticated: (session: ActiveLicenseSession) => void;
  onContinueFree: () => void;
  onOpenUpgrade: () => void;
}

export const LoginLicenseModal: React.FC<LoginLicenseModalProps> = ({
  isOpen,
  expiredBanner,
  onAuthenticated,
  onContinueFree,
  onOpenUpgrade,
}) => {
  const [pcId, setPcId] = useState('Caricamento ID PC...');
  const [copiedPcId, setCopiedPcId] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [licenseKey, setLicenseKey] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    invokeGetPcId().then((id) => {
      if (active) setPcId(id || 'NON_DISPONIBILE');
    });
    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCopyPcId = async () => {
    try {
      await navigator.clipboard.writeText(pcId);
      setCopiedPcId(true);
      window.setTimeout(() => setCopiedPcId(false), 1800);
    } catch {
      setCopiedPcId(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!username.trim() || !password || !licenseKey.trim()) {
      setErrorMsg('Compila Username, Password e Key di licenza.');
      return;
    }

    setLoading(true);
    try {
      if (isTauriDesktop()) {
        const res = await invokeVerifyLicenseLogin(
          username.trim(),
          password,
          licenseKey.trim(),
          remember
        );
        if (!res) {
          setErrorMsg('Risposta non valida dal modulo licenze.');
          return;
        }
        if (!res.valid) {
          setErrorMsg(res.message);
          return;
        }
        onAuthenticated({
          username: res.username,
          plan: res.plan as LicensePlan,
          key: licenseKey.trim(),
          issuedAt: res.issued_at,
          expiresAt: res.expires_at,
          remembered: remember,
          clockTampered: res.clock_tampered,
          expired: res.expired,
          lastSeenUtc: Math.floor(Date.now() / 1000),
          isGuestFree: false,
        });
      } else {
        // Web preview: cannot verify Ed25519 signature against Windows hardware ID
        setErrorMsg(
          'La verifica Ed25519 legata al PC è attiva solo nell\'app desktop Windows. Usa "Continua gratis" per l\'anteprima web.'
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      data-testid="login-license-gate"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black p-4 overflow-y-auto"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#0a0a0a] border border-[#2a2a2a] p-6 sm:p-8 my-auto">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-11 h-11 rounded-full bg-white text-black flex items-center justify-center font-extrabold text-sm tracking-tight mb-3">
            ZV
          </div>
          <p className="text-[10px] font-mono uppercase tracking-[0.22em] text-neutral-400">
            ApexPulse Universal · Accesso
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-white mt-1">
            Zeus v1
          </h1>
          <p className="text-xs text-neutral-400 mt-1">
            Licenza firmata Ed25519 legata al tuo PC Windows 11.
          </p>
        </div>

        {expiredBanner && (
          <div className="mb-4 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
            <span>{expiredBanner}</span>
          </div>
        )}

        {/* PC ID Box */}
        <div className="mb-5 rounded-xl bg-[#121212] border border-[#2a2a2a] p-3">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
              ID PC (SHA-256)
            </span>
            <button
              type="button"
              onClick={handleCopyPcId}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white text-black text-[10px] font-bold hover:bg-neutral-200 transition-colors cursor-pointer"
            >
              {copiedPcId ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              {copiedPcId ? 'Copiato' : 'Copia'}
            </button>
          </div>
          <p
            data-testid="login-pc-id"
            className="font-mono text-[10.5px] text-neutral-200 break-all leading-relaxed select-all"
          >
            {pcId}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-[11px] font-medium text-neutral-300 mb-1">
              Username
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Inserisci username"
                className="w-full rounded-xl bg-[#141414] border border-[#2a2a2a] pl-9 pr-3 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:outline-none focus:border-white transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-neutral-300 mb-1">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Inserisci password"
                className="w-full rounded-xl bg-[#141414] border border-[#2a2a2a] pl-9 pr-10 py-2.5 text-sm text-white placeholder:text-neutral-600 focus:outline-none focus:border-white transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Nascondi password' : 'Mostra password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-white cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-neutral-300 mb-1">
              License Key (APX2...)
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-neutral-500 absolute left-3 top-3" />
              <textarea
                rows={2}
                value={licenseKey}
                onChange={(e) => setLicenseKey(e.target.value)}
                placeholder="Incolla la key firmata Ed25519..."
                className="w-full rounded-xl bg-[#141414] border border-[#2a2a2a] pl-9 pr-3 py-2 text-xs font-mono text-white placeholder:text-neutral-600 focus:outline-none focus:border-white transition-colors resize-none"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-neutral-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="accent-white w-3.5 h-3.5 rounded"
            />
            <span>Ricordami (salvato in Windows Credential Manager)</span>
          </label>

          {errorMsg && (
            <div
              data-testid="login-error-msg"
              className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300 flex items-start gap-2"
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-red-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-white text-black font-bold text-sm hover:bg-neutral-200 transition-colors cursor-pointer disabled:opacity-50"
          >
            {loading ? 'Verifica in corso...' : 'Accedi'}
          </button>
        </form>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            data-testid="continue-free-btn"
            onClick={onContinueFree}
            className="py-2.5 rounded-xl bg-[#161616] border border-[#2a2a2a] text-white text-xs font-semibold hover:bg-[#262626] transition-colors cursor-pointer"
          >
            Continua gratis
          </button>
          <button
            type="button"
            onClick={onOpenUpgrade}
            className="py-2.5 rounded-xl bg-[#161616] border border-[#2a2a2a] text-neutral-300 text-xs font-semibold hover:bg-[#262626] hover:text-white transition-colors cursor-pointer"
          >
            Vedi piani &amp; prezzi
          </button>
        </div>

        <div className="mt-5 pt-4 border-t border-[#1f1f1f] flex items-center justify-center gap-1.5 text-[11px] text-neutral-500">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
          <span>100% EAC Safe · Nessun driver non firmato</span>
        </div>
      </div>
    </div>
  );
};
