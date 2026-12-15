import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BookmarkCheck,
  BookmarkPlus,
  CheckCircle2,
  Hammer,
  Package,
  Trash2,
  X,
} from 'lucide-react';
import {
  compareGearForMember,
  formatYen,
  normalizeEffect,
} from '../domain/plannerLogic';
import {
  CraftabilitySolverResult,
  EquipSlot,
  GearSource,
  MemberId,
  PlannerState,
} from '../domain/types';

interface TacticsViewProps {
  state: PlannerState;
  solver: CraftabilitySolverResult;
  onInspectGear: (gearId: string) => void;
  onToggleReserve: (gearId: string) => void;
  onMarkCraftedAndOwned: (
    gearId: string,
    targetMemberId: MemberId,
    equipNow: boolean
  ) => boolean;
  onPromoteMaybeToCraft: (gearId: string, memberIds: MemberId[]) => void;
  onRemoveMaybe: (gearId: string, memberIds: MemberId[]) => void;
  onJumpToStock: (resourceId: string) => void;
  onJumpToArmory: () => void;
}

type ReadinessFilter = 'all' | 'fits-alone' | 'reserved' | 'needs-stock';

const SLOTS: EquipSlot[] = ['Weapon', 'Armor', 'Footwear', 'Accessory'];
const SHOPS: GearSource[] = ['Mayoido Antiques', 'Tatsumi Police Station'];

