import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, ExternalLink, Search, Terminal, Youtube } from 'lucide-react';
import { FREE_DOWNLOAD_TOOLS, type DownloadTool } from '../../data/suiteData';
import { generateWingetInstallScript } from '../../lib/scriptExport';

const CATEGORIES: Array<'all' | DownloadTool['category']> = [
  'all',
  'GPU & Frame Pacing',
  'CPU & Latenza',
  'Sistema & Pulizia',
  'Rete & DNS',
  'Utility & Input',
];

function downloadScriptFile(filename: string, content: string) {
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

export const DownloadsView: React.FC = () => {
  const [category, setCategory] = useState<'all' | DownloadTool['category']>('all');
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  const visibleTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FREE_DOWNLOAD_TOOLS.filter((tool) => {
      if (category !== 'all' && tool.category !== category) return false;
      if (!q) return true;
      return (
        tool.name.toLowerCase().includes(q) ||
        tool.summary.toLowerCase().includes(q) ||
        tool.vendor.toLowerCase().includes(q) ||
        tool.useCase13400f.toLowerCase().includes(q)
      );
    });
  }, [category, query]);

  const wingetCount = useMemo(
    () => FREE_DOWNLOAD_TOOLS.filter((t) => Boolean(t.wingetId)).length,
    []
  );

  const handleCopyWinget = async (tool: DownloadTool) => {
    if (!tool.wingetId) return;
    const cmd = `winget install --id "${tool.wingetId}" --exact --accept-source-agreements --accept-package-agreements`;
    try {
      await navigator.clipboard.writeText(cmd);
    } catch {
      // Fallback ignored in restricted clipboard contexts
    }
    setCopiedId(tool.id);
    setBannerMsg(`Comando winget copiato per ${tool.name}.`);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === tool.id ? null : prev));
    }, 1800);
  };

  const handleDownloadWingetScript = () => {
    const script = generateWingetInstallScript(FREE_DOWNLOAD_TOOLS);
    downloadScriptFile('install-18-apps.ps1', script);
    setBannerMsg(
      `Script install-18-apps.ps1 scaricato (${wingetCount} app via winget + ${FREE_DOWNLOAD_TOOLS.length - wingetCount} link ufficiali portatili).`
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FF2A4A] mb-1">
            18 Free Apps &amp; Guides
          </p>
          <h1 className="text-2xl md:text-[30px] font-bold tracking-tight text-[#F6F1F2]">
            {FREE_DOWNLOAD_TOOLS.length} utility ufficiali gratuite
          </h1>
          <p className="text-sm text-[#9e8f93] mt-1 max-w-2xl">
            Setup guidato per CPU + GPU + 16 GB DDR4 con comandi <code className="text-[#f0c7d0] px-1">winget</code>, link ufficiali e tutorial YouTube.
            Zero SteelSeries GG e zero Logitech G HUB inclusi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadWingetScript}
            className="btn-crimson px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Scarica Script winget (.ps1)
          </button>

          <div className="relative w-full sm:w-60">
            <Search className="w-3.5 h-3.5 text-[#7c6d71] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              aria-label="Cerca tool gratuito"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cerca tool o autore…"
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#140d0f] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF2A4A]"
            />
          </div>
        </div>
      </div>

      {bannerMsg && (
        <div className="rounded-lg bg-[#2a1016]/85 border border-[#E11D48]/35 px-3.5 py-2 text-xs text-[#f3d6dc] flex items-center gap-2">
          <Terminal className="w-3.5 h-3.5 text-[#FF2A4A] shrink-0" />
          <span>{bannerMsg}</span>
        </div>
      )}

      {/* Category Filter */}
      <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-[#140d0f] border border-white/[0.07] w-fit">
        {CATEGORIES.map((cat) => {
          const count =
            cat === 'all'
              ? FREE_DOWNLOAD_TOOLS.length
              : FREE_DOWNLOAD_TOOLS.filter((t) => t.category === cat).length;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                category === cat ? 'bg-[#E11D48] text-white' : 'text-[#a39397] hover:text-white'
              }`}
            >
              {cat === 'all' ? `Tutti (${count})` : `${cat} (${count})`}
            </button>
          );
        })}
      </div>

      {/* 18 Download Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {visibleTools.map((tool) => (
          <article key={tool.id} className="cockpit-card rounded-xl p-5 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-[#8d7d81] mb-1">
                <span className="font-mono text-[#FF2A4A]">#{String(tool.id).padStart(2, '0')}</span>
                <span className="truncate">{tool.vendor} · {tool.license}</span>
              </div>
              <h2 className="text-base font-bold text-[#F6F1F2]">{tool.name}</h2>
              <p className="text-xs text-[#b7a9ad] mt-1.5 leading-relaxed">{tool.summary}</p>
              <p className="text-[11px] text-[#9a8a8e] mt-2 pt-2 border-t border-white/[0.06]">
                {tool.useCase13400f}
              </p>

              {/* Inline Quick Setup Steps */}
              <div className="mt-2.5 rounded-lg bg-black/45 border border-white/[0.05] px-3 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#FF2A4A] mb-1">
                  Quick Setup (CPU / GPU)
                </p>
                <ol className="flex flex-col gap-1 list-decimal list-inside text-[11px] text-[#c7b9bd] leading-snug">
                  {tool.setupSteps.map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ol>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              {tool.wingetId ? (
                <button
                  type="button"
                  onClick={() => handleCopyWinget(tool)}
                  className="btn-ghost w-full py-1.5 px-2.5 rounded-lg text-[11px] font-mono flex items-center justify-between gap-2 cursor-pointer"
                  aria-label={`Copia comando winget per ${tool.name}`}
                >
                  <span className="truncate text-[#d9cbd0]">
                    {copiedId === tool.id ? 'Copiato negli appunti!' : `winget: ${tool.wingetId}`}
                  </span>
                  {copiedId === tool.id ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-[#9e8f93] shrink-0" />
                  )}
                </button>
              ) : (
                <p className="text-[11px] text-[#7c6d71] font-mono text-center py-1">
                  Download diretto ufficiale (portable / zip)
                </p>
              )}

              <a
                href={tool.officialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-crimson w-full py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Download Ufficiale
              </a>
              <a
                href={tool.youtubeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-ghost w-full py-1.5 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1.5"
              >
                <Youtube className="w-3.5 h-3.5 text-[#FF2A4A] shrink-0" />
                <span className="truncate">{tool.youtubeTitle}</span>
              </a>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};
