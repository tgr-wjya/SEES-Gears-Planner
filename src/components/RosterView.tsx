import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  Download,
  Eye,
  Footprints,
  Shield,
  Sparkles,
  Sword,
  X,
} from 'lucide-react';
import {
  compareGearForMember,
  getMemberEquippedGear,
  getMemberTotals,
  isMemberEligibleForGear,
  normalizeEffect,
} from '../domain/plannerLogic';
import {
  CraftabilitySolverResult,
  EquipSlot,
  GearItem,
  MemberId,
  PlannerState,
  SeesMember,
} from '../domain/types';

interface RosterViewProps {
  state: PlannerState;
  solver: CraftabilitySolverResult;
  onUpdateLevel: (memberId: MemberId, level: number) => void;
  onEquipGear: (gearId: string, memberId: MemberId) => void;
  onUnequipSlot: (memberId: MemberId, slot: EquipSlot) => void;
  onInspectGear: (gearId: string) => void;
  onJumpToArmory: (memberId: MemberId, slot: EquipSlot) => void;
  onJumpToTactics: () => void;
  onOpenExportCsv: () => void;
}

const SLOTS: EquipSlot[] = ['Weapon', 'Armor', 'Footwear', 'Accessory'];

function SlotIcon({ slot, className = 'w-3.5 h-3.5' }: { slot: EquipSlot; className?: string }) {
  switch (slot) {
    case 'Weapon':
      return <Sword className={className} aria-hidden="true" />;
    case 'Armor':
      return <Shield className={className} aria-hidden="true" />;
    case 'Footwear':
      return <Footprints className={className} aria-hidden="true" />;
    case 'Accessory':
      return <Sparkles className={className} aria-hidden="true" />;
  }
}

function getSlotStatText(gear: GearItem | null): string {
  if (!gear) return 'Empty';
  if (gear.slot === 'Weapon') {
    return `${gear.atk ?? '—'} ATK · ${gear.acc ?? '—'} ACC`;
  }
  if (gear.slot === 'Armor') {
    return `DEF ${gear.def ?? '—'}`;
  }
  if (gear.slot === 'Footwear') {
    return `EV ${gear.ev ?? '—'}`;
  }
  return normalizeEffect(gear.effect) ?? 'Passive slot';
}