export const TacticsView: React.FC<TacticsViewProps> = ({
  state,
  solver,
  onInspectGear,
  onToggleReserve,
  onMarkCraftedAndOwned,
  onPromoteMaybeToCraft,
  onRemoveMaybe,
  onJumpToStock,
  onJumpToArmory,
}) => {
  const [shopFilter, setShopFilter] = useState<GearSource | 'all'>('all');
  const [slotFilter, setSlotFilter] = useState<EquipSlot | 'all'>('all');
  const [memberFilter, setMemberFilter] = useState<MemberId | 'all'>('all');
  const [readinessFilter, setReadinessFilter] = useState<ReadinessFilter>('all');
  const [activeResourceChipId, setActiveResourceChipId] = useState<string | null>(null);

  // Per-card craft completion UI state: selected member & equip toggle
  const [selectedTargetByGear, setSelectedTargetByGear] = useState<
    Record<string, MemberId>
  >({});
  const [equipToggleByGear, setEquipToggleByGear] = useState<
    Record<string, boolean>
  >({});

  const resourceById = useMemo(
    () => new Map(state.resources.map((r) => [r.id, r])),
    [state.resources]
  );

  const memberById = useMemo(
    () => new Map(state.members.map((m) => [m.id, m])),
    [state.members]
  );

  const bottleneckSet = useMemo(
    () => new Set(solver.bottleneckResourceIds),
    [solver.bottleneckResourceIds]
  );

  const filteredCandidates = useMemo(() => {
    return solver.craftCandidates.filter((cand) => {
      if (shopFilter !== 'all' && cand.gear.source !== shopFilter) return false;
      if (slotFilter !== 'all' && cand.gear.slot !== slotFilter) return false;
      if (memberFilter !== 'all' && !cand.memberIds.includes(memberFilter)) {
        return false;
      }
      if (readinessFilter === 'reserved' && !cand.isReserved) return false;
      if (readinessFilter === 'fits-alone' && (cand.isReserved || !cand.fitsAlone)) {
        return false;
      }
      if (readinessFilter === 'needs-stock' && (cand.isReserved || cand.fitsAlone)) {
        return false;
      }
      if (
        activeResourceChipId &&
        !cand.requirements.some((r) => r.resourceId === activeResourceChipId)
      ) {
        return false;
      }
      return true;
    });
  }, [
    solver.craftCandidates,
    shopFilter,
    slotFilter,
    memberFilter,
    readinessFilter,
    activeResourceChipId,
  ]);

  const unreservedFitsCount = solver.craftCandidates.filter(
    (c) => !c.isReserved && c.fitsAlone
  ).length;
  const hasContention = solver.maxAdditionalCraftable < unreservedFitsCount;

  const activeChipResource = activeResourceChipId
    ? resourceById.get(activeResourceChipId) ?? null
    : null;

  return (
    <div className="space-y-6 p3r-reveal">
      {/* Hero Summary & Exact Solver Banner */}
      <section
        aria-label="Crafting Readiness Summary"
        className="p3r-water-hero p3r-clip-corner border border-[#1B3A70] px-5 py-5 sm:px-6 space-y-5"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="font-display text-xs font-bold tracking-[0.2em] uppercase text-[#00D8FF]">
              03 // UPGRADE PLAN &amp; BOTTLENECK SOLVER
            </p>
            <h1 className="mt-1 font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-tight text-white">
              <span className="font-mono tabular-nums text-[#00D8FF]">
                {solver.totalFitCount}
              </span>{' '}
              of{' '}
              <span className="font-mono tabular-nums">
                {solver.totalCraftCandidates}
              </span>{' '}
              Craft candidates fit current materials
            </h1>
            <p className="mt-1 text-sm text-[#8FB3D9]">
              Exact simultaneous solver over Free stock. Reserve priority recipes explicitly so scarce materials are never assigned behind your back.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 border-t border-[#1A3564] pt-3 lg:border-t-0 lg:pt-0">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8FB3D9]">
                Reserved
              </div>
              <div className="font-mono text-2xl font-bold tabular-nums text-[#00D8FF]">
                {solver.reservedCount}
              </div>
            </div>
            <div className="h-8 w-px bg-[#1B3A70]" aria-hidden="true" />
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8FB3D9]">
                Max Additional
              </div>
              <div className="font-mono text-2xl font-bold tabular-nums text-[#10B981]">
                +{solver.maxAdditionalCraftable}
              </div>
            </div>
            <div className="h-8 w-px bg-[#1B3A70]" aria-hidden="true" />
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8FB3D9]">
                Maybe Queue
              </div>
              <div className="font-mono text-2xl font-bold tabular-nums text-[#F59E0B]">
                {solver.maybeCandidates.length}
              </div>
            </div>
          </div>
        </div>

        {/* Contention Callout */}
        {hasContention && (
          <div className="flex items-start gap-2.5 bg-[#F59E0B]/10 border border-[#F59E0B]/45 px-4 py-2.5 text-xs text-[#FDE68A]">
            <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong>Material contention detected:</strong>{' '}
              {unreservedFitsCount} unreserved recipes fit individually, but shared scarce materials limit simultaneous crafting to at most{' '}
              <strong className="font-mono tabular-nums">{solver.maxAdditionalCraftable}</strong>.
              Use <strong>Reserve</strong> on the upgrades you want to lock in first.
            </span>
          </div>
        )}

        {/* Clickable Material Shortage Chips */}
        <div className="border-t border-[#1A3564] pt-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#8FB3D9]">
              Material Shortages ({solver.shortageChips.length})
            </span>
            {activeResourceChipId && (
              <button
                type="button"
                onClick={() => setActiveResourceChipId(null)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#00D8FF] hover:text-white transition-colors"
              >
                <X className="w-3.5 h-3.5" />
                Clear shortage filter
              </button>
            )}
          </div>

          {solver.shortageChips.length === 0 ? (
            <p className="text-xs text-[#10B981] font-medium">
              No global shortages across active Craft candidates.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {solver.shortageChips.map((chip) => {
                const isActive = activeResourceChipId === chip.resource.id;
                return (
                  <button
                    key={chip.resource.id}
                    type="button"
                    onClick={() =>
                      setActiveResourceChipId(isActive ? null : chip.resource.id)
                    }
                    aria-pressed={isActive}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold border transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[#F43F5E] border-[#F43F5E] text-white'
                        : 'bg-[#081327] border-[#F43F5E]/50 text-[#FDA4AF] hover:border-[#F43F5E] hover:text-white'
                    }`}
                  >
                    <span>{chip.resource.name}</span>
                    <span className="font-mono font-bold tabular-nums">
                      -{chip.short}
                    </span>
                    <span className="font-mono text-[11px] opacity-80 tabular-nums">
                      ({chip.owned}/{chip.planNeed})
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Main Two-Column Tactics Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.65fr)_minmax(320px,1fr)] gap-6 items-start">
        {/* LEFT COLUMN: CRAFT CANDIDATES */}
        <section aria-label="Craft Candidates" className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-white">
                Craft Candidates ({filteredCandidates.length})
              </h2>
              {activeChipResource && (
                <div className="mt-1 flex items-center gap-2 text-xs text-[#FDA4AF]">
                  <span>
                    Filtered by scarce material: <strong>{activeChipResource.name}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => onJumpToStock(activeChipResource.id)}
                    className="inline-flex items-center gap-1 text-[#00D8FF] hover:text-white font-semibold"
                  >
                    <span>Adjust in Stock</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Craft Candidate Filter Bar */}
          <div className="bg-[#09152B] border border-[#183160] p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <select
              aria-label="Filter craft candidates by shop"
              value={shopFilter}
              onChange={(e) => setShopFilter(e.target.value as GearSource | 'all')}
              className="bg-[#050B18] border border-[#1D3A6E] px-2.5 py-1.5 text-xs text-white focus:border-[#00D8FF]"
            >
              <option value="all">All Shops</option>
              {SHOPS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter craft candidates by slot"
              value={slotFilter}
              onChange={(e) => setSlotFilter(e.target.value as EquipSlot | 'all')}
              className="bg-[#050B18] border border-[#1D3A6E] px-2.5 py-1.5 text-xs text-white focus:border-[#00D8FF]"
            >
              <option value="all">All Slots</option>
              {SLOTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter craft candidates by member"
              value={memberFilter}
              onChange={(e) => setMemberFilter(e.target.value as MemberId | 'all')}
              className="bg-[#050B18] border border-[#1D3A6E] px-2.5 py-1.5 text-xs text-white focus:border-[#00D8FF]"
            >
              <option value="all">All Members</option>
              {state.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter craft candidates by readiness"
              value={readinessFilter}
              onChange={(e) =>
                setReadinessFilter(e.target.value as ReadinessFilter)
              }
              className="bg-[#050B18] border border-[#1D3A6E] px-2.5 py-1.5 text-xs text-white focus:border-[#00D8FF]"
            >
              <option value="all">All Readiness</option>
              <option value="reserved">Reserved</option>
              <option value="fits-alone">Fits Alone</option>
              <option value="needs-stock">Needs Stock</option>
            </select>
          </div>

          {filteredCandidates.length === 0 ? (
            <div className="bg-[#09152B] border border-dashed border-[#1E3D75] p-8 text-center space-y-3">
              <Hammer className="w-7 h-7 text-[#29B6F6] mx-auto opacity-80" />
              <h3 className="font-display text-xl font-bold uppercase text-white">
                No matching Craft candidates
              </h3>
              <p className="text-xs text-[#8FB3D9] max-w-md mx-auto">
                {solver.totalCraftCandidates === 0
                  ? 'Mark equipment as Craft inside the Armory drawer or promote items from Maybe Later.'
                  : 'Clear one or more filters to view all active Craft candidates.'}
              </p>
              <button
                type="button"
                onClick={
                  solver.totalCraftCandidates === 0
                    ? onJumpToArmory
                    : () => {
                        setShopFilter('all');
                        setSlotFilter('all');
                        setMemberFilter('all');
                        setReadinessFilter('all');
                        setActiveResourceChipId(null);
                      }
                }
                className="px-4 py-2 text-xs font-bold uppercase tracking-wider bg-[#00D8FF] text-[#050B18] hover:bg-[#5BE6FF] transition-colors"
              >
                {solver.totalCraftCandidates === 0 ? 'Browse Armory' : 'Reset Filters'}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredCandidates.map((cand) => {
                const gear = cand.gear;
                const defaultTarget = cand.memberIds[0] ?? 'mc';
                const targetMemberId =
                  selectedTargetByGear[gear.id] &&
                  cand.memberIds.includes(selectedTargetByGear[gear.id])
                    ? selectedTargetByGear[gear.id]
                    : defaultTarget;
                const targetMember = memberById.get(targetMemberId);
                const equipNow = equipToggleByGear[gear.id] ?? true;
                const cmp = targetMember
                  ? compareGearForMember(state, gear, targetMember)
                  : null;
                const cleanEffect = normalizeEffect(gear.effect);

                const readinessLabel = cand.isReserved
                  ? 'Reserved'
                  : cand.fitsAlone
                    ? 'Fits Alone'
                    : 'Needs Stock';

                const readinessTone = cand.isReserved
                  ? 'text-[#00D8FF]'
                  : cand.fitsAlone
                    ? 'text-[#10B981]'
                    : 'text-[#F43F5E]';

                return (
                  <article
                    key={gear.id}
                    aria-label={`Craft candidate ${gear.name}`}
                    className={`bg-[#09152B] border p-4 space-y-3.5 transition-colors ${
                      cand.isReserved
                        ? 'border-[#00D8FF]'
                        : 'border-[#1A3564] hover:border-[#29B6F6]/70'
                    }`}
                  >
                    {/* Top Row: Title + Readiness + Reserve Button */}
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className={`font-bold uppercase tracking-wider ${readinessTone}`}>
                            {readinessLabel}
                          </span>
                          <span className="text-[#3B5F99]" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-[#8FB3D9]">{gear.slot}</span>
                          <span className="text-[#3B5F99]" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-[#8FB3D9]">{gear.source}</span>
                        </div>

                        <div className="mt-1 flex flex-wrap items-baseline gap-2.5">
                          <button
                            type="button"
                            onClick={() => onInspectGear(gear.id)}
                            className="font-display text-2xl font-extrabold uppercase tracking-wide text-white hover:text-[#00D8FF] transition-colors text-left"
                          >
                            {gear.name}
                          </button>
                          {cmp && (
                            <span className="font-mono text-xs tabular-nums text-[#8FB3D9]">
                              vs {cmp.memberName}:{' '}
                              {gear.slot === 'Weapon' && cmp.atkDelta !== null && (
                                <strong
                                  className={
                                    cmp.atkDelta >= 0 ? 'text-[#10B981]' : 'text-[#F43F5E]'
                                  }
                                >
                                  {cmp.atkDelta >= 0 ? `▲ +${cmp.atkDelta}` : `▼ ${cmp.atkDelta}`} ATK
                                </strong>
                              )}
                              {gear.slot === 'Armor' && cmp.defDelta !== null && (
                                <strong
                                  className={
                                    cmp.defDelta >= 0 ? 'text-[#10B981]' : 'text-[#F43F5E]'
                                  }
                                >
                                  {cmp.defDelta >= 0 ? `▲ +${cmp.defDelta}` : `▼ ${cmp.defDelta}`} DEF
                                </strong>
                              )}
                              {gear.slot === 'Footwear' && cmp.evDelta !== null && (
                                <strong
                                  className={
                                    cmp.evDelta >= 0 ? 'text-[#10B981]' : 'text-[#F43F5E]'
                                  }
                                >
                                  {cmp.evDelta >= 0 ? `▲ +${cmp.evDelta}` : `▼ ${cmp.evDelta}`} EV
                                </strong>
                              )}
                            </span>
                          )}
                        </div>

                        <div className="mt-0.5 text-xs text-[#8FB3D9]">
                          <span>
                            Planned for:{' '}
                            <strong className="text-white">
                              {cand.memberIds
                                .map((id) => memberById.get(id)?.name ?? id)
                                .join(', ')}
                            </strong>
                          </span>
                          {cleanEffect && (
                            <>
                              <span className="mx-1.5 text-[#3B5F99]" aria-hidden="true">
                                ·
                              </span>
                              <span>{cleanEffect}</span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Reserve / Release Action */}
                      {gear.source === 'Mayoido Antiques' && (
                        <button
                          type="button"
                          onClick={() => onToggleReserve(gear.id)}
                          disabled={!cand.isReserved && !cand.fitsAlone}
                          aria-label={
                            cand.isReserved
                              ? `Release reservation for ${gear.name}`
                              : `Reserve materials for ${gear.name}`
                          }
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold uppercase tracking-wider border transition-colors whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${
                            cand.isReserved
                              ? 'bg-[#00D8FF]/15 border-[#00D8FF] text-[#00D8FF] hover:bg-[#00D8FF]/25'
                              : 'bg-[#0C1C38] border-[#244A8E] text-white hover:border-[#00D8FF]'
                          }`}
                        >
                          {cand.isReserved ? (
                            <>
                              <BookmarkCheck className="w-3.5 h-3.5" />
                              Release
                            </>
                          ) : (
                            <>
                              <BookmarkPlus className="w-3.5 h-3.5" />
                              Reserve
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    {/* Recipe Requirements Breakdown */}
                    {gear.source === 'Mayoido Antiques' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 bg-[#060E1F] border border-[#152B54] p-2.5">
                        {cand.requirements.map((req) => {
                          const res = resourceById.get(req.resourceId);
                          const acct = solver.accountingByResourceId[req.resourceId];
                          const free = acct?.free ?? 0;
                          const owned = acct?.owned ?? 0;
                          const available = cand.isReserved
                            ? Math.min(owned, free + req.quantity)
                            : free;
                          const ok = available >= req.quantity;
                          const scarce = bottleneckSet.has(req.resourceId);

                          return (
                            <div
                              key={req.resourceId}
                              className="flex items-center justify-between gap-2 px-2 py-1 text-xs"
                            >
                              <button
                                type="button"
                                onClick={() => onJumpToStock(req.resourceId)}
                                className="text-left text-[#DCEBFF] hover:text-[#00D8FF] truncate transition-colors"
                              >
                                {res?.name ?? req.resourceId}
                                {scarce && (
                                  <span className="ml-1.5 text-[10px] font-bold uppercase text-[#F59E0B]">
                                    Scarce
                                  </span>
                                )}
                              </button>
                              <span
                                className={`font-mono font-semibold tabular-nums shrink-0 ${
                                  ok ? 'text-[#10B981]' : 'text-[#F43F5E]'
                                }`}
                              >
                                {available}/{req.quantity}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {gear.source === 'Tatsumi Police Station' && (
                      <div className="flex items-center justify-between bg-[#060E1F] border border-[#152B54] px-3 py-2 text-xs">
                        <span className="text-[#8FB3D9]">Police Station Price</span>
                        <span
                          className={`font-mono font-bold tabular-nums ${
                            cand.canCraftNow ? 'text-[#10B981]' : 'text-[#F43F5E]'
                          }`}
                        >
                          {formatYen(gear.priceYen)}
                        </span>
                      </div>
                    )}

                    {/* Atomic Craft Completion Controls */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-[#152B54]">
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-1.5">
                          <label
                            htmlFor={`craft-member-${gear.id}`}
                            className="text-[11px] font-semibold uppercase tracking-wider text-[#8FB3D9]"
                          >
                            For
                          </label>
                          <select
                            id={`craft-member-${gear.id}`}
                            aria-label={`Target member for ${gear.name}`}
                            value={targetMemberId}
                            onChange={(e) =>
                              setSelectedTargetByGear((prev) => ({
                                ...prev,
                                [gear.id]: e.target.value as MemberId,
                              }))
                            }
                            className="bg-[#050B18] border border-[#234A8C] px-2 py-1 text-xs font-semibold text-white focus:border-[#00D8FF]"
                          >
                            {cand.memberIds.map((mId) => (
                              <option key={mId} value={mId}>
                                {memberById.get(mId)?.name ?? mId}
                              </option>
                            ))}
                          </select>
                        </div>

                        <label className="inline-flex items-center gap-1.5 text-xs text-[#DCEBFF] cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={equipNow}
                            onChange={(e) =>
                              setEquipToggleByGear((prev) => ({
                                ...prev,
                                [gear.id]: e.target.checked,
                              }))
                            }
                            className="accent-[#00D8FF]"
                          />
                          <span>Equip at the same time</span>
                        </label>
                      </div>

                      <button
                        type="button"
                        disabled={!cand.canCraftNow}
                        onClick={() =>
                          onMarkCraftedAndOwned(gear.id, targetMemberId, equipNow)
                        }
                        aria-label={`Mark ${gear.name} crafted and owned`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold uppercase tracking-wider bg-[#10B981] text-[#050B18] hover:bg-[#34D399] disabled:bg-[#17305C] disabled:text-[#5B7BA8] disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          {gear.source === 'Tatsumi Police Station'
                            ? 'Buy & Mark Owned'
                            : 'Mark Crafted & Owned'}
                        </span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* RIGHT COLUMN: MAYBE LATER */}
        <section aria-label="Maybe Later Alternatives" className="space-y-4">
          <div>
            <h2 className="font-display text-2xl font-extrabold uppercase tracking-wide text-white">
              Maybe Later ({solver.maybeCandidates.length})
            </h2>
            <p className="text-xs text-[#8FB3D9] mt-0.5">
              Tracked separately — materials are not counted until promoted to Craft.
            </p>
          </div>

          {solver.maybeCandidates.length === 0 ? (
            <div className="bg-[#09152B] border border-dashed border-[#1E3D75] p-6 text-center space-y-2">
              <Package className="w-6 h-6 text-[#F59E0B] mx-auto opacity-80" />
              <p className="text-xs text-[#8FB3D9]">
                No alternative upgrades in Maybe Later. Set any item&apos;s plan status to <strong>Maybe</strong> in the Armory drawer.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {solver.maybeCandidates.map(({ gear, memberIds }) => {
                const cleanEffect = normalizeEffect(gear.effect);
                return (
                  <article
                    key={gear.id}
                    aria-label={`Maybe candidate ${gear.name}`}
                    className="bg-[#09152B] border border-[#1A3564] hover:border-[#F59E0B]/60 p-4 space-y-3 transition-colors"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold uppercase tracking-wider text-[#F59E0B]">
                          Maybe · {gear.slot}
                        </span>
                        <span className="font-mono text-xs tabular-nums text-white">
                          {gear.slot === 'Weapon' && `ATK ${gear.atk ?? '—'}`}
                          {gear.slot === 'Armor' && `DEF ${gear.def ?? '—'}`}
                          {gear.slot === 'Footwear' && `EV ${gear.ev ?? '—'}`}
                          {gear.slot === 'Accessory' && 'Accessory'}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onInspectGear(gear.id)}
                        className="mt-1 font-display text-xl font-extrabold uppercase tracking-wide text-white hover:text-[#00D8FF] transition-colors text-left"
                      >
                        {gear.name}
                      </button>

                      <div className="mt-0.5 text-xs text-[#8FB3D9]">
                        <span>
                          Members:{' '}
                          <strong className="text-white">
                            {memberIds
                              .map((id) => memberById.get(id)?.name ?? id)
                              .join(', ')}
                          </strong>
                        </span>
                        {cleanEffect && (
                          <>
                            <span className="mx-1.5 text-[#3B5F99]" aria-hidden="true">
                              ·
                            </span>
                            <span>{cleanEffect}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[#152B54]">
                      <button
                        type="button"
                        onClick={() => onPromoteMaybeToCraft(gear.id, memberIds)}
                        aria-label={`Promote ${gear.name} to Craft`}
                        className="px-3 py-1.5 text-xs font-bold uppercase tracking-wider bg-[#00D8FF] text-[#050B18] hover:bg-[#5BE6FF] transition-colors whitespace-nowrap"
                      >
                        Promote to Craft
                      </button>

                      <button
                        type="button"
                        onClick={() => onRemoveMaybe(gear.id, memberIds)}
                        aria-label={`Remove ${gear.name} from Maybe Later`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#8FB3D9] hover:text-[#FDA4AF] border border-[#1E3B72] hover:border-[#F43F5E] transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
