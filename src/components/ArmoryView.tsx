import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  canGearFitInFreeStock,
  compareGearForMember,
  filterArmoryGear,
  formatYen,
  getEligibleMembers,
  getGearMaterialRequirements,
  getPlanStatus,
  isPoliceGearAffordable,
  matchesBaseModelFilter,
  normalizeEffect,
} from '../domain/plannerLogic';
import {
  CraftabilitySolverResult,
  EquipSlot,
  GearItem,
  GearSource,
  MemberId,
  PlannerState,
  RestrictionTag,
} from '../domain/types';

interface ArmoryViewProps {
  state: PlannerState;
  solver: CraftabilitySolverResult;
  initialMemberFilter?: MemberId | 'all';
  initialSlotFilter?: EquipSlot | 'all';
  onClearInitialFilters?: () => void;
  onInspectGear: (gearId: string) => void;
  onOpenAddGear: (defaultSource: GearSource) => void;
}

const SHOPS: GearSource[] = [
  'Mayoido Antiques',
  'Tatsumi Police Station',
  'Equipped Baseline',
];

const SLOTS: EquipSlot[] = ['Weapon', 'Armor', 'Footwear', 'Accessory'];

const RESTRICTIONS: RestrictionTag[] = [
  'All',
  'All Humans',
  'Male',
  'Female',
  'Aigis Only',
  'Koromaru Only',
];

type SortMode = 'name' | 'stat-desc' | 'delta-desc' | 'price-asc';

function getPrimaryStatValue(gear: GearItem): number {
  if (gear.slot === 'Weapon') return gear.atk ?? 0;
  if (gear.slot === 'Armor') return gear.def ?? 0;
  if (gear.slot === 'Footwear') return gear.ev ?? 0;
  return 0;
}

function getEligibilityLabel(gear: GearItem, state: PlannerState): string {
  if (gear.slot === 'Accessory') return 'All 9 SEES';
  if (gear.slot === 'Armor' || gear.slot === 'Footwear') {
    return gear.restriction ?? 'All';
  }
  const eligible = getEligibleMembers(state.members, gear);
  if (eligible.length === 0) return 'Unassigned';
  return eligible.map((m) => m.name).join(', ');
}

