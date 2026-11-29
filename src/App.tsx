import { useEffect, useState } from 'react';
import { History, Trash2 } from 'lucide-react';
import { ComparisonMatrix } from './components/ComparisonMatrix.tsx';
import { ExtensionKitView } from './components/ExtensionKitView.tsx';
import { PinSourcesPanel } from './components/PinSourcesPanel.tsx';
import { SidePanelSimulator } from './components/SidePanelSimulator.tsx';
import { type AppView, TopBar } from './components/TopBar.tsx';
import { SCENARIO_PRESETS } from './data/presets.ts';
import type { ComparisonResult, PinnedSource } from './types.ts';

const HISTORY_STORAGE_KEY = 'cleancompare_history_v1';
const PENDING_IMPORT_STORAGE_KEY = 'cleancompare_pending_import';

function sanitizeImportedItems(rawList: unknown): PinnedSource[] {
  if (!Array.isArray(rawList)) return [];
  const rawItems = rawList
    .slice(0, 4)
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'));

  return rawItems
    .map((item: Record<string, unknown>, idx: number): PinnedSource => {
      const rawUrl = typeof item.url === 'string' ? item.url : '';
      const safeUrl =
        rawUrl.startsWith('http://') || rawUrl.startsWith('https://') ? rawUrl : '';
      const content = typeof item.content === 'string' ? item.content.slice(0, 14_000) : '';
      return {
        id: typeof item.id === 'string' ? item.id.slice(0, 64) : `ext_${idx + 1}`,
        label: typeof item.label === 'string' ? item.label.slice(0, 120) : `Tab ${idx + 1}`,
        url: safeUrl,
        domain: typeof item.domain === 'string' ? item.domain.slice(0, 120) : 'browser-tab',
        content,
        structuredData:
          typeof item.structuredData === 'string' ? item.structuredData.slice(0, 3_000) : '',
        tableCount: typeof item.tableCount === 'number' ? item.tableCount : 0,
        byteCount: typeof item.byteCount === 'number' ? item.byteCount : content.length,
        origin: 'url',
        addedAt: new Date().toISOString(),
      };
    })
    .filter((s: PinnedSource) => s.content.trim().length >= 20);
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('workspace');
  const [sources, setSources] = useState<PinnedSource[]>([]);
  const [activeResult, setActiveResult] = useState<ComparisonResult | null>(null);
  const [history, setHistory] = useState<ComparisonResult[]>([]);
  const [isComparing, setIsComparing] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setHistory(parsed.slice(0, 8));
        }
      }
    } catch {
      // Ignore malformed local history
    }
  }, []);

  function persistHistory(next: ComparisonResult[]) {
    setHistory(next);
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage full or disabled
    }
  }

  function handleAddSource(source: PinnedSource) {
    setSources((prev) => {
      if (prev.length >= 4) return prev;
      return [...prev, source];
    });
    setCompareError(null);
  }

  function handleRemoveSource(id: string) {
    setSources((prev) => prev.filter((s) => s.id !== id));
    setCompareError(null);
  }

  function handleLoadPreset(presetSources: PinnedSource[]) {
    setSources(presetSources);
    setCompareError(null);
  }

  async function runCompareForSources(targetSources: PinnedSource[]) {
    if (targetSources.length < 2) return;
    setIsComparing(true);
    setCompareError(null);

    try {
      const response = await fetch('/api/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: targetSources }),
      });
      const rawText = await response.text();
      if (rawText.trimStart().startsWith('<')) {
        const titleMatch = rawText.match(/<title[^>]*>([^<]+)<\/title>/i);
        const pageTitle = titleMatch ? titleMatch[1].trim() : 'HTML page';
        throw new Error(
          `Comparison endpoint returned HTML (${response.status}: ${pageTitle}) instead of JSON. Refresh the page if your preview session expired, or verify the Express server is running.`
        );
      }
      const data = JSON.parse(rawText);
      if (!response.ok) {
        throw new Error(data.error || 'Comparison failed.');
      }
      const result = data as ComparisonResult;
      setActiveResult(result);
      setHistory((prev) => {
        const next = [result, ...prev.filter((h) => h.id !== result.id)].slice(0, 8);
        try {
          localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Storage full or disabled
        }
        return next;
      });
    } catch (err) {
      setCompareError(
        err instanceof Error ? err.message : 'Unable to complete comparison.'
      );
    } finally {
      setIsComparing(false);
    }
  }

  async function handleRunCompare() {
    if (isComparing) return;
    await runCompareForSources(sources);
  }

  useEffect(() => {
    function applyImportedTabs(rawItems: unknown) {
      const sanitized = sanitizeImportedItems(rawItems);
      if (sanitized.length >= 2) {
        try {
          localStorage.removeItem(PENDING_IMPORT_STORAGE_KEY);
        } catch {
          // Ignore storage error
        }
        setSources(sanitized);
        setActiveResult(null);
        setActiveView('workspace');
        void runCompareForSources(sanitized);
      }
    }

    try {
      const pendingRaw = localStorage.getItem(PENDING_IMPORT_STORAGE_KEY);
      if (pendingRaw) {
        localStorage.removeItem(PENDING_IMPORT_STORAGE_KEY);
        const parsed = JSON.parse(pendingRaw);
        applyImportedTabs(parsed);
      }
    } catch {
      // Ignore malformed pending import
    }

    function onMessage(event: MessageEvent) {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const payload = event.data;
      if (!payload || payload.type !== 'CLEANCOMPARE_IMPORT_TABS' || !Array.isArray(payload.items)) {
        return;
      }
      applyImportedTabs(payload.items);
    }

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  function handleDownloadExtension() {
    const link = document.createElement('a');
    link.href = '/api/extension.zip';
    link.download = 'cleancompare-extension.zip';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopBar
        activeView={activeView}
        onNavigate={setActiveView}
        onDownloadExtension={handleDownloadExtension}
        hasMatrix={Boolean(activeResult)}
      />

      {/* Mobile Navigation Bar */}
      <nav
        aria-label="Mobile view switcher"
        className="flex md:hidden items-center gap-2 overflow-x-auto border-b border-slate-200 bg-white px-4 py-2"
      >
        {(
          [
            { id: 'workspace', label: 'Workspace' },
            { id: 'matrix', label: 'Matrix' },
            { id: 'simulator', label: 'Side Panel' },
            { id: 'extension', label: 'Extension Kit' },
          ] as Array<{ id: AppView; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            disabled={tab.id === 'matrix' && !activeResult}
            onClick={() => setActiveView(tab.id)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
              activeView === tab.id
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 disabled:text-slate-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 sm:px-6 py-6 space-y-6">
        {activeView === 'workspace' && (
          <>
            <PinSourcesPanel
              sources={sources}
              onAddSource={handleAddSource}
              onRemoveSource={handleRemoveSource}
              onLoadPreset={handleLoadPreset}
              onRunCompare={handleRunCompare}
              isComparing={isComparing}
              compareError={compareError}
            />

            <ComparisonMatrix
              result={activeResult}
              isComparing={isComparing}
              hasEnoughSources={sources.length >= 2}
              onRunCompare={handleRunCompare}
            />

            {history.length > 0 && (
              <section className="rounded-lg border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <div className="flex items-center gap-2">
                    <History className="h-4 w-4 text-slate-500" aria-hidden="true" />
                    <h3 className="font-display text-sm font-semibold text-slate-900">
                      Recent Saved Comparisons
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => persistHistory([])}
                    className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    Clear history
                  </button>
                </div>
                <div className="mt-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                  {history.map((item) => {
                    const isCurrent = activeResult?.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActiveResult(item)}
                        className={`rounded-md border p-3.5 text-left transition-colors ${
                          isCurrent
                            ? 'border-blue-600 bg-blue-50/40'
                            : 'border-slate-200 bg-slate-50/50 hover:border-slate-300'
                        }`}
                      >
                        <div className="truncate text-xs font-semibold text-slate-900">
                          {item.comparisonTitle}
                        </div>
                        <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
                          {item.sources.length} sources ·{' '}
                          {item.rows.filter((r) => r.hasDifference).length} diffs
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        )}

        {activeView === 'matrix' && (
          <ComparisonMatrix
            result={activeResult}
            isComparing={isComparing}
            hasEnoughSources={sources.length >= 2}
            onRunCompare={handleRunCompare}
          />
        )}

        {activeView === 'simulator' && (
          <SidePanelSimulator
            sources={sources}
            result={activeResult}
            onRunCompare={handleRunCompare}
            isComparing={isComparing}
          />
        )}

        {activeView === 'extension' && (
          <ExtensionKitView onDownloadExtension={handleDownloadExtension} />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-6 py-4 text-xs text-slate-500">
          <span>CleanCompare · Difference-only, source-verified decision workspace</span>
          <button
            type="button"
            onClick={() => setActiveView('extension')}
            className="font-medium text-slate-700 hover:text-slate-900"
          >
            Install Chrome Manifest V3 Side Panel Extension
          </button>
        </div>
      </footer>
    </div>
  );
}
