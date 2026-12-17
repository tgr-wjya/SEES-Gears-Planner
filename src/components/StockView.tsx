import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Edit3,
  Minus,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { formatYen } from '../domain/plannerLogic';
import {
  CraftabilitySolverResult,
  PlannerState,
  ResourceCategory,
  ResourceItem,
} from '../domain/types';

interface StockViewProps {
  state: PlannerState;
  solver: CraftabilitySolverResult;
  highlightedResourceId?: string | null;
  onClearHighlight?: () => void;
  onAdjustOwned: (resourceId: string, delta: number) => void;
  onUpdateResource: (
    resourceId: string,
    patch: Partial<Omit<ResourceItem, 'id'>>
  ) => void;
  onOpenAddResource: (defaultCategory: ResourceCategory) => void;
  onOpenEditResource: (resource: ResourceItem) => void;
  onDeleteResource: (resourceId: string) => void;
  onOpenExportCsv: () => void;
}

const CATEGORIES: ResourceCategory[] = [
  'Gems & Materials',
  'Base Models',
  'Hearts & Valuables',
];

export const StockView: React.FC<StockViewProps> = ({
  state,
  solver,
  highlightedResourceId,
  onClearHighlight,
  onAdjustOwned,
  onUpdateResource,
  onOpenAddResource,
  onOpenEditResource,
  onDeleteResource,
  onOpenExportCsv,
}) => {
  const [activeCategory, setActiveCategory] =
    useState<ResourceCategory>('Gems & Materials');
  const [searchQuery, setSearchQuery] = useState('');
  const [showBuyingCosts, setShowBuyingCosts] = useState(false);
  const [onlyShort, setOnlyShort] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Switch tab automatically if jumped from a Tactics shortage chip
  useEffect(() => {
    if (!highlightedResourceId) return;
    const target = state.resources.find((r) => r.id === highlightedResourceId);
    if (target) {
      setActiveCategory(target.category);
      setSearchQuery('');
      setOnlyShort(false);
    }
  }, [highlightedResourceId, state.resources]);

  const categoryCounts = useMemo(() => {
    const map: Record<ResourceCategory, { total: number; shortCount: number }> = {
      'Gems & Materials': { total: 0, shortCount: 0 },
      'Base Models': { total: 0, shortCount: 0 },
      'Hearts & Valuables': { total: 0, shortCount: 0 },
    };
    for (const r of state.resources) {
      map[r.category].total += 1;
      if ((solver.accountingByResourceId[r.id]?.short ?? 0) > 0) {
        map[r.category].shortCount += 1;
      }
    }
    return map;
  }, [state.resources, solver.accountingByResourceId]);

  const visibleResources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.resources
      .filter((r) => {
        if (r.category !== activeCategory) return false;
        if (onlyShort && (solver.accountingByResourceId[r.id]?.short ?? 0) <= 0) {
          return false;
        }
        if (q) {
          const hay = `${r.name} ${r.sourceNote ?? ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const shortA = solver.accountingByResourceId[a.id]?.short ?? 0;
        const shortB = solver.accountingByResourceId[b.id]?.short ?? 0;
        if (shortB !== shortA) return shortB - shortA;
        return a.name.localeCompare(b.name);
      });
  }, [
    state.resources,
    activeCategory,
    searchQuery,
    onlyShort,
    solver.accountingByResourceId,
  ]);

  return (
    <div className="space-y-5 p3r-reveal">
      {/* Header & Category Tabs */}
      <section className="p3r-water-hero p3r-clip-corner border border-[#1B3A70] px-5 py-4 sm:px-6 sm:py-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="font-display text-xs font-bold tracking-[0.2em] uppercase text-[#00D8FF]">
              04 // INVENTORY &amp; MATERIAL LEDGER
            </p>
            <h1 className="mt-1 font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-tight text-white">
              SEES Stock &amp; Recipe Accounting
            </h1>
            <p className="mt-1 text-sm text-[#8FB3D9]">
              Adjust owned counts live to recalculate Free stock, shortages, and exact craftability across your plan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenExportCsv}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 border border-[#244A8E] bg-[#09152B] hover:border-[#00D8FF] text-white font-display text-base font-bold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4 text-[#00D8FF]" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenAddResource(activeCategory)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#00D8FF] hover:bg-[#5BE6FF] text-[#050B18] font-display text-base font-extrabold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 p3r-clip-tab"
            >
              <Plus className="w-4 h-4" />
              <span>Add Resource</span>
            </button>
          </div>
        </div>

        {/* Category Tabs */}
        <div
          role="tablist"
          aria-label="Inventory categories"
          className="mt-5 flex flex-wrap gap-2 border-t border-[#1A3564] pt-4"
        >
          {CATEGORIES.map((cat) => {
            const active = activeCategory === cat;
            const meta = categoryCounts[cat];
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setActiveCategory(cat);
                  onClearHighlight?.();
                }}
                className={`px-4 py-2 text-xs sm:text-sm font-bold tracking-wide transition-colors whitespace-nowrap shrink-0 border ${
                  active
                    ? 'bg-[#15429E] border-[#00D8FF] text-white'
                    : 'bg-[#081327] border-[#1A3564] text-[#8FB3D9] hover:text-white hover:border-[#29B6F6]/60'
                }`}
              >
                <span>{cat}</span>
                <span className="ml-2 font-mono text-xs tabular-nums opacity-80">
                  {meta.total}
                </span>
                {meta.shortCount > 0 && (
                  <span className="ml-2 font-mono text-[11px] font-bold text-[#FDA4AF]">
                    ({meta.shortCount} short)
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Toolbar: Search + Shortages Filter + Show Buying Costs Toggle */}
      <section
        aria-label="Inventory filters and display options"
        className="bg-[#09152B] border border-[#183160] p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between"
      >
        <div className="relative w-full md:max-w-sm">
          <Search
            className="w-4 h-4 text-[#6B8FBC] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${activeCategory.toLowerCase()}...`}
            aria-label="Search inventory resources"
            className="w-full bg-[#050B18] border border-[#1D3A6E] pl-9 pr-3 py-2 text-xs sm:text-sm text-white placeholder-[#5B7BA8] focus:border-[#00D8FF]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-5">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-white cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyShort}
              onChange={(e) => setOnlyShort(e.target.checked)}
              className="w-4 h-4 accent-[#F43F5E]"
            />
            <span>Shortages only</span>
          </label>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-white cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showBuyingCosts}
              onChange={(e) => setShowBuyingCosts(e.target.checked)}
              className="w-4 h-4 accent-[#00D8FF]"
            />
            <span>Show buying costs</span>
          </label>
        </div>
      </section>

      {/* Stock Table */}
      <section aria-label="Inventory stock table">
        {visibleResources.length === 0 ? (
          <div className="bg-[#09152B] border border-dashed border-[#1E3D75] px-6 py-10 text-center space-y-3">
            <p className="text-sm text-[#8FB3D9]">
              No resources match the current filter in {activeCategory}.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setOnlyShort(false);
              }}
              className="px-4 py-2 text-xs font-bold uppercase tracking-wider border border-[#244A8E] text-white hover:border-[#00D8FF] transition-colors"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <div className="bg-[#09152B] border border-[#183160] overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[740px]">
              <thead>
                <tr className="border-b border-[#1A3564] bg-[#071124] text-[11px] font-bold uppercase tracking-[0.14em] text-[#8FB3D9]">
                  <th className="py-3 px-4">Resource</th>
                  <th className="py-3 px-3">Owned</th>
                  <th className="py-3 px-3 text-right">Plan Need</th>
                  <th className="py-3 px-3 text-right">Reserved</th>
                  <th className="py-3 px-3 text-right">Free</th>
                  <th className="py-3 px-3 text-right">Short</th>
                  {showBuyingCosts && (
                    <th className="py-3 px-3 text-right">Buy Cost</th>
                  )}
                  <th className="py-3 px-4 text-right">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#142A52] text-sm">
                {visibleResources.map((res) => {
                  const acct = solver.accountingByResourceId[res.id] ?? {
                    owned: res.owned,
                    planNeed: 0,
                    reserved: 0,
                    free: res.owned,
                    short: 0,
                  };
                  const isHighlighted = highlightedResourceId === res.id;

                  return (
                    <tr
                      key={res.id}
                      className={`transition-colors ${
                        isHighlighted
                          ? 'bg-[#15429E]/35'
                          : 'hover:bg-[#0E2040]'
                      }`}
                    >
                      {/* Resource Name & Source Note */}
                      <td className="py-3 px-4 align-middle">
                        <div className="font-semibold text-white">{res.name}</div>
                        {res.sourceNote && (
                          <div className="text-xs text-[#6B8FBC] mt-0.5">
                            {res.sourceNote}
                          </div>
                        )}
                      </td>

                      {/* Owned Stepper + Direct Input */}
                      <td className="py-3 px-3 align-middle whitespace-nowrap">
                        <div className="inline-flex items-center border border-[#1D3A6E] bg-[#050B18]">
                          <button
                            type="button"
                            onClick={() => onAdjustOwned(res.id, -1)}
                            disabled={res.owned <= 0}
                            aria-label={`Decrease ${res.name} owned count`}
                            className="p-2 text-[#8FB3D9] hover:text-white hover:bg-[#132952] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <input
                            type="number"
                            min={0}
                            max={999}
                            value={res.owned}
                            onChange={(e) =>
                              onUpdateResource(res.id, {
                                owned: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            aria-label={`${res.name} owned quantity`}
                            className="w-14 bg-transparent text-center font-mono text-sm font-bold tabular-nums text-white focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => onAdjustOwned(res.id, 1)}
                            aria-label={`Increase ${res.name} owned count`}
                            className="p-2 text-[#8FB3D9] hover:text-white hover:bg-[#132952] transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>

                      {/* Plan Need */}
                      <td className="py-3 px-3 align-middle text-right font-mono text-sm tabular-nums text-[#DCEBFF]">
                        {acct.planNeed}
                      </td>

                      {/* Reserved */}
                      <td
                        className={`py-3 px-3 align-middle text-right font-mono text-sm tabular-nums ${
                          acct.reserved > 0
                            ? 'text-[#00D8FF] font-bold'
                            : 'text-[#5B7BA8]'
                        }`}
                      >
                        {acct.reserved}
                      </td>

                      {/* Free */}
                      <td
                        className={`py-3 px-3 align-middle text-right font-mono text-sm font-bold tabular-nums ${
                          acct.free > 0 ? 'text-[#10B981]' : 'text-[#6B8FBC]'
                        }`}
                      >
                        {acct.free}
                      </td>

                      {/* Short */}
                      <td
                        className={`py-3 px-3 align-middle text-right font-mono text-sm font-bold tabular-nums ${
                          acct.short > 0 ? 'text-[#F43F5E]' : 'text-[#5B7BA8]'
                        }`}
                      >
                        {acct.short > 0 ? `-${acct.short}` : '0'}
                      </td>

                      {/* Optional Buying Cost Column */}
                      {showBuyingCosts && (
                        <td className="py-3 px-3 align-middle text-right font-mono text-xs tabular-nums text-[#8FB3D9] whitespace-nowrap">
                          {res.buyCostYen != null ? (
                            <div>
                              <div className="text-white font-semibold">
                                {formatYen(res.buyCostYen)}
                              </div>
                              {acct.short > 0 && (
                                <div className="text-[11px] text-[#F59E0B]">
                                  Short: {formatYen(res.buyCostYen * acct.short)}
                                </div>
                              )}
                            </div>
                          ) : (
                            'Not sold'
                          )}
                        </td>
                      )}

                      {/* Edit / Delete */}
                      <td className="py-3 px-4 align-middle text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenEditResource(res)}
                            aria-label={`Edit ${res.name}`}
                            className="p-1.5 border border-[#1E3B72] text-[#8FB3D9] hover:text-white hover:border-[#00D8FF] transition-colors"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          {confirmDeleteId === res.id ? (
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteResource(res.id);
                                setConfirmDeleteId(null);
                              }}
                              className="px-2 py-1 text-[11px] font-bold uppercase bg-[#F43F5E] text-white hover:bg-[#FB7185] transition-colors"
                            >
                              Confirm
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(res.id)}
                              aria-label={`Delete ${res.name}`}
                              className="p-1.5 border border-[#1E3B72] text-[#8FB3D9] hover:text-[#FDA4AF] hover:border-[#F43F5E] transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
