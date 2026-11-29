import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, MinusCircle, Pin } from 'lucide-react';
import type { ComparisonResult, PinnedSource } from '../types.ts';

interface SidePanelSimulatorProps {
  sources: PinnedSource[];
  result: ComparisonResult | null;
  onRunCompare: () => void;
  isComparing: boolean;
}

export function SidePanelSimulator({
  sources,
  result,
  onRunCompare,
  isComparing,
}: SidePanelSimulatorProps) {
  const [activeTabId, setActiveTabId] = useState<string>(sources[0]?.id || '');
  const [highlightedQuote, setHighlightedQuote] = useState<string>('');
  const [differencesOnly, setDifferencesOnly] = useState(true);
  const highlightRef = useRef<HTMLElement | null>(null);

  const effectiveTab = useMemo(() => {
    return sources.find((s) => s.id === activeTabId) || sources[0] || null;
  }, [sources, activeTabId]);

  const rowsToShow = useMemo(() => {
    if (!result) return [];
    return result.rows.filter((r) => (differencesOnly ? r.hasDifference : true));
  }, [result, differencesOnly]);

  function handleLocateQuote(sourceId: string, quote: string) {
    setActiveTabId(sourceId);
    setHighlightedQuote(quote);
    setTimeout(() => {
      highlightRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  }

  function renderHighlightedContent(content: string, quote: string) {
    const cleanQuote = quote.trim();
    if (!cleanQuote || cleanQuote.length < 8) {
      return <span>{content}</span>;
    }

    const snippet = cleanQuote.slice(0, 48);
    const idx = content.toLowerCase().indexOf(snippet.toLowerCase());
    if (idx === -1) {
      return <span>{content}</span>;
    }

    const matchEnd = Math.min(content.length, idx + cleanQuote.length);
    const before = content.slice(0, idx);
    const matched = content.slice(idx, matchEnd);
    const after = content.slice(matchEnd);

    return (
      <>
        <span>{before}</span>
        <mark
          ref={highlightRef}
          className="rounded bg-blue-100 px-1 py-0.5 text-slate-950 ring-2 ring-blue-600"
        >
          {matched}
        </mark>
        <span>{after}</span>
      </>
    );
  }

  return (
    <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
      <div className="border-b border-slate-200 px-6 py-4">
        <h2 className="font-display text-lg font-semibold text-slate-900">
          Live Chrome Side Panel Simulator
        </h2>
        <p className="mt-0.5 text-sm text-slate-500">
          Preview how the 400px extension Side Panel interacts with your open browser tabs. Click any cell in the right panel to jump directly to its source line on the left.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[600px] divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        {/* Simulated Browser Window (Left 7 cols) */}
        <div className="lg:col-span-7 flex flex-col bg-slate-100">
          {/* Fake Chrome Tab Strip */}
          <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 bg-slate-200/80 px-3 pt-2">
            {sources.length === 0 ? (
              <div className="rounded-t-md bg-white px-4 py-2 text-xs text-slate-500">
                New Tab
              </div>
            ) : (
              sources.map((src) => {
                const isSelected = effectiveTab?.id === src.id;
                return (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => {
                      setActiveTabId(src.id);
                      setHighlightedQuote('');
                    }}
                    className={`max-w-[200px] truncate rounded-t-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:bg-slate-100/70'
                    }`}
                  >
                    {src.label}
                  </button>
                );
              })
            )}
          </div>

          {/* Address Bar */}
          <div className="border-b border-slate-200 bg-white px-4 py-2">
            <div className="rounded-md bg-slate-100 px-3 py-1.5 font-mono text-xs text-slate-600 truncate">
              {effectiveTab?.url || 'about:blank'}
            </div>
          </div>

          {/* Simulated Webpage Content */}
          <div className="flex-1 overflow-y-auto bg-white p-6 max-h-[520px]">
            {effectiveTab ? (
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  {effectiveTab.label}
                </h3>
                <div className="mt-1 text-xs text-slate-500 font-mono">
                  {effectiveTab.domain} · Extracted semantic view
                </div>
                <div className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                  {renderHighlightedContent(effectiveTab.content, highlightedQuote)}
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-500">
                Pin sources in the Workspace tab to preview them inside the browser simulator.
              </p>
            )}
          </div>
        </div>

        {/* Simulated 400px Chrome Side Panel (Right 5 cols) */}
        <div className="lg:col-span-5 flex flex-col bg-slate-50">
          <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
            <span className="font-display text-sm font-bold text-slate-900">
              CleanCompare Side Panel
            </span>
            <span className="font-mono text-xs text-slate-500">
              {sources.length}/4 tabs pinned
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-4 max-h-[560px] space-y-4">
            {!result ? (
              <div className="rounded-md border border-slate-200 bg-white p-5 text-center">
                <Pin className="mx-auto h-5 w-5 text-slate-400" aria-hidden="true" />
                <p className="mt-2 text-xs font-medium text-slate-700">
                  {sources.length >= 2
                    ? 'Ready to compare pinned tabs'
                    : 'Pin at least 2 sources in Workspace first'}
                </p>
                {sources.length >= 2 && (
                  <button
                    type="button"
                    disabled={isComparing}
                    onClick={onRunCompare}
                    className="mt-3 w-full rounded-md bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                  >
                    {isComparing ? 'Analyzing...' : 'Compare Differences'}
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between rounded-md border border-slate-200 bg-white px-3 py-2">
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={differencesOnly}
                      onChange={(e) => setDifferencesOnly(e.target.checked)}
                      className="rounded border-slate-300 text-blue-700"
                    />
                    Differences only
                  </label>
                  <span className="font-mono text-[11px] text-slate-500">
                    Click cell to highlight
                  </span>
                </div>

                <div className="space-y-2.5">
                  {rowsToShow.map((row) => (
                    <div
                      key={row.id}
                      className="rounded-md border border-slate-200 bg-white p-3"
                    >
                      <div className="text-xs font-semibold text-slate-900">
                        {row.attribute}
                      </div>
                      <div className="mt-2 space-y-1.5">
                        {result.sources.map((src) => {
                          const cell = row.cells.find(
                            (c) => c.sourceId === src.id
                          );
                          if (!cell) return null;
                          return (
                            <button
                              key={src.id}
                              type="button"
                              onClick={() =>
                                handleLocateQuote(src.id, cell.sourceQuote)
                              }
                              className="flex w-full items-start justify-between gap-2 rounded border border-slate-100 bg-slate-50 px-2.5 py-1.5 text-left transition-colors hover:border-blue-300 hover:bg-blue-50/40"
                            >
                              <div className="min-w-0">
                                <div className="text-[11px] font-medium text-slate-500 truncate">
                                  {src.label}
                                </div>
                                <div className="font-mono text-xs font-medium text-slate-900">
                                  {cell.normalizedValue}
                                </div>
                              </div>
                              <div className="shrink-0 pt-0.5">
                                {cell.status === 'caveat' && (
                                  <AlertTriangle
                                    className="h-3.5 w-3.5 text-amber-600"
                                    aria-label="Caveat"
                                  />
                                )}
                                {cell.status === 'favorable' && (
                                  <CheckCircle2
                                    className="h-3.5 w-3.5 text-emerald-600"
                                    aria-label="Favorable"
                                  />
                                )}
                                {cell.status === 'missing' && (
                                  <MinusCircle
                                    className="h-3.5 w-3.5 text-red-600"
                                    aria-label="Missing"
                                  />
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
