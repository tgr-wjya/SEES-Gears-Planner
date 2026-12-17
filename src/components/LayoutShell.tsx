import React from 'react';
import {
  Boxes,
  Compass,
  FileSpreadsheet,
  Shield,
  Swords,
  Users,
  X,
} from 'lucide-react';
import { MAX_YEN } from '../domain/plannerLogic';
import {
  CraftabilitySolverResult,
  NavSection,
  ToastMessage,
} from '../domain/types';

interface LayoutShellProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  yen: number;
  onChangeYen: (value: number) => void;
  solver: CraftabilitySolverResult;
  onOpenDataModal: () => void;
  toasts: ToastMessage[];
  onDismissToast: (id: string) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: {
  id: NavSection;
  code: string;
  label: string;
  mobileLabel: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'roster',
    code: '01',
    label: '01 // ROSTER',
    mobileLabel: 'ROSTER',
    subtitle: 'SEES Loadouts',
    icon: Users,
  },
  {
    id: 'armory',
    code: '02',
    label: '02 // ARMORY',
    mobileLabel: 'ARMORY',
    subtitle: 'Catalog & Compare',
    icon: Swords,
  },
  {
    id: 'tactics',
    code: '03',
    label: '03 // TACTICS',
    mobileLabel: 'TACTICS',
    subtitle: 'Plan & Solver',
    icon: Compass,
  },
  {
    id: 'stock',
    code: '04',
    label: '04 // STOCK',
    mobileLabel: 'STOCK',
    subtitle: 'Materials Ledger',
    icon: Boxes,
  },
];

