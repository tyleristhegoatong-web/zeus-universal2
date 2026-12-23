import React, { useEffect, useState } from 'react';
import { Copy, Check, Download, FileCode, FolderTree } from 'lucide-react';

interface RustSourceFile {
  path: string;
  sizeBytes: number;
  lines: number;
  content: string;
}

export const RustBackendView: React.FC = () => {
  const [files, setFiles] = useState<RustSourceFile[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>('src-tauri/src/lib.rs');
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/rust-sources')
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data) => {
        if (!active) return;
        const list = (data.files ?? []) as RustSourceFile[];
        setFiles(list);
        if (list.length > 0) {
          setSelectedPath(list[0].path);
        }
      })
      .catch(() => {
        if (!active) return;
        setFetchError('Impossibile leggere i sorgenti Rust dal server locale.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const currentFile = files.find((f) => f.path === selectedPath) ?? files[0];

  const handleCopy = async () => {
    if (!currentFile) return;
    await navigator.clipboard.writeText(currentFile.content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const handleDownload = () => {
    if (!currentFile) return;
    const blob = new Blob([currentFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = currentFile.path.split('/').pop() ?? 'source.rs';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const totalLines = files.reduce((acc, f) => acc + f.lines, 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FF2A4A] mb-1">
            Architecture &amp; Rust Backend
          </p>
          <h1 className="text-2xl md:text-[30px] font-bold tracking-tight text-[#F6F1F2]">
            Tauri v2 + windows-rs ({files.length} file · {totalLines} righe)
          </h1>
          <p className="text-sm text-[#9e8f93] mt-1 max-w-2xl">
            Tutti i sorgenti reali salvati nel repository in <span className="font-mono text-[#F6F1F2]">src-tauri/</span>: zero placeholder, zero TODO, pronti per compilazione Windows 11 con <span className="font-mono text-[#F6F1F2]">cargo test</span> e <span className="font-mono text-[#F6F1F2]">npx tauri build</span>.
          </p>
        </div>
      </div>

      {/* File Explorer + Code Viewer */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-4 cockpit-card rounded-xl p-4 flex flex-col gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#9e8f93] flex items-center gap-2 mb-1">
            <FolderTree className="w-3.5 h-3.5 text-[#FF2A4A]" />
            Albero File src-tauri/
          </h2>
          {loading ? (
            <p className="text-xs text-[#8d7d81] py-4">Caricamento sorgenti dal server…</p>
          ) : fetchError ? (
            <p className="text-xs text-rose-300 py-4">{fetchError}</p>
          ) : (
            <div className="flex flex-col gap-1 max-h-[560px] overflow-y-auto pr-1">
              {files.map((f) => {
                const active = f.path === selectedPath;
                return (
                  <button
                    key={f.path}
                    type="button"
                    onClick={() => setSelectedPath(f.path)}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                      active
                        ? 'bg-[#2a1016] border border-[#FF2A4A]/50 text-white'
                        : 'border border-transparent text-[#a8999d] hover:bg-white/[0.04] hover:text-white'
                    }`}
                  >
                    <span className="font-mono truncate">{f.path.replace('src-tauri/', '')}</span>
                    <span className="font-mono text-[10px] text-[#756569] shrink-0">{f.lines}L</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="xl:col-span-8 cockpit-card rounded-xl p-4 flex flex-col gap-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.06]">
            <div className="flex items-center gap-2 text-xs font-mono text-[#F6F1F2] truncate">
              <FileCode className="w-4 h-4 text-[#FF2A4A] shrink-0" />
              <span className="truncate">{currentFile?.path ?? '—'}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                disabled={!currentFile}
                className="btn-ghost px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copiato' : 'Copia'}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                disabled={!currentFile}
                className="btn-crimson px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Scarica
              </button>
            </div>
          </div>

          <pre className="w-full max-h-[540px] overflow-auto rounded-lg bg-black/75 border border-white/[0.06] p-4 font-mono text-[11px] leading-relaxed text-[#e8dde0]">
            <code>{currentFile?.content || 'Nessun file selezionato.'}</code>
          </pre>
        </div>
      </div>
    </div>
  );
};
