import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  MinusCircle,
  Quote,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import type {
  AttributeGroup,
  CellStatus,
  ComparisonCell,
  ComparisonResult,
  ComparisonRow,
} from '../types.ts';

interface ComparisonMatrixProps {
  result: ComparisonResult | null;
  isComparing: boolean;
  hasEnoughSources: boolean;
  onRunCompare: () => void;
}

interface SelectedEvidence {
  rowAttribute: string;
  sourceLabel: string;
  sourceDomain: string;
  sourceUrl: string;
  cell: ComparisonCell;
}

const GROUPS: Array<'All' | AttributeGroup> = [
  'All',
  'Pricing & Fees',
  'Core Limits & Specs',
  'Terms & Lock-In',
  'Support & Extras',
];

function StatusIndicator({ status }: { status: CellStatus }) {
  if (status === 'favorable') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
        <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
        Favorable
      </span>
    );
  }
  if (status === 'caveat') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
        <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
        Caveat
      </span>
    );
  }
  if (status === 'missing') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-red-700">
        <MinusCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
        Not Listed
      </span>
    );
  }
  return null;
}

export function ComparisonMatrix({
  result,
  isComparing,
  hasEnoughSources,
  onRunCompare,
}: ComparisonMatrixProps) {
  const [differencesOnly, setDifferencesOnly] = useState(true);
  const [groupFilter, setGroupFilter] = useState<'All' | AttributeGroup>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEvidence, setSelectedEvidence] = useState<SelectedEvidence | null>(
    null
  );

  const filteredRows = useMemo(() => {
    if (!result) return [];
    const q = searchQuery.trim().toLowerCase();
    return result.rows.filter((row) => {
      if (differencesOnly && !row.hasDifference) return false;
      if (groupFilter !== 'All' && row.group !== groupFilter) return false;
      if (!q) return true;
      const inAttr = row.attribute.toLowerCase().includes(q);
      const inCells = row.cells.some(
        (c) =>
          c.normalizedValue.toLowerCase().includes(q) ||
          c.sourceQuote.toLowerCase().includes(q)
      );
      return inAttr || inCells;
    });
  }, [result, differencesOnly, groupFilter, searchQuery]);

  if (isComparing) {
    return (
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <div className="h-5 w-64 animate-pulse rounded bg-slate-200" />
            <div className="mt-2 h-3.5 w-96 animate-pulse rounded bg-slate-100" />
          </div>
          <span className="text-xs font-medium text-slate-500">
            Extracting attributes & verifying quotes...
          </span>
        </div>
        <div className="space-y-2.5 border-t border-slate-200 pt-4">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div
              key={n}
              className="grid grid-cols-4 gap-4 py-2 border-b border-slate-100"
            >
              <div className="h-4 w-36 animate-pulse rounded bg-slate-200" />
              <div className="h-4 w-28 animate-pulse rounded bg-slate-100" />
              <div className="h-4 w-28 animate-pulse rounded bg-slate-100" />
              <div className="h-4 w-28 animate-pulse rounded bg-slate-100" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (!result) {
    return (
      <section className="rounded-lg border border-slate-200 bg-white px-6 py-12 text-center">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Difference-Only Matrix Ready
        </h2>
        <p className="mx-auto mt-1.5 max-w-lg text-sm text-slate-500">
          {hasEnoughSources
            ? 'Your pinned pages are queued. Run the comparison to normalize billing cycles, strip identical filler rows, and verify every cell against verbatim quotes.'
            : 'Pin at least 2 URLs, paste page text, or load a preset scenario above to generate your comparison matrix.'}
        </p>
        {hasEnoughSources && (
          <button
            type="button"
            onClick={onRunCompare}
            className="mt-5 inline-flex items-center rounded-md bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800"
          >
            Compare Differences Now
          </button>
        )}
      </section>
    );
  }

  const diffCount = result.rows.filter((r) => r.hasDifference).length;
  const totalCount = result.rows.length;

  const sourceMap = new Map(result.sources.map((s) => [s.id, s]));

  function handleSelectCell(row: ComparisonRow, sourceId: string) {
    const cell = row.cells.find((c) => c.sourceId === sourceId);
    const src = sourceMap.get(sourceId);
    if (!cell || !src) return;
    setSelectedEvidence({
      rowAttribute: row.attribute,
      sourceLabel: src.label,
      sourceDomain: src.domain,
      sourceUrl: src.url,
      cell,
    });
  }

  return (
    <div className="space-y-6">
      {/* Matrix Main Container */}
      <section className="rounded-lg border border-slate-200 bg-white">
        {/* Verdict & Title Header */}
        <div className="border-b border-slate-200 px-6 py-5">
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>{result.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {diffCount} differences across {totalCount} extracted attributes
                </span>
                <span aria-hidden="true">·</span>
                <span>Click any cell to verify source quote</span>
              </div>
              <h2 className="mt-1 font-display text-xl font-bold tracking-tight text-slate-900">
                {result.comparisonTitle}
              </h2>
            </div>
          </div>
          {result.verdictSummary && (
            <p className="mt-2 max-w-4xl text-sm leading-relaxed text-slate-600">
              {result.verdictSummary}
            </p>
          )}
        </div>

        {/* Filter & Search Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-slate-50/60 px-6 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-md bg-slate-200/70 p-0.5">
              <button
                type="button"
                onClick={() => setDifferencesOnly(true)}
                className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  differencesOnly
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Differences Only ({diffCount})
              </button>
              <button
                type="button"
                onClick={() => setDifferencesOnly(false)}
                className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  !differencesOnly
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Attributes ({totalCount})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {GROUPS.map((grp) => (
                <button
                  key={grp}
                  type="button"
                  onClick={() => setGroupFilter(grp)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    groupFilter === grp
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
                  }`}
                >
                  {grp}
                </button>
              ))}
            </div>
          </div>

          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter attributes or quotes..."
              className="w-full rounded-md border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        {/* Table + Source Quote Inspector Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div
            className={`${
              selectedEvidence ? 'lg:col-span-8' : 'lg:col-span-12'
            } overflow-x-auto`}
          >
            {filteredRows.length === 0 ? (
              <div className="px-6 py-10 text-center text-sm text-slate-500">
                No attributes match your current filter. Try switching to All Attributes or clearing the search box.
              </div>
            ) : (
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="w-52 px-4 py-3">Attribute</th>
                    {result.sources.map((src) => (
                      <th key={src.id} className="min-w-[180px] px-4 py-3">
                        <div className="truncate text-slate-900">{src.label}</div>
                        <div className="font-mono text-[11px] font-normal text-slate-500">
                          {src.domain}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {filteredRows.map((row) => (
                    <tr
                      key={row.id}
                      className="transition-colors hover:bg-slate-50/80"
                    >
                      <td className="px-4 py-3 align-top">
                        <div className="font-medium text-slate-900">
                          {row.attribute}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {row.group}
                          {!row.hasDifference && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span>Identical</span>
                            </>
                          )}
                        </div>
                      </td>

                      {result.sources.map((src) => {
                        const cell = row.cells.find(
                          (c) => c.sourceId === src.id
                        );
                        if (!cell) {
                          return (
                            <td key={src.id} className="px-4 py-3 text-xs text-slate-400">
                              —
                            </td>
                          );
                        }

                        const isSelected =
                          selectedEvidence?.rowAttribute === row.attribute &&
                          selectedEvidence?.cell.sourceId === src.id;

                        const bgTint =
                          cell.status === 'caveat'
                            ? 'bg-amber-50/40'
                            : cell.status === 'favorable'
                              ? 'bg-emerald-50/35'
                              : cell.status === 'missing'
                                ? 'bg-red-50/30'
                                : '';

                        return (
                          <td
                            key={src.id}
                            className={`px-4 py-3 align-top ${bgTint} ${
                              isSelected ? 'ring-2 ring-inset ring-blue-600' : ''
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handleSelectCell(row, src.id)}
                              className="group w-full text-left focus-visible:outline-2 focus-visible:outline-blue-600"
                            >
                              <div className="font-mono text-[13px] font-medium tabular-nums text-slate-900 group-hover:text-blue-700">
                                {cell.normalizedValue}
                              </div>
                              {cell.note && (
                                <div className="mt-0.5 text-xs text-slate-500">
                                  {cell.note}
                                </div>
                              )}
                              <div className="mt-1 flex items-center justify-between gap-2">
                                <StatusIndicator status={cell.status} />
                                <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 opacity-0 transition-opacity group-hover:opacity-100">
                                  <Quote className="h-2.5 w-2.5" aria-hidden="true" />
                                  Verify
                                </span>
                              </div>
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Sticky Source Evidence Drawer */}
          {selectedEvidence && (
            <aside className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-200 bg-slate-50 p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-medium text-blue-700">
                    Verified Source Quote
                  </div>
                  <h3 className="mt-0.5 font-display text-sm font-semibold text-slate-900">
                    {selectedEvidence.rowAttribute}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {selectedEvidence.sourceLabel} · {selectedEvidence.sourceDomain}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedEvidence(null)}
                  aria-label="Close source evidence"
                  className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="mt-4 space-y-3 border-t border-slate-200 pt-4">
                <div>
                  <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    Normalized vs Raw Page Value
                  </div>
                  <div className="mt-1 font-mono text-xs text-slate-900">
                    {selectedEvidence.cell.normalizedValue}
                  </div>
                  {selectedEvidence.cell.rawValue !==
                    selectedEvidence.cell.normalizedValue && (
                    <div className="mt-0.5 text-xs text-slate-500">
                      Original phrasing: {selectedEvidence.cell.rawValue}
                    </div>
                  )}
                </div>

                <div>
                  <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    Verbatim Excerpt from Page
                  </div>
                  <blockquote className="mt-1.5 rounded-md border border-slate-200 bg-white p-3 font-mono text-xs leading-relaxed text-slate-800">
                    "{selectedEvidence.cell.sourceQuote}"
                  </blockquote>
                </div>

                {selectedEvidence.cell.note && (
                  <p className="text-xs text-slate-600">
                    Normalization note: {selectedEvidence.cell.note}
                  </p>
                )}

                {selectedEvidence.sourceUrl &&
                  selectedEvidence.sourceUrl.startsWith('http') && (
                    <a
                      href={selectedEvidence.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline"
                    >
                      Open original page
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  )}
              </div>
            </aside>
          )}
        </div>
      </section>

      {/* Hidden Catches & Decision Fit Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-amber-600" aria-hidden="true" />
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Hidden Catch & Fine-Print Radar
              </h3>
            </div>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {result.hiddenCatches.length} flagged
            </span>
          </div>

          {result.hiddenCatches.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              No severe hidden fees or restrictive lock-in clauses detected in the captured text.
            </p>
          ) : (
            <div className="divide-y divide-slate-200">
              {result.hiddenCatches.map((item) => {
                const src = sourceMap.get(item.sourceId);
                return (
                  <div key={item.id} className="py-3.5 first:pt-4 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {item.title}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-medium ${
                          item.severity === 'critical'
                            ? 'text-red-700'
                            : 'text-amber-700'
                        }`}
                      >
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        {item.severity === 'critical' ? 'Critical Trap' : 'Caveat'}
                        {src && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="text-slate-600">{src.label}</span>
                          </>
                        )}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {item.detail}
                    </p>
                    {item.sourceQuote && (
                      <p className="mt-1.5 font-mono text-[11px] text-slate-500">
                        "{item.sourceQuote}"
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-6">
          <div className="border-b border-slate-200 pb-3">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Which Option Fits Which Priority
            </h3>
          </div>
          <div className="divide-y divide-slate-200">
            {result.bestFor.map((rec, idx) => {
              const src = sourceMap.get(rec.sourceId);
              return (
                <div
                  key={`${rec.sourceId}_${idx}`}
                  className="py-3.5 first:pt-4 last:pb-0"
                >
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-slate-900">
                      {src?.label || rec.sourceId}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{rec.persona}</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {rec.reason}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
