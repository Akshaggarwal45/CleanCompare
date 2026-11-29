import { useState } from 'react';
import {
  ClipboardPaste,
  Eye,
  Globe,
  Loader2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { PinnedSource } from '../types.ts';
import { SCENARIO_PRESETS } from '../data/presets.ts';

interface PinSourcesPanelProps {
  sources: PinnedSource[];
  onAddSource: (source: PinnedSource) => void;
  onRemoveSource: (id: string) => void;
  onLoadPreset: (sources: PinnedSource[]) => void;
  onRunCompare: () => void;
  isComparing: boolean;
  compareError: string | null;
}

export function PinSourcesPanel({
  sources,
  onAddSource,
  onRemoveSource,
  onLoadPreset,
  onRunCompare,
  isComparing,
  compareError,
}: PinSourcesPanelProps) {
  const [inputMode, setInputMode] = useState<'url' | 'paste'>('url');
  const [urlInput, setUrlInput] = useState('');
  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteContent, setPasteContent] = useState('');
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [inspectingSource, setInspectingSource] = useState<PinnedSource | null>(null);

  const canAddMore = sources.length < 4;

  async function handleExtractUrl(e: React.FormEvent) {
    e.preventDefault();
    if (!urlInput.trim() || !canAddMore || isExtracting) return;

    setIsExtracting(true);
    setExtractError(null);
    try {
      const response = await fetch('/api/extract-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: urlInput.trim() }),
      });
      const rawText = await response.text();
      if (rawText.trimStart().startsWith('<')) {
        const titleMatch = rawText.match(/<title[^>]*>([^<]+)<\/title>/i);
        const pageTitle = titleMatch ? titleMatch[1].trim() : 'HTML page';
        throw new Error(
          `Extract endpoint returned HTML (${response.status}: ${pageTitle}) instead of JSON. Refresh the page or verify the Express server is running.`
        );
      }
      const data = JSON.parse(rawText);
      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch URL.');
      }
      const source: PinnedSource = {
        id: `url_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        label: data.title || data.domain,
        url: data.url,
        domain: data.domain,
        content: data.content,
        structuredData: data.structuredData,
        tableCount: data.tableCount || 0,
        byteCount: data.byteCount || data.content.length,
        origin: 'url',
        addedAt: new Date().toISOString(),
      };
      onAddSource(source);
      setUrlInput('');
    } catch (err) {
      setExtractError(
        err instanceof Error ? err.message : 'Unable to extract page content.'
      );
    } finally {
      setIsExtracting(false);
    }
  }

  function handleAddPasted(e: React.FormEvent) {
    e.preventDefault();
    if (!pasteContent.trim() || !canAddMore) return;
    const trimmed = pasteContent.trim().slice(0, 14_000);
    const label = pasteTitle.trim() || `Captured Page ${sources.length + 1}`;
    const source: PinnedSource = {
      id: `paste_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label,
      url: '',
      domain: 'pasted-content',
      content: trimmed,
      tableCount: 0,
      byteCount: trimmed.length,
      origin: 'paste',
      addedAt: new Date().toISOString(),
    };
    onAddSource(source);
    setPasteTitle('');
    setPasteContent('');
    setExtractError(null);
  }

  return (
    <section className="rounded-lg border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
        <div>
          <h1 className="font-display text-lg font-semibold text-slate-900">
            Pin 2 to 4 Pages for Clean Comparison
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Strips navigation clutter, aligns units and billing cycles, and backs every cell with a verbatim quote.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500 mr-1">
            Load Scenario:
          </span>
          {SCENARIO_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setExtractError(null);
                onLoadPreset(preset.sources);
              }}
              className="rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              {preset.name}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        {/* Left: Input Form */}
        <div className="lg:col-span-5 p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="inline-flex rounded-md bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setInputMode('url');
                  setExtractError(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  inputMode === 'url'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                Fetch URL
              </button>
              <button
                type="button"
                onClick={() => {
                  setInputMode('paste');
                  setExtractError(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  inputMode === 'paste'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
                Paste Page Text
              </button>
            </div>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {sources.length} / 4 pinned
            </span>
          </div>

          {inputMode === 'url' ? (
            <form onSubmit={handleExtractUrl} className="space-y-3">
              <label
                htmlFor="source-url-input"
                className="block text-xs font-medium text-slate-700"
              >
                Public Pricing, Listing, or Policy URL
              </label>
              <div className="flex gap-2">
                <input
                  id="source-url-input"
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  disabled={!canAddMore || isExtracting}
                  placeholder="https://example.com/pricing"
                  className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none disabled:bg-slate-100"
                />
                <button
                  type="submit"
                  disabled={!canAddMore || isExtracting || !urlInput.trim()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
                >
                  {isExtracting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {isExtracting ? 'Extracting...' : 'Pin URL'}
                </button>
              </div>
              <p className="text-xs text-slate-500">
                For login-gated or bot-protected pages (Airbnb, LinkedIn, dashboards), switch to Paste Page Text or use the Chrome Extension directly on that open tab.
              </p>
            </form>
          ) : (
            <form onSubmit={handleAddPasted} className="space-y-3">
              <div>
                <label
                  htmlFor="paste-title-input"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Source Label
                </label>
                <input
                  id="paste-title-input"
                  type="text"
                  value={pasteTitle}
                  onChange={(e) => setPasteTitle(e.target.value)}
                  disabled={!canAddMore}
                  placeholder="e.g., Plan B Annual Terms"
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none disabled:bg-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor="paste-content-input"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Copied Webpage Specs, Pricing, or Lease Text
                </label>
                <textarea
                  id="paste-content-input"
                  rows={4}
                  value={pasteContent}
                  onChange={(e) => setPasteContent(e.target.value)}
                  disabled={!canAddMore}
                  placeholder="Paste pricing tiers, fee disclosures, cancellation policy, or feature tables..."
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none disabled:bg-slate-100"
                />
              </div>
              <button
                type="submit"
                disabled={!canAddMore || pasteContent.trim().length < 20}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Pin Text Source
              </button>
            </form>
          )}

          {extractError && (
            <div
              role="alert"
              className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
            >
              {extractError}
            </div>
          )}
        </div>

        {/* Right: Pinned Queue & Compare Action */}
        <div className="lg:col-span-7 flex flex-col justify-between p-6">
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Pinned Comparison Queue
              </h2>
              {sources.length > 0 && (
                <button
                  type="button"
                  onClick={() => onLoadPreset([])}
                  className="text-xs font-medium text-slate-500 hover:text-slate-900"
                >
                  Clear All
                </button>
              )}
            </div>

            {sources.length === 0 ? (
              <div className="rounded-md border border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center">
                <p className="text-sm font-medium text-slate-700">
                  No pages pinned yet
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Load one of the scenarios above or pin at least 2 URLs / copied pages to compare differences.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {sources.map((src, index) => (
                  <div
                    key={src.id}
                    className="flex flex-col justify-between rounded-md border border-slate-200 bg-slate-50/70 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs text-slate-500">
                          <span className="font-mono tabular-nums font-medium text-slate-700">
                            0{index + 1}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{src.domain}</span>
                        </div>
                        <h3 className="mt-1 truncate text-sm font-semibold text-slate-900">
                          {src.label}
                        </h3>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setInspectingSource(src)}
                          aria-label={`Inspect extracted text for ${src.label}`}
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveSource(src.id)}
                          aria-label={`Remove ${src.label}`}
                          className="rounded p-1.5 text-slate-500 hover:bg-red-100 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                      <span>{(src.byteCount / 1024).toFixed(1)} KB</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {src.tableCount} {src.tableCount === 1 ? 'table' : 'tables'}
                      </span>
                      {src.structuredData && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>JSON-LD</span>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-4">
            <div className="text-xs text-slate-500">
              {sources.length < 2
                ? 'Pin at least 2 sources to unlock comparison.'
                : `Ready to normalize and diff ${sources.length} sources with verbatim quotes.`}
            </div>

            <button
              type="button"
              disabled={sources.length < 2 || isComparing}
              onClick={onRunCompare}
              className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              {isComparing && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              {isComparing ? 'Analyzing Differences...' : 'Compare Differences'}
            </button>
          </div>

          {compareError && (
            <div
              role="alert"
              className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800"
            >
              {compareError}
            </div>
          )}
        </div>
      </div>

      {/* Extracted Payload Inspector Modal */}
      {inspectingSource && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Extracted text from ${inspectingSource.label}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-lg border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-semibold text-slate-900">
                  {inspectingSource.label}
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  {inspectingSource.domain} · {(inspectingSource.byteCount / 1024).toFixed(1)} KB semantic payload
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectingSource(null)}
                aria-label="Close inspector"
                className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="overflow-y-auto p-5">
              <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-700">
                {inspectingSource.content}
              </pre>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
