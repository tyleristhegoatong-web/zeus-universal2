import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, Loader2, Plus, RotateCcw, Shield, Trash2 } from 'lucide-react';
import { BUILTIN_PROFILES, type ProfileDef, TWEAK_CATALOG } from '../../data/suiteData';
import { computeSnapshotDiff, type SnapshotRecord } from '../../lib/backup';

interface ProfilesRestoreViewProps {
  activeProfileId: string;
  appliedTweakIds: string[];
  snapshots: SnapshotRecord[];
  customProfiles: ProfileDef[];
  applyingProfileId?: string | null;
  profileFeedback?: { type: 'ok' | 'error' | 'info'; message: string } | null;
  onApplyProfile: (profile: ProfileDef) => Promise<void>;
  onRestoreSnapshot: (snapshot: SnapshotRecord) => void;
  onRestoreEverything: () => void;
  onAddCustomProfile: (name: string, subtitle: string) => void;
  onDeleteCustomProfile: (id: string) => void;
}

export const ProfilesRestoreView: React.FC<ProfilesRestoreViewProps> = ({
  activeProfileId,
  appliedTweakIds,
  snapshots,
  customProfiles,
  applyingProfileId = null,
  profileFeedback = null,
  onApplyProfile,
  onRestoreSnapshot,
  onRestoreEverything,
  onAddCustomProfile,
  onDeleteCustomProfile,
}) => {
  const [newName, setNewName] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [showCreate, setShowCreate] = useState(false);

  const allProfiles = useMemo(
    () => [...BUILTIN_PROFILES, ...customProfiles],
    [customProfiles]
  );

  const latestDiff = useMemo(() => {
    const baselineIds: string[] = [];
    return computeSnapshotDiff(baselineIds, appliedTweakIds);
  }, [appliedTweakIds]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onAddCustomProfile(trimmed, newSubtitle.trim() || 'Profilo personalizzato');
    setNewName('');
    setNewSubtitle('');
    setShowCreate(false);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header matching IMG_4420 */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#e5e5e5] mb-1">
            Profili &amp; Backup JSON SHA-256
          </p>
          <h1 className="text-2xl md:text-[30px] font-bold tracking-tight text-[#ffffff]">
            Profili Competitivi &amp; Ripristino Sistema
          </h1>
          <p className="text-sm text-[#a3a3a3] mt-1 max-w-2xl">
            Profili calibrati su CPU + GPU ({TWEAK_CATALOG.length} tweak Anti-Cheat Safe) con snapshot JSON verificati SHA-256 e ripristino istantaneo.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={applyingProfileId !== null}
            onClick={onRestoreEverything}
            className="btn-ghost px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#e5e5e5]" />
            1-Click Restore Everything
          </button>
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="btn-violet px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Nuovo profilo
          </button>
        </div>
      </div>

      {profileFeedback && (
        <div
          data-testid="profile-feedback-banner"
          className={`rounded-xl border px-4 py-3 text-xs flex items-start gap-2.5 ${
            profileFeedback.type === 'error'
              ? 'border-red-500/45 bg-red-500/15 text-red-200'
              : profileFeedback.type === 'ok'
                ? 'border-emerald-500/45 bg-emerald-950/35 text-emerald-200'
                : 'border-[#3a3a3a] bg-[#141414] text-neutral-200'
          }`}
        >
          {profileFeedback.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          )}
          <span>{profileFeedback.message}</span>
        </div>
      )}

      {showCreate && (
        <form onSubmit={handleCreate} className="cockpit-card-violet rounded-xl p-4 flex flex-col sm:flex-row items-end gap-3">
          <div className="w-full sm:flex-1">
            <label htmlFor="profile-name" className="block text-[11px] text-[#d4d4d4] mb-1">
              Nome profilo (salva i {appliedTweakIds.length} tweak attualmente attivi)
            </label>
            <input
              id="profile-name"
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Es. FNCS Finals 1680x1080"
              className="w-full rounded-lg bg-[#0a0a0a] border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-[#ffffff]"
            />
          </div>
          <div className="w-full sm:w-64">
            <label htmlFor="profile-subtitle" className="block text-[11px] text-[#d4d4d4] mb-1">
              Note brevi
            </label>
            <input
              id="profile-subtitle"
              type="text"
              value={newSubtitle}
              onChange={(e) => setNewSubtitle(e.target.value)}
              placeholder="Es. Low Meshes · 240 FPS"
              className="w-full rounded-lg bg-[#0a0a0a] border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-[#ffffff]"
            />
          </div>
          <button
            type="submit"
            className="btn-violet px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            Salva profilo
          </button>
        </form>
      )}

      {/* 4-Column Profile Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {allProfiles.map((profile) => {
          const isActive = profile.id === activeProfileId;
          return (
            <div
              key={profile.id}
              className={`rounded-xl p-5 flex flex-col justify-between gap-4 transition-all ${
                isActive ? 'cockpit-card-violet' : 'cockpit-card hover:border-white/20'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[11px] font-medium text-[#e5e5e5]">
                    {profile.subtitle}
                  </span>
                  {!profile.builtin && (
                    <button
                      type="button"
                      onClick={() => onDeleteCustomProfile(profile.id)}
                      aria-label={`Elimina profilo ${profile.name}`}
                      className="text-[#737373] hover:text-[#e5e5e5] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <h2 className="text-base font-bold text-[#ffffff]">{profile.name}</h2>
                <p className="text-xs text-[#a3a3a3] mt-2 leading-relaxed">{profile.description}</p>

                <dl className="mt-4 pt-3 border-t border-white/[0.06] flex flex-col gap-1.5 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-[#737373]">Timer Resolution</dt>
                    <dd className="font-mono text-[#ffffff]">{profile.recommendedTimerMs} ms</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#737373]">Fortnite Cap</dt>
                    <dd className="font-mono text-[#ffffff]">{profile.fortniteFpsCap} FPS</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#737373]">NVIDIA Reflex</dt>
                    <dd className="font-mono text-[#ffffff]">{profile.nvidiaReflexMode}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#737373]">Tweaks inclusi</dt>
                    <dd className="font-mono text-[#ffffff]">{profile.tweakIds.length}</dd>
                  </div>
                </dl>
              </div>

              <button
                type="button"
                disabled={applyingProfileId !== null}
                data-testid={`apply-profile-${profile.id}`}
                onClick={() => void onApplyProfile(profile)}
                className={`w-full py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                  isActive ? 'btn-violet' : 'btn-ghost'
                }`}
              >
                {applyingProfileId === profile.id ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Applicazione in corso...
                  </>
                ) : (
                  <>
                    {isActive && <Check className="w-3.5 h-3.5" />}
                    {isActive ? 'Attivo · Riapplica' : 'Applica & salva'}
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>

      {/* Saved Snapshots + Diff Log */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8 cockpit-card rounded-xl p-5">
          <h2 className="text-sm font-semibold text-[#ffffff] flex items-center gap-2 mb-3">
            <Shield className="w-4 h-4 text-[#e5e5e5]" />
            Snapshot JSON Salvati ({snapshots.length})
          </h2>

          {snapshots.length === 0 ? (
            <div className="rounded-lg border border-dashed border-white/[0.1] py-10 text-center">
              <p className="text-sm text-[#d4d4d4]">Nessuno snapshot salvato finora</p>
              <p className="text-xs text-[#737373] mt-1">
                Applica un profilo o un tweak: verrà creato automaticamente uno snapshot JSON con hash SHA-256.
              </p>
            </div>
          ) : (
            <div className="flex flex-col divide-y divide-white/[0.06]">
              {snapshots.map((snap) => (
                <div key={snap.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#ffffff]">{snap.label}</p>
                    <p className="font-mono text-[11px] text-[#737373] truncate">
                      SHA-256: {snap.sha256Hash}
                    </p>
                    <p className="text-[11px] text-[#737373] mt-0.5">
                      {new Date(snap.createdAt).toLocaleString('it-IT')} · {snap.appliedTweakIds.length} tweaks
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={applyingProfileId !== null}
                    onClick={() => onRestoreSnapshot(snap)}
                    className="btn-ghost px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    Ripristina
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="xl:col-span-4 cockpit-card rounded-xl p-5" data-testid="profiles-diff-panel">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="text-sm font-semibold text-[#ffffff]">
              Diff vs Default Windows 11
            </h2>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#ffffff]/15 text-[#e5e5e5] border border-[#ffffff]/30">
              {latestDiff.length}
            </span>
          </div>
          {latestDiff.length === 0 ? (
            <p className="text-xs text-[#737373]">
              Stato identico a Safe Default (0 modifiche attive).
            </p>
          ) : (
            <ul className="space-y-1.5 max-h-60 overflow-y-auto pr-1 text-xs font-mono" data-testid="profiles-diff-list">
              {latestDiff.map((item) => {
                const title = TWEAK_CATALOG.find((t) => t.id === item.tweakId)?.title ?? item.tweakId;
                return (
                  <li key={item.tweakId} className="block text-emerald-400 truncate leading-5" title={title}>
                    + {item.tweakId}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