export const RosterView: React.FC<RosterViewProps> = ({
  state,
  solver,
  onUpdateLevel,
  onEquipGear,
  onUnequipSlot,
  onInspectGear,
  onJumpToArmory,
  onJumpToTactics,
  onOpenExportCsv,
}) => {
  const [swapTarget, setSwapTarget] = useState<{
    memberId: MemberId;
    slot: EquipSlot;
  } | null>(null);

  useEffect(() => {
    if (!swapTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSwapTarget(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [swapTarget]);

  const activeSwapMember: SeesMember | null = swapTarget
    ? state.members.find((m) => m.id === swapTarget.memberId) ?? null
    : null;

  const swapCurrentGear =
    activeSwapMember && swapTarget
      ? getMemberEquippedGear(activeSwapMember, swapTarget.slot, state.gear)
      : null;

  const swappableOwnedGear =
    activeSwapMember && swapTarget
      ? state.gear
          .filter(
            (g) =>
              g.owned &&
              g.slot === swapTarget.slot &&
              isMemberEligibleForGear(activeSwapMember, g)
          )
          .sort((a, b) => {
            const statA = a.atk ?? a.def ?? a.ev ?? 0;
            const statB = b.atk ?? b.def ?? b.ev ?? 0;
            return statB - statA;
          })
      : [];

  const avgLevel = Math.round(
    state.members.reduce((sum, m) => sum + m.level, 0) / state.members.length
  );
  const ownedGearCount = state.gear.filter((g) => g.owned).length;

  return (
    <div className="space-y-6 p3r-reveal">
      {/* Compact Tactical Overview Strip */}
      <section
        aria-label="SEES Squad Overview"
        className="p3r-water-hero p3r-clip-corner border border-[#1B3A70] px-5 py-4 sm:px-6 sm:py-5"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="font-display text-xs font-bold tracking-[0.2em] uppercase text-[#00D8FF]">
              01 // SEES LOADOUT OVERVIEW
            </p>
            <h1 className="mt-1 font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-tight text-white">
              Specialized Extracurricular Execution Squad
            </h1>
            <p className="mt-1 text-sm text-[#8FB3D9]">
              Click any equipment slot to swap owned gear immediately, inspect stats, or browse upgrades in Armory.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between lg:flex-col lg:items-end border-t border-[#1A3564] pt-3 lg:border-t-0 lg:pt-0 shrink-0">
            <button
              type="button"
              onClick={onOpenExportCsv}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2 border border-[#244A8E] bg-[#09152B] hover:border-[#00D8FF] text-white font-display text-base font-bold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto lg:self-end"
            >
              <Download className="w-4 h-4 text-[#00D8FF]" aria-hidden="true" />
              <span>Export Roster</span>
            </button>

            <div className="flex items-center gap-5">
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-[#8FB3D9]">
                  Avg Level
                </div>
                <div className="font-mono text-2xl font-bold tabular-nums text-white">
                  LV.{avgLevel}
                </div>
              </div>
              <div className="h-8 w-px bg-[#1B3A70]" aria-hidden="true" />
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-[#8FB3D9]">
                  Owned Gear
                </div>
                <div className="font-mono text-2xl font-bold tabular-nums text-white">
                  {ownedGearCount}
                </div>
              </div>
              <div className="h-8 w-px bg-[#1B3A70]" aria-hidden="true" />
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-[#8FB3D9]">
                  Craft Readiness
                </div>
                <button
                  type="button"
                  onClick={onJumpToTactics}
                  className="group mt-0.5 flex items-center gap-1.5 font-mono text-lg font-bold tabular-nums text-[#00D8FF] hover:text-white transition-colors whitespace-nowrap"
                >
                  <span>
                    {solver.totalFitCount}/{solver.totalCraftCandidates} fit
                  </span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Party Roster Table / Grid */}
      <section aria-label="SEES Party Members" className="space-y-3">
        {/* Desktop Table Header */}
        <div className="hidden xl:grid xl:grid-cols-[172px_repeat(4,minmax(0,1fr))_132px_192px] gap-2.5 px-4 py-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#8FB3D9] border-b border-[#1A3362]">
          <span>Member</span>
          <span>Weapon</span>
          <span>Armor</span>
          <span>Footwear</span>
          <span>Accessory</span>
          <span className="text-right">ATK / DEF / EV</span>
          <span>Active Passives</span>
        </div>

        <div className="space-y-2.5">
          {state.members.map((member) => {
            const totals = getMemberTotals(member, state.gear);
            const isNav = member.id === 'fuuka' || Boolean(member.isNavigator);
            const isKoromaru =
              member.id === 'koromaru' || member.tags.includes('koromaru');

            return (
              <article
                key={member.id}
                aria-label={`${member.name} loadout`}
                className="bg-[#09152B] border border-[#183160] hover:border-[#29B6F6]/60 transition-colors p-4 xl:px-4 xl:py-3"
              >
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-[172px_repeat(4,minmax(0,1fr))_132px_192px] xl:items-center xl:gap-2.5">
                  {/* Member Identity + Inline Level */}
                  <div className="flex items-center justify-between gap-3 xl:justify-start">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-10 h-10 shrink-0 p3r-skew flex items-center justify-center border border-[#244A8E] bg-[#0F2244]"
                        style={{
                          boxShadow: `inset 0 -2px 0 0 ${member.accentColor}`,
                        }}
                        aria-hidden="true"
                      >
                        <span className="p3r-unskew font-display text-base font-extrabold uppercase tracking-tight text-white">
                          {member.name.slice(0, 2)}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-2">
                          <h2 className="font-display text-xl font-extrabold uppercase tracking-wide text-white truncate">
                            {member.name}
                          </h2>
                          <span className="text-[11px] text-[#8FB3D9] truncate">
                            {member.arcana}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5 text-xs text-[#8FB3D9]">
                          <label
                            htmlFor={`level-${member.id}`}
                            className="font-mono text-[11px] uppercase text-[#8FB3D9]"
                          >
                            LV
                          </label>
                          <input
                            id={`level-${member.id}`}
                            type="number"
                            min={1}
                            max={99}
                            value={member.level}
                            onChange={(e) =>
                              onUpdateLevel(member.id, Number(e.target.value))
                            }
                            aria-label={`${member.name} level`}
                            className="w-12 bg-[#050B18] border border-[#1D3A6E] px-1.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-white focus:border-[#00D8FF]"
                          />
                          <span className="text-[11px] text-[#6B8FBC] truncate">
                            {member.weaponType}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Mobile/Tablet Quick Stat Totals */}
                    <div className="flex items-center gap-3 font-mono text-xs tabular-nums xl:hidden">
                      <span className="text-[#8FB3D9]">
                        ATK <strong className="text-white">{totals.atk ?? '—'}</strong>
                      </span>
                      <span className="text-[#8FB3D9]">
                        DEF <strong className="text-white">{totals.def}</strong>
                      </span>
                      <span className="text-[#8FB3D9]">
                        EV <strong className="text-white">{totals.ev ?? '—'}</strong>
                      </span>
                    </div>
                  </div>

                  {/* 4 Equipment Slots */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:contents gap-2">
                    {SLOTS.map((slot) => {
                      const equippedGear = getMemberEquippedGear(member, slot, state.gear);
                      const isBlockedWeapon = isNav && slot === 'Weapon';
                      const isBlockedFootwear = isKoromaru && slot === 'Footwear';

                      if (isBlockedWeapon || isBlockedFootwear) {
                        return (
                          <div
                            key={slot}
                            className="flex flex-col justify-center bg-[#060E1F] border border-dashed border-[#172C54] px-3 py-2 min-h-[54px]"
                          >
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#5B7BA8] xl:hidden">
                              {slot}
                            </span>
                            <span className="text-xs font-medium text-[#5B7BA8]">
                              {isBlockedWeapon
                                ? 'Navigator — No Weapon'
                                : 'No Footwear'}
                            </span>
                          </div>
                        );
                      }

                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => setSwapTarget({ memberId: member.id, slot })}
                          aria-label={`${member.name} ${slot}: ${equippedGear ? equippedGear.name : 'Empty'}. Click to swap or inspect.`}
                          className="group text-left bg-[#0C1C38] hover:bg-[#122850] border border-[#1C3A70] hover:border-[#00D8FF] px-2.5 py-2 min-h-[54px] transition-colors flex flex-col justify-center"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#8FB3D9] xl:hidden">
                              <SlotIcon slot={slot} className="w-3 h-3 text-[#29B6F6]" />
                              {slot}
                            </span>
                            <span className="text-xs font-semibold text-white group-hover:text-[#00D8FF] truncate transition-colors">
                              {equippedGear ? equippedGear.name : '— Empty Slot —'}
                            </span>
                          </div>
                          <span className="mt-0.5 font-mono text-[11px] tabular-nums text-[#8FB3D9] truncate">
                            {getSlotStatText(equippedGear)}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Desktop Computed Totals */}
                  <div className="hidden xl:grid xl:grid-cols-3 gap-1 text-right font-mono tabular-nums">
                    <div>
                      <div className="text-[10px] text-[#6B8FBC]">ATK</div>
                      <div className="text-sm font-bold text-white">
                        {totals.atk ?? '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#6B8FBC]">DEF</div>
                      <div className="text-sm font-bold text-[#29B6F6]">
                        {totals.def}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#6B8FBC]">EV</div>
                      <div className="text-sm font-bold text-[#10B981]">
                        {totals.ev ?? '—'}
                      </div>
                    </div>
                  </div>

                  {/* Passive Effects Summary */}
                  <div className="text-xs text-[#A8C6E8] leading-relaxed border-t border-[#162C56] pt-2 xl:border-t-0 xl:pt-0">
                    {totals.effects.length === 0 ? (
                      <span className="text-[#5B7BA8]">No passive effects</span>
                    ) : (
                      <div className="line-clamp-2" title={totals.effects.map((e) => `${e.slot}: ${e.effect}`).join(' · ')}>
                        {totals.effects.map((e, idx) => (
                          <React.Fragment key={`${e.slot}-${idx}`}>
                            {idx > 0 && (
                              <span className="mx-1.5 text-[#3B5F99]" aria-hidden="true">
                                ·
                              </span>
                            )}
                            <span>{e.effect}</span>
                          </React.Fragment>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Quick-Swap Owned Gear Modal */}
      {swapTarget && activeSwapMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4"
          onClick={() => setSwapTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="quick-swap-title"
            className="w-full max-w-xl bg-[#09152B] border border-[#00D8FF]/70 p3r-clip-corner shadow-2xl p3r-reveal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#1A3564] px-5 py-4 bg-[#0C1D3A]">
              <div>
                <p className="font-display text-xs font-bold uppercase tracking-[0.18em] text-[#00D8FF]">
                  {activeSwapMember.name} · {swapTarget.slot}
                </p>
                <h2
                  id="quick-swap-title"
                  className="mt-0.5 font-display text-2xl font-extrabold uppercase tracking-wide text-white"
                >
                  Swap Owned {swapTarget.slot}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSwapTarget(null)}
                aria-label="Close swap dialog"
                className="p-1.5 text-[#8FB3D9] hover:text-white hover:bg-[#152D58] transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
              {/* Current Equipped Bar */}
              <div className="flex items-center justify-between gap-3 bg-[#050B18] border border-[#1B3A70] px-4 py-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8FB3D9]">
                    Currently Equipped
                  </div>
                  <div className="font-semibold text-white truncate">
                    {swapCurrentGear ? swapCurrentGear.name : 'Empty Slot'}
                  </div>
                  {swapCurrentGear && (
                    <div className="font-mono text-xs tabular-nums text-[#8FB3D9] mt-0.5">
                      {getSlotStatText(swapCurrentGear)}
                      {normalizeEffect(swapCurrentGear.effect) && swapCurrentGear.slot !== 'Accessory'
                        ? ` · ${normalizeEffect(swapCurrentGear.effect)}`
                        : ''}
                    </div>
                  )}
                </div>

                {swapCurrentGear && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const id = swapCurrentGear.id;
                        setSwapTarget(null);
                        onInspectGear(id);
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#244A8E] text-[#F8FAFC] hover:border-[#00D8FF] hover:text-[#00D8FF] transition-colors whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Inspect
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUnequipSlot(activeSwapMember.id, swapTarget.slot);
                        setSwapTarget(null);
                      }}
                      className="px-3 py-1.5 text-xs font-semibold border border-[#F43F5E]/40 text-[#FDA4AF] hover:bg-[#F43F5E]/15 transition-colors whitespace-nowrap"
                    >
                      Unequip
                    </button>
                  </div>
                )}
              </div>

              {/* Eligible Owned Gear List */}
              <div className="space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-[#8FB3D9]">
                  Owned Eligible {swapTarget.slot} ({swappableOwnedGear.length})
                </div>

                {swappableOwnedGear.length === 0 ? (
                  <div className="border border-dashed border-[#1C3A70] px-4 py-6 text-center text-sm text-[#8FB3D9]">
                    No owned {swapTarget.slot.toLowerCase()} available for {activeSwapMember.name}.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {swappableOwnedGear.map((item) => {
                      const cmp = compareGearForMember(state, item, activeSwapMember);
                      const isEquipped = swapCurrentGear?.id === item.id;
                      const primaryDelta =
                        item.slot === 'Weapon'
                          ? cmp?.atkDelta
                          : item.slot === 'Armor'
                            ? cmp?.defDelta
                            : item.slot === 'Footwear'
                              ? cmp?.evDelta
                              : null;
                      const primaryLabel =
                        item.slot === 'Weapon'
                          ? 'ATK'
                          : item.slot === 'Armor'
                            ? 'DEF'
                            : item.slot === 'Footwear'
                              ? 'EV'
                              : '';

                      return (
                        <div
                          key={item.id}
                          className={`flex items-center justify-between gap-3 border px-3.5 py-2.5 transition-colors ${
                            isEquipped
                              ? 'bg-[#0F264E] border-[#00D8FF]'
                              : 'bg-[#0C1C38] border-[#1A3564] hover:border-[#29B6F6]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-sm text-white truncate">
                                {item.name}
                              </span>
                              {primaryDelta !== null && primaryDelta !== undefined && primaryDelta !== 0 && !isEquipped && (
                                <span
                                  className={`font-mono text-xs font-bold tabular-nums ${
                                    primaryDelta > 0 ? 'text-[#10B981]' : 'text-[#F43F5E]'
                                  }`}
                                >
                                  {primaryDelta > 0 ? `▲ +${primaryDelta}` : `▼ ${primaryDelta}`} {primaryLabel}
                                </span>
                              )}
                            </div>
                            <div className="font-mono text-xs tabular-nums text-[#8FB3D9] mt-0.5 truncate">
                              {getSlotStatText(item)}
                              {normalizeEffect(item.effect) && item.slot !== 'Accessory'
                                ? ` · ${normalizeEffect(item.effect)}`
                                : ''}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setSwapTarget(null);
                                onInspectGear(item.id);
                              }}
                              aria-label={`Inspect ${item.name}`}
                              className="px-2.5 py-1.5 text-xs font-medium text-[#8FB3D9] hover:text-white border border-[#1E3B72] hover:border-[#29B6F6] transition-colors"
                            >
                              Details
                            </button>
                            {isEquipped ? (
                              <span className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-[#00D8FF]">
                                <Check className="w-3.5 h-3.5" />
                                Equipped
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  onEquipGear(item.id, activeSwapMember.id);
                                  setSwapTarget(null);
                                }}
                                aria-label={`Equip ${item.name} on ${activeSwapMember.name}`}
                                className="px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider bg-[#00D8FF] text-[#050B18] hover:bg-[#5BE6FF] transition-colors whitespace-nowrap"
                              >
                                Equip
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Footer Action to Browse Armory */}
              <div className="flex items-center justify-between pt-3 border-t border-[#1A3564]">
                <span className="text-xs text-[#8FB3D9]">
                  Looking for a new upgrade to craft or buy?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const mId = activeSwapMember.id;
                    const s = swapTarget.slot;
                    setSwapTarget(null);
                    onJumpToArmory(mId, s);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#00D8FF] hover:text-white transition-colors"
                >
                  <span>Browse Armory ({activeSwapMember.name} · {swapTarget.slot})</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
