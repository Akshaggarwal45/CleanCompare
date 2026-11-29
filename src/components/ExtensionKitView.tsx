import { useEffect, useState } from 'react';
import { Check, Copy, Download, Loader2 } from 'lucide-react';
import type { ExtensionFilePreview } from '../types.ts';

interface ExtensionKitViewProps {
  onDownloadExtension: () => void;
}

export function ExtensionKitView({ onDownloadExtension }: ExtensionKitViewProps) {
  const [files, setFiles] = useState<ExtensionFilePreview[]>([]);
  const [apiOrigin, setApiOrigin] = useState<string>('');
  const [activePath, setActivePath] = useState<string>('manifest.json');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/extension-files');
        if (!res.ok) throw new Error('Failed to load Chrome extension package preview.');
        const data = await res.json();
        if (!cancelled) {
          setFiles(data.files || []);
          setApiOrigin(data.apiOrigin || '');
          if (data.files?.[0]?.path) {
            setActivePath(data.files[0].path);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load extension files.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const activeFile = files.find((f) => f.path === activePath) || files[0] || null;

  async function handleCopy(content: string, path: string) {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedPath(path);
      setTimeout(() => setCopiedPath(null), 1800);
    } catch {
      // Clipboard fallback ignored if blocked
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Chrome Manifest V3 Extension Bundle
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Ready-to-load unpacked extension using Chrome Side Panel, activeTab DOM stripping, and server-side Gemini comparison.
            </p>
          </div>
          <button
            type="button"
            onClick={onDownloadExtension}
            className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download cleancompare-extension.zip
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-4 gap-4">
          {[
            {
              step: '01. Download & Unzip',
              text: 'Download the ZIP archive above and extract the cleancompare-extension folder.',
            },
            {
              step: '02. Open Extensions',
              text: 'Navigate to chrome://extensions in Chrome and toggle Developer mode ON.',
            },
            {
              step: '03. Load Unpacked',
              text: 'Click "Load unpacked" and pick the extracted folder containing manifest.json.',
            },
            {
              step: '04. Pin & Compare',
              text: 'Open 2–4 pricing, listing, or terms tabs, click "+ Pin Current Tab", and compare differences.',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="rounded-md border border-slate-200 bg-slate-50 p-4"
            >
              <div className="text-xs font-semibold text-slate-900">
                {item.step}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                {item.text}
              </p>
            </div>
          ))}
        </div>

        {apiOrigin && (
          <p className="mt-4 font-mono text-xs text-slate-500">
            Configured API backend origin: {apiOrigin}
          </p>
        )}
      </section>

      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <div className="flex items-center gap-2 p-6 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Loading extension source files...
          </div>
        ) : error ? (
          <div className="p-6 text-sm text-red-700">{error}</div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
            <div className="lg:col-span-3 bg-slate-50 p-3 space-y-1">
              {files.map((file) => {
                const isSelected = activeFile?.path === file.path;
                return (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => setActivePath(file.path)}
                    className={`w-full rounded-md px-3 py-2 text-left text-xs font-mono transition-colors ${
                      isSelected
                        ? 'bg-slate-900 font-semibold text-white'
                        : 'text-slate-700 hover:bg-slate-200/70'
                    }`}
                  >
                    {file.path}
                  </button>
                );
              })}
            </div>

            {activeFile && (
              <div className="lg:col-span-9 flex flex-col">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
                  <div>
                    <div className="font-mono text-xs font-semibold text-slate-900">
                      {activeFile.path}
                    </div>
                    <div className="text-xs text-slate-500">
                      {activeFile.description}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(activeFile.content, activeFile.path)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {copiedPath === activeFile.path ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        Copy file
                      </>
                    )}
                  </button>
                </div>
                <div className="max-h-[480px] overflow-auto bg-slate-950 p-5">
                  <pre className="font-mono text-xs leading-relaxed text-slate-100">
                    {activeFile.content}
                  </pre>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