export const ArmoryView: React.FC<ArmoryViewProps> = ({
  state,
  solver,
  initialMemberFilter = 'all',
  initialSlotFilter = 'all',
  onClearInitialFilters,
  onInspectGear,
  onOpenAddGear,
}) => {
  const [activeShop, setActiveShop] = useState<GearSource>('Mayoido Antiques');
  const [compareMemberId, setCompareMemberId] = useState<MemberId | null>(
    initialMemberFilter !== 'all' ? initialMemberFilter : 'mc'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [slotFilter, setSlotFilter] = useState<EquipSlot | 'all'>(initialSlotFilter);
  const [memberFilter, setMemberFilter] = useState<MemberId | 'all'>(initialMemberFilter);
  const [restrictionFilter, setRestrictionFilter] = useState<RestrictionTag | 'all'>('all');
  const [baseModelFilter, setBaseModelFilter] = useState<string>('all');
  const [craftableOnly, setCraftableOnly] = useState(false);
  const [affordableOnly, setAffordableOnly] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>('stat-desc');

  const compareMember = useMemo(
    () =>
      compareMemberId
        ? state.members.find((m) => m.id === compareMemberId) ?? null
        : null,
    [compareMemberId, state.members]
  );

  const baseModels = useMemo(
    () => state.resources.filter((r) => r.category === 'Base Models'),
    [state.resources]
  );

  const resourceNameById = useMemo(
    () => new Map(state.resources.map((r) => [r.id, r.name])),
    [state.resources]
  );

  const shopCounts = useMemo(() => {
    const counts: Record<GearSource, number> = {
      'Mayoido Antiques': 0,
      'Tatsumi Police Station': 0,
      'Equipped Baseline': 0,
    };
    for (const g of state.gear) {
      counts[g.source] = (counts[g.source] ?? 0) + 1;
    }
    return counts;
  }, [state.gear]);

  const baseModelMatchCounts = useMemo(() => {
    const counts = new Map<string, number>();
    const mayoidoGear = state.gear.filter((g) => g.source === 'Mayoido Antiques');
    for (const bm of baseModels) {
      counts.set(
        bm.id,
        mayoidoGear.filter((g) => matchesBaseModelFilter(g, bm.id, state.resources)).length
      );
    }
    return counts;
  }, [baseModels, state.gear, state.resources]);

  const filteredGear = useMemo(() => {
    const items = filterArmoryGear(state, solver, {
      activeShop,
      slotFilter,
      memberFilter,
      restrictionFilter,
      baseModelFilter,
      craftableOnly,
      affordableOnly,
      searchQuery,
    });

    return [...items].sort((a, b) => {
      if (sortMode === 'name') {
        return a.name.localeCompare(b.name);
      }
      if (sortMode === 'price-asc') {
        return (a.priceYen ?? Number.MAX_SAFE_INTEGER) - (b.priceYen ?? Number.MAX_SAFE_INTEGER);
      }
      if (sortMode === 'delta-desc' && compareMember) {
        const cmpA = compareGearForMember(state, a, compareMember);
        const cmpB = compareGearForMember(state, b, compareMember);
        const deltaA = cmpA
          ? (cmpA.atkDelta ?? cmpA.defDelta ?? cmpA.evDelta ?? -9999)
          : -99999;
        const deltaB = cmpB
          ? (cmpB.atkDelta ?? cmpB.defDelta ?? cmpB.evDelta ?? -9999)
          : -99999;
        if (deltaB !== deltaA) return deltaB - deltaA;
      }
      const statDiff = getPrimaryStatValue(b) - getPrimaryStatValue(a);
      if (statDiff !== 0) return statDiff;
      return a.name.localeCompare(b.name);
    });
  }, [
    state,
    solver,
    activeShop,
    slotFilter,
    memberFilter,
    restrictionFilter,
    baseModelFilter,
    craftableOnly,
    affordableOnly,
    searchQuery,
    sortMode,
    compareMember,
  ]);

  const selectedBaseModelName =
    baseModelFilter !== 'all'
      ? resourceNameById.get(baseModelFilter) ?? null
      : null;

  const baseModelOnlyMatchesCount = useMemo(() => {
    if (activeShop !== 'Mayoido Antiques' || baseModelFilter === 'all') return 0;
    return baseModelMatchCounts.get(baseModelFilter) ?? 0;
  }, [activeShop, baseModelFilter, baseModelMatchCounts]);

  const activeFilterChips = useMemo(() => {
    const chips: { key: string; label: string; onClear: () => void }[] = [];
    if (searchQuery.trim() !== '') {
      chips.push({
        key: 'search',
        label: `Search: "${searchQuery.trim()}"`,
        onClear: () => setSearchQuery(''),
      });
    }
    if (slotFilter !== 'all') {
      chips.push({
        key: 'slot',
        label: `Slot: ${slotFilter}`,
        onClear: () => {
          setSlotFilter('all');
          onClearInitialFilters?.();
        },
      });
    }
    if (memberFilter !== 'all') {
      const mName = state.members.find((m) => m.id === memberFilter)?.name ?? memberFilter;
      chips.push({
        key: 'member',
        label: `Eligible: ${mName}`,
        onClear: () => {
          setMemberFilter('all');
          onClearInitialFilters?.();
        },
      });
    }
    if (restrictionFilter !== 'all') {
      chips.push({
        key: 'restriction',
        label: `Restriction: ${
          restrictionFilter === 'All' ? 'Unrestricted (All Members)' : restrictionFilter
        }`,
        onClear: () => setRestrictionFilter('all'),
      });
    }
    if (activeShop === 'Mayoido Antiques' && baseModelFilter !== 'all') {
      chips.push({
        key: 'baseModel',
        label: `Base: ${selectedBaseModelName ?? baseModelFilter}`,
        onClear: () => setBaseModelFilter('all'),
      });
    }
    if (activeShop === 'Mayoido Antiques' && craftableOnly) {
      chips.push({
        key: 'craftable',
        label: 'Craftable now (Free stock)',
        onClear: () => setCraftableOnly(false),
      });
    }
    if (activeShop === 'Tatsumi Police Station' && affordableOnly) {
      chips.push({
        key: 'affordable',
        label: 'Affordable now',
        onClear: () => setAffordableOnly(false),
      });
    }
    return chips;
  }, [
    searchQuery,
    slotFilter,
    memberFilter,
    restrictionFilter,
    activeShop,
    baseModelFilter,
    selectedBaseModelName,
    craftableOnly,
    affordableOnly,
    state.members,
    onClearInitialFilters,
  ]);

  const conflictingChipsForBaseModel = activeFilterChips.filter(
    (c) => c.key !== 'baseModel'
  );

  const hasActiveFilters = activeFilterChips.length > 0;

  const resetFilters = () => {
    setSearchQuery('');
    setSlotFilter('all');
    setMemberFilter('all');
    setRestrictionFilter('all');
    setBaseModelFilter('all');
    setCraftableOnly(false);
    setAffordableOnly(false);
    onClearInitialFilters?.();
  };

  return (
    <div className="space-y-5 p3r-reveal">
      {/* Header & Shop Tabs */}
      <section className="p3r-water-hero p3r-clip-corner border border-[#1B3A70] px-5 py-4 sm:px-6 sm:py-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="font-display text-xs font-bold tracking-[0.2em] uppercase text-[#00D8FF]">
              02 // GEAR CATALOG &amp; LIVE COMPARE
            </p>
            <h1 className="mt-1 font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-tight text-white">
              SEES Armory &amp; Supply Catalog
            </h1>
          </div>

          <button
            type="button"
            onClick={() => onOpenAddGear(activeShop)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#00D8FF] hover:bg-[#5BE6FF] text-[#050B18] font-display text-base font-extrabold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 p3r-clip-tab"
          >
            <Plus className="w-4 h-4" />
            <span>Add Gear</span>
          </button>
        </div>

        {/* Shop Tabs */}
        <div
          role="tablist"
          aria-label="Gear source shops"
          className="mt-5 flex flex-wrap gap-2 border-t border-[#1A3564] pt-4"
        >
          {SHOPS.map((shop) => {
            const isActive = activeShop === shop;
            return (
              <button
                key={shop}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  setActiveShop(shop);
                  if (shop !== 'Mayoido Antiques') {
                    setBaseModelFilter('all');
                    setCraftableOnly(false);
                  }
                  if (shop !== 'Tatsumi Police Station') {
                    setAffordableOnly(false);
                    if (sortMode === 'price-asc') setSortMode('stat-desc');
                  }
                }}
                className={`px-4 py-2 text-xs sm:text-sm font-bold tracking-wide transition-colors whitespace-nowrap shrink-0 border ${
                  isActive
                    ? 'bg-[#15429E] border-[#00D8FF] text-white'
                    : 'bg-[#081327] border-[#1A3564] text-[#8FB3D9] hover:text-white hover:border-[#29B6F6]/60'
                }`}
              >
                <span>{shop}</span>
                <span className="ml-2 font-mono text-xs tabular-nums opacity-80">
                  {shopCounts[shop]}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Quick-Compare Member Strip */}
      <section
        aria-label="Quick-compare SEES member"
        className="bg-[#09152B] border border-[#183160] px-4 py-3"
      >
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <span className="font-display text-xs font-bold uppercase tracking-[0.16em] text-[#00D8FF]">
              Compare vs Equipped
            </span>
            {compareMember && (
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#DCEBFF] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={memberFilter === compareMember.id}
                  onChange={(e) =>
                    setMemberFilter(e.target.checked ? compareMember.id : 'all')
                  }
                  className="w-3.5 h-3.5 accent-[#00D8FF]"
                />
                <span>Only {compareMember.name}&apos;s gear</span>
              </label>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setCompareMemberId(null);
                setMemberFilter('all');
              }}
              aria-pressed={compareMemberId === null}
              className={`px-2.5 py-1.5 text-xs font-bold border whitespace-nowrap ${
                compareMemberId === null
                  ? 'bg-[#00D8FF] border-[#00D8FF] text-[#050B18]'
                  : 'bg-[#050B18] border-[#1A3564] text-[#8FB3D9] hover:text-white hover:border-[#29B6F6]'
              }`}
            >
              Off
            </button>
            {state.members.map((m) => {
              const active = compareMemberId === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setCompareMemberId(m.id);
                    if (memberFilter !== 'all') {
                      setMemberFilter(m.id);
                    }
                  }}
                  aria-pressed={active}
                  className={`px-2.5 py-1.5 text-xs font-bold tracking-wide border whitespace-nowrap ${
                    active
                      ? 'bg-[#00D8FF] border-[#00D8FF] text-[#050B18]'
                      : 'bg-[#050B18] border-[#1A3564] text-[#8FB3D9] hover:text-white hover:border-[#29B6F6]'
                  }`}
                >
                  {m.name}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Multi-Axis Filter Bar */}
      <section
        aria-label="Catalog filters"
        className="bg-[#09152B] border border-[#183160] p-4 space-y-3"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-2.5">
          {/* Text Search */}
          <div className="relative sm:col-span-2">
            <Search
              className="w-4 h-4 text-[#6B8FBC] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, effect, or material..."
              aria-label="Search gear by name, effect, or material"
              className="w-full bg-[#050B18] border border-[#1D3A6E] pl-9 pr-3 py-2 text-xs sm:text-sm text-white placeholder-[#5B7BA8] focus:border-[#00D8FF]"
            />
          </div>

          {/* Slot Filter */}
          <select
            aria-label="Filter by equipment slot"
            value={slotFilter}
            onChange={(e) => {
              const nextSlot = e.target.value as EquipSlot | 'all';
              setSlotFilter(nextSlot);
              if (nextSlot === 'Footwear' && restrictionFilter === 'Koromaru Only') {
                setRestrictionFilter('all');
              }
            }}
            className="bg-[#050B18] border border-[#1D3A6E] px-3 py-2 text-xs sm:text-sm text-white focus:border-[#00D8FF]"
          >
            <option value="all">All Slots</option>
            {SLOTS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          {/* Member Filter */}
          <select
            aria-label="Filter by eligible member"
            value={memberFilter}
            onChange={(e) => setMemberFilter(e.target.value as MemberId | 'all')}
            className="bg-[#050B18] border border-[#1D3A6E] px-3 py-2 text-xs sm:text-sm text-white focus:border-[#00D8FF]"
          >
            <option value="all">All Members</option>
            {state.members.map((m) => (
              <option key={m.id} value={m.id}>
                Eligible: {m.name}
              </option>
            ))}
          </select>

          {/* Restriction Filter */}
          <select
            aria-label="Filter by gear restriction"
            value={
              slotFilter === 'Footwear' && restrictionFilter === 'Koromaru Only'
                ? 'all'
                : restrictionFilter
            }
            onChange={(e) =>
              setRestrictionFilter(e.target.value as RestrictionTag | 'all')
            }
            className="bg-[#050B18] border border-[#1D3A6E] px-3 py-2 text-xs sm:text-sm text-white focus:border-[#00D8FF]"
          >
            <option value="all">All Restrictions</option>
            {RESTRICTIONS.filter(
              (r) => !(slotFilter === 'Footwear' && r === 'Koromaru Only')
            ).map((r) => (
              <option key={r} value={r}>
                {r === 'All' ? 'Unrestricted (All Members)' : r}
              </option>
            ))}
          </select>

          {/* Sort Order */}
          <select
            aria-label="Sort gear catalog"
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            className="bg-[#050B18] border border-[#1D3A6E] px-3 py-2 text-xs sm:text-sm text-white focus:border-[#00D8FF]"
          >
            <option value="stat-desc">Sort: Primary Stat</option>
            {compareMember && (
              <option value="delta-desc">Sort: Delta vs {compareMember.name}</option>
            )}
            <option value="name">Sort: Name (A–Z)</option>
            {activeShop === 'Tatsumi Police Station' && (
              <option value="price-asc">Sort: Price (Low–High)</option>
            )}
          </select>
        </div>

        {/* Secondary Contextual Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#152B54]">
          <div className="flex flex-wrap items-center gap-3">
            {activeShop === 'Mayoido Antiques' && (
              <>
                <select
                  aria-label="Filter by base model"
                  value={baseModelFilter}
                  onChange={(e) => setBaseModelFilter(e.target.value)}
                  className="bg-[#050B18] border border-[#1D3A6E] px-2.5 py-1.5 text-xs text-white focus:border-[#00D8FF]"
                >
                  <option value="all">All Base Models</option>
                  {baseModels.map((bm) => (
                    <option key={bm.id} value={bm.id}>
                      Base: {bm.name} ({baseModelMatchCounts.get(bm.id) ?? 0})
                    </option>
                  ))}
                </select>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#F8FAFC] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={craftableOnly}
                    onChange={(e) => setCraftableOnly(e.target.checked)}
                    className="w-4 h-4 accent-[#00D8FF]"
                  />
                  <span>Craftable now (Free stock)</span>
                </label>
              </>
            )}

            {activeShop === 'Tatsumi Police Station' && (
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#F8FAFC] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={affordableOnly}
                  onChange={(e) => setAffordableOnly(e.target.checked)}
                  className="w-4 h-4 accent-[#00D8FF]"
                />
                <span>Affordable now ({formatYen(state.yen)})</span>
              </label>
            )}
          </div>

          <div className="flex items-center gap-3 text-xs text-[#8FB3D9]">
            <span className="font-mono tabular-nums">
              Showing <strong className="text-white">{filteredGear.length}</strong> items
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 text-[#00D8FF] hover:text-white font-semibold transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset filters
              </button>
            )}
          </div>
        </div>

        {/* Active Filter Tags */}
        {activeFilterChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#152B54]">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B8FBC]">
              Active:
            </span>
            {activeFilterChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.onClear}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold bg-[#0B1C3A] border border-[#234A8C] text-[#DCEBFF] hover:border-[#00D8FF] hover:text-white transition-colors"
              >
                <span>{chip.label}</span>
                <X className="w-3 h-3 text-[#00D8FF]" aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Catalog Table */}
      <section aria-label="Gear catalog results">
        {filteredGear.length === 0 ? (
          <div className="bg-[#09152B] border border-dashed border-[#1E3D75] px-6 py-12 text-center space-y-3">
            <SlidersHorizontal className="w-8 h-8 text-[#29B6F6] mx-auto opacity-80" />
            <h2 className="font-display text-xl font-bold uppercase text-white">
              No matching gear in {activeShop}
            </h2>
            {baseModelOnlyMatchesCount > 0 &&
            selectedBaseModelName &&
            conflictingChipsForBaseModel.length > 0 ? (
              <p className="text-sm text-[#DCEBFF] max-w-lg mx-auto">
                <strong className="text-[#00D8FF]">
                  {baseModelOnlyMatchesCount}{' '}
                  {baseModelOnlyMatchesCount === 1 ? 'item uses' : 'items use'}{' '}
                  {selectedBaseModelName}
                </strong>
                , but{' '}
                {baseModelOnlyMatchesCount === 1 ? 'it is' : 'they are'} hidden by:{' '}
                <span className="text-[#F59E0B] font-semibold">
                  {conflictingChipsForBaseModel.map((c) => c.label).join(', ')}
                </span>
                .
              </p>
            ) : (
              <p className="text-sm text-[#8FB3D9] max-w-md mx-auto">
                Try widening your search filters or add a new equipment entry directly to this catalog.
              </p>
            )}
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {baseModelOnlyMatchesCount > 0 &&
                selectedBaseModelName &&
                conflictingChipsForBaseModel.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSlotFilter('all');
                      setMemberFilter('all');
                      setRestrictionFilter('all');
                      setCraftableOnly(false);
                      onClearInitialFilters?.();
                    }}
                    className="px-4 py-2 text-xs font-bold uppercase tracking-wider bg-[#15429E] border border-[#00D8FF] text-white hover:bg-[#1E56C6] transition-colors"
                  >
                    Show {selectedBaseModelName} Gear ({baseModelOnlyMatchesCount})
                  </button>
                )}
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-4 py-2 text-xs font-bold uppercase tracking-wider border border-[#244A8E] text-white hover:border-[#00D8FF] transition-colors"
                >
                  Clear Filters
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenAddGear(activeShop)}
                className="px-4 py-2 text-xs font-bold uppercase tracking-wider bg-[#00D8FF] text-[#050B18] hover:bg-[#5BE6FF] transition-colors"
              >
                Add Gear
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-[#09152B] border border-[#183160] overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead>
                <tr className="border-b border-[#1A3564] bg-[#071124] text-[11px] font-bold uppercase tracking-[0.14em] text-[#8FB3D9] whitespace-nowrap">
                  <th className="py-3 px-4">Gear &amp; Effect</th>
                  <th className="py-3 px-3">Slot &amp; Users</th>
                  <th className="py-3 px-3 text-right">Stats</th>
                  {compareMember && (
                    <th className="py-3 px-3 text-right">
                      vs {compareMember.name}
                    </th>
                  )}
                  <th className="py-3 px-3">
                    {activeShop === 'Mayoido Antiques'
                      ? 'Recipe / Stock'
                      : activeShop === 'Tatsumi Police Station'
                        ? 'Price'
                        : 'Status'}
                  </th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#142A52] text-sm">
                {filteredGear.map((gear) => {
                  const cmp = compareMember
                    ? compareGearForMember(state, gear, compareMember)
                    : null;
                  const cleanEffect = normalizeEffect(gear.effect);
                  const reqs = getGearMaterialRequirements(gear);
                  const fitsFree =
                    gear.source === 'Mayoido Antiques'
                      ? canGearFitInFreeStock(state, gear, solver)
                      : false;
                  const affordable =
                    gear.source === 'Tatsumi Police Station'
                      ? isPoliceGearAffordable(gear, state.yen)
                      : false;

                  // Gather active plan statuses on this gear for quick visibility
                  const planSummary = state.members
                    .map((m) => ({
                      name: m.name,
                      status: getPlanStatus(state, gear.id, m.id),
                    }))
                    .filter((x) => x.status === 'Craft' || x.status === 'Maybe');

                  const isReserved = state.reservedGearIds.includes(gear.id);

                  return (
                    <tr
                      key={gear.id}
                      className="hover:bg-[#0E2040] transition-colors"
                    >
                      {/* Gear Name & Effect */}
                      <td className="py-3 px-4 align-top">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onInspectGear(gear.id)}
                            className="font-semibold text-white hover:text-[#00D8FF] text-left transition-colors"
                          >
                            {gear.name}
                          </button>
                          {gear.owned && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#10B981]">
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              Owned
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs text-[#8FB3D9]">
                          {cleanEffect ?? 'No passive effect'}
                        </div>
                        {planSummary.length > 0 && (
                          <div className="mt-1 text-[11px] text-[#A8C6E8]">
                            {planSummary.map((p, idx) => (
                              <React.Fragment key={`${p.name}-${p.status}`}>
                                {idx > 0 && (
                                  <span className="mx-1.5 text-[#3B5F99]" aria-hidden="true">
                                    ·
                                  </span>
                                )}
                                <span
                                  className={
                                    p.status === 'Craft'
                                      ? 'text-[#00D8FF] font-semibold'
                                      : 'text-[#F59E0B] font-semibold'
                                  }
                                >
                                  {p.status}: {p.name}
                                </span>
                              </React.Fragment>
                            ))}
                            {isReserved && (
                              <span className="ml-2 text-[#10B981] font-semibold">
                                (Reserved)
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Slot & Eligibility */}
                      <td className="py-3 px-3 align-top">
                        <div className="text-xs font-bold uppercase tracking-wider text-[#29B6F6]">
                          {gear.slot}
                        </div>
                        <div className="text-xs text-[#8FB3D9] mt-0.5">
                          {getEligibilityLabel(gear, state)}
                        </div>
                      </td>

                      {/* Stats */}
                      <td className="py-3 px-3 align-top text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        {gear.slot === 'Weapon' && (
                          <div>
                            <div className="text-white font-bold">
                              ATK {gear.atk ?? '—'}
                            </div>
                            <div className="text-[#8FB3D9]">
                              ACC {gear.acc ?? '—'}
                            </div>
                          </div>
                        )}
                        {gear.slot === 'Armor' && (
                          <div className="text-white font-bold">
                            DEF {gear.def ?? '—'}
                          </div>
                        )}
                        {gear.slot === 'Footwear' && (
                          <div className="text-white font-bold">
                            EV {gear.ev ?? '—'}
                          </div>
                        )}
                        {gear.slot === 'Accessory' && (
                          <span className="text-[#6B8FBC]">Effect only</span>
                        )}
                      </td>

                      {/* Live Compare Delta Column */}
                      {compareMember && (
                        <td className="py-3 px-3 align-top text-right font-mono text-xs tabular-nums whitespace-nowrap">
                          {!cmp ? (
                            <span className="text-[#4F6D99]">Ineligible</span>
                          ) : cmp.isEquipped ? (
                            <span className="font-bold text-[#00D8FF]">Equipped</span>
                          ) : (
                            <div className="space-y-0.5">
                              {gear.slot === 'Weapon' && (
                                <>
                                  <DeltaText value={cmp.atkDelta} label="ATK" />
                                  <DeltaText value={cmp.accDelta} label="ACC" subtle />
                                </>
                              )}
                              {gear.slot === 'Armor' && (
                                <DeltaText value={cmp.defDelta} label="DEF" />
                              )}
                              {gear.slot === 'Footwear' && (
                                <DeltaText value={cmp.evDelta} label="EV" />
                              )}
                              {gear.slot === 'Accessory' && (
                                <span className="text-[#8FB3D9] font-sans text-[11px]">
                                  {cmp.candidateEffect ? 'Passive swap' : 'No effect'}
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                      )}

                      {/* Source-Specific Stock / Price Column */}
                      <td className="py-3 px-3 align-top text-xs">
                        {activeShop === 'Mayoido Antiques' && (
                          <div>
                            <div
                              className={`font-semibold ${
                                isReserved
                                  ? 'text-[#00D8FF]'
                                  : fitsFree
                                    ? 'text-[#10B981]'
                                    : 'text-[#F43F5E]'
                              }`}
                            >
                              {isReserved
                                ? 'Reserved in Stock'
                                : fitsFree
                                  ? 'Fits Free Stock'
                                  : 'Needs Stock'}
                            </div>
                            <div className="mt-0.5 text-[11px] text-[#8FB3D9] font-mono tabular-nums">
                              {reqs.length === 0
                                ? 'No recipe set'
                                : reqs
                                    .map((req) => {
                                      const resName =
                                        resourceNameById.get(req.resourceId) ?? 'Unknown';
                                      const acct =
                                        solver.accountingByResourceId[req.resourceId];
                                      return `${resName} (${acct?.free ?? 0}/${req.quantity})`;
                                    })
                                    .join(' · ')}
                            </div>
                          </div>
                        )}

                        {activeShop === 'Tatsumi Police Station' && (
                          <div>
                            <div className="font-mono font-bold tabular-nums text-white">
                              {formatYen(gear.priceYen)}
                            </div>
                            <div
                              className={`text-[11px] font-semibold mt-0.5 ${
                                affordable ? 'text-[#10B981]' : 'text-[#F43F5E]'
                              }`}
                            >
                              {affordable ? 'Affordable now' : 'Over Yen budget'}
                            </div>
                          </div>
                        )}

                        {activeShop === 'Equipped Baseline' && (
                          <div className="text-[#8FB3D9]">
                            {state.members
                              .filter((m) =>
                                Object.values(m.equipped).includes(gear.id)
                              )
                              .map((m) => m.name)
                              .join(', ') || 'In storage'}
                          </div>
                        )}
                      </td>

                      {/* Inspect Trigger */}
                      <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onInspectGear(gear.id)}
                          aria-label={`Inspect ${gear.name}`}
                          className="px-3 py-1.5 text-xs font-bold uppercase tracking-wider border border-[#234A8C] text-[#F8FAFC] hover:border-[#00D8FF] hover:text-[#00D8FF] hover:bg-[#122850] transition-colors"
                        >
                          Inspect
                        </button>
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

function DeltaText({
  value,
  label,
  subtle = false,
}: {
  value: number | null;
  label: string;
  subtle?: boolean;
}) {
  if (value === null) return null;
  if (value === 0) {
    return (
      <div className="text-[#6B8FBC]">
        ±0 {label}
      </div>
    );
  }
  const positive = value > 0;
  return (
    <div
      className={`${subtle ? 'text-[11px]' : 'font-bold'} ${
        positive ? 'text-[#10B981]' : 'text-[#F43F5E]'
      }`}
    >
      {positive ? `▲ +${value}` : `▼ ${value}`} {label}
    </div>
  );
}
