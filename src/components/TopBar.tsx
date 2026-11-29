import { Download } from 'lucide-react';

export type AppView = 'workspace' | 'matrix' | 'simulator' | 'extension';

interface TopBarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  onDownloadExtension: () => void;
  hasMatrix: boolean;
}

const NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: 'workspace', label: 'Workspace' },
  { id: 'matrix', label: 'Compare Matrix' },
  { id: 'simulator', label: 'Side Panel View' },
  { id: 'extension', label: 'Extension Kit' },
];

export function TopBar({
  activeView,
  onNavigate,
  onDownloadExtension,
  hasMatrix,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-6 py-3.5">
        <button
          type="button"
          onClick={() => onNavigate('workspace')}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600"
        >
          CleanCompare
        </button>

        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            const isDisabled = item.id === 'matrix' && !hasMatrix;
            return (
              <button
                key={item.id}
                type="button"
                disabled={isDisabled}
                onClick={() => onNavigate(item.id)}
                className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 ${
                  isActive
                    ? 'text-slate-900'
                    : isDisabled
                      ? 'text-slate-300 cursor-not-allowed'
                      : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[15px] h-0.5 bg-blue-700"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onDownloadExtension}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download Extension
          </button>
        </div>
      </div>
    </header>
  );
}