export const LayoutShell: React.FC<LayoutShellProps> = ({
  activeSection,
  onSelectSection,
  yen,
  onChangeYen,
  solver,
  onOpenDataModal,
  toasts,
  onDismissToast,
  children,
}) => {
  const activeMeta = NAV_ITEMS.find((item) => item.id === activeSection) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-[#050B18] text-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Desktop Tactical Left Navigation Rail */}
      <aside
        aria-label="Primary navigation"
        className="hidden lg:flex lg:flex-col lg:w-[252px] lg:shrink-0 bg-[#071124] border-r border-[#16305E] sticky top-0 h-screen"
      >
        {/* Brand Block with Tartarus Moon Emblem */}
        <div className="p3r-water-hero px-5 py-5 border-b border-[#16305E]">
          <div className="flex items-center gap-3">
            <div
              className="w-9 h-9 p3r-skew bg-[#00D8FF] flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <Shield className="w-5 h-5 text-[#050B18] p3r-unskew" />
            </div>
            <span className="font-display text-2xl font-extrabold uppercase tracking-wider text-white whitespace-nowrap">
              SEES Planner
            </span>
          </div>
        </div>

        {/* 4 Tactical Sections */}
        <nav className="flex-1 px-3 py-5 space-y-2" aria-label="Main views">
          {NAV_ITEMS.map((item) => {
            const active = activeSection === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full group relative text-left px-3.5 py-3 transition-all border ${
                  active
                    ? 'bg-[#122D64] border-[#00D8FF] text-white'
                    : 'bg-transparent border-transparent text-[#8FB3D9] hover:bg-[#0D1E3D] hover:text-white hover:border-[#1E3B72]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-[#00D8FF]' : 'text-[#5B7BA8] group-hover:text-[#29B6F6]'
                      }`}
                    />
                    <span className="font-display text-lg font-extrabold tracking-wider whitespace-nowrap">
                      {item.label}
                    </span>
                  </div>

                  {item.id === 'tactics' && (
                    <span className="font-mono text-xs font-bold tabular-nums text-[#00D8FF]">
                      {solver.totalFitCount}/{solver.totalCraftCandidates}
                    </span>
                  )}
                  {item.id === 'stock' && solver.shortageChips.length > 0 && (
                    <span className="font-mono text-xs font-bold tabular-nums text-[#F43F5E]">
                      {solver.shortageChips.length}
                    </span>
                  )}
                </div>
                <div className="pl-6.5 text-[11px] text-[#6B8FBC] mt-0.5">
                  {item.subtitle}
                </div>
              </button>
            );
          })}
        </nav>

        {/* Bottom Rail Utility */}
        <div className="p-4 border-t border-[#16305E]">
          <button
            type="button"
            onClick={onOpenDataModal}
            className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-bold uppercase tracking-wider border border-[#1E3D75] bg-[#09152B] text-[#DCEBFF] hover:border-[#00D8FF] hover:text-[#00D8FF] transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Export CSV &amp; Backup</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area + Top Command Bar */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Command Bar */}
        <header className="sticky top-0 z-30 h-14 bg-[#071124]/95 backdrop-blur-md border-b border-[#16305E] px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="lg:hidden font-display text-xl font-extrabold uppercase tracking-wider text-white whitespace-nowrap shrink-0">
              SEES Planner
            </span>
            <span className="hidden lg:inline font-display text-lg font-bold uppercase tracking-[0.14em] text-[#8FB3D9] whitespace-nowrap shrink-0">
              {activeMeta.label}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Yen Budget Command Input */}
            <div className="flex items-center gap-2 bg-[#050B18] border border-[#1D3A6E] focus-within:border-[#00D8FF] px-2.5 py-1.5 transition-colors">
              <label
                htmlFor="global-yen-input"
                className="font-mono text-xs font-bold text-[#00D8FF] select-none"
              >
                ¥
              </label>
              <input
                id="global-yen-input"
                type="number"
                min={0}
                max={MAX_YEN}
                step={500}
                value={yen}
                onChange={(e) => onChangeYen(Number(e.target.value))}
                aria-label="Yen budget"
                className="w-24 sm:w-32 bg-transparent font-mono text-xs sm:text-sm font-bold tabular-nums text-white focus:outline-none text-right"
              />
            </div>

            <button
              type="button"
              onClick={onOpenDataModal}
              aria-label="Export CSV or manage planner data"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold uppercase tracking-wider border border-[#1E3D75] bg-[#09152B] text-[#DCEBFF] hover:border-[#00D8FF] hover:text-[#00D8FF] transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#00D8FF]" aria-hidden="true" />
              <span className="hidden sm:inline">Export CSV</span>
              <span className="sm:hidden">CSV</span>
            </button>
          </div>
        </header>

        {/* Active View Canvas */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-5 sm:py-6 pb-20 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Tactical Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-[#071124]/98 border-t border-[#1A3564] grid grid-cols-4"
      >
        {NAV_ITEMS.map((item) => {
          const active = activeSection === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-display font-extrabold uppercase tracking-wider transition-colors ${
                active
                  ? 'text-[#00D8FF] bg-[#0F244A]'
                  : 'text-[#8FB3D9] hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.mobileLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Toast Notification Tray */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-16 lg:bottom-5 right-4 z-50 flex flex-col gap-2 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
        >
          {toasts.map((toast) => {
            const borderTone =
              toast.tone === 'success'
                ? 'border-[#10B981]'
                : toast.tone === 'warning'
                  ? 'border-[#F59E0B]'
                  : toast.tone === 'error'
                    ? 'border-[#F43F5E]'
                    : 'border-[#00D8FF]';
            const titleTone =
              toast.tone === 'success'
                ? 'text-[#34D399]'
                : toast.tone === 'warning'
                  ? 'text-[#FCD34D]'
                  : toast.tone === 'error'
                    ? 'text-[#FDA4AF]'
                    : 'text-[#00D8FF]';

            return (
              <div
                key={toast.id}
                className={`pointer-events-auto bg-[#09152B] border ${borderTone} px-4 py-3 shadow-2xl flex items-start justify-between gap-3 p3r-reveal`}
              >
                <div className="min-w-0">
                  <div className={`text-xs font-bold uppercase tracking-wider ${titleTone}`}>
                    {toast.title}
                  </div>
                  {toast.detail && (
                    <div className="text-xs text-[#DCEBFF] mt-0.5">
                      {toast.detail}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onDismissToast(toast.id)}
                  aria-label="Dismiss notification"
                  className="p-0.5 text-[#8FB3D9] hover:text-white shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
