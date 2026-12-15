import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  Check,
  Edit3,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatYen,
  getAllComparisonsForGear,
  getGearMaterialRequirements,
  isPoliceGearAffordable,
  normalizeEffect,
} from '../domain/plannerLogic';
import {
  CraftabilitySolverResult,
  GearItem,
  MemberId,
  PlannerState,
  PlanStatus,
} from '../domain/types';

interface GearDetailDrawerProps {
  gear: GearItem | null;
  state: PlannerState;
  solver: CraftabilitySolverResult;
  onClose: () => void;
  onEditGear: (gear: GearItem) => void;
  onDeleteGear: (gearId: string) => void;
  onUpdatePlanStatus: (
    gearId: string,
    memberId: MemberId,
    status: PlanStatus | null
  ) => void;
  onEquipGear: (gearId: string, memberId: MemberId) => void;
  onToggleOwned: (gearId: string) => void;
  onToggleReserve: (gearId: string) => void;
}

const PLAN_OPTIONS: { value: '' | PlanStatus; label: string }[] = [
  { value: '', label: 'None' },
  { value: 'Craft', label: 'Craft' },
  { value: 'Maybe', label: 'Maybe' },
  { value: 'Skip', label: 'Skip' },
  { value: 'Owned', label: 'Owned' },
  { value: 'Equipped', label: 'Equipped' },
];

export const GearDetailDrawer: React.FC<GearDetailDrawerProps> = ({
  gear,
  state,
  solver,
  onClose,
  onEditGear,
  onDeleteGear,
  onUpdatePlanStatus,
  onEquipGear,
  onToggleOwned,
  onToggleReserve,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
  }, [gear?.id]);

  useEffect(() => {
    if (!gear) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gear, onClose]);

  if (!gear) return null;

  const comparisons = getAllComparisonsForGear(state, gear);
  const requirements = getGearMaterialRequirements(gear);
  const cleanEffect = normalizeEffect(gear.effect);
  const craftCandidate = solver.craftCandidates.find((c) => c.gear.id === gear.id);
  const isReserved = state.reservedGearIds.includes(gear.id);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-gear-title"
        className="w-full max-w-2xl bg-[#071124] border-l border-[#00D8FF]/60 h-full flex flex-col shadow-2xl p3r-drawer-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="p3r-water-hero border-b border-[#1A3564] px-5 py-4 flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#8FB3D9]">
              <span className="font-bold uppercase tracking-wider text-[#00D8FF]">
                {gear.source}
              </span>
              <span aria-hidden="true">·</span>
              <span className="uppercase font-semibold">{gear.slot}</span>
              {gear.restriction && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{gear.restriction}</span>
                </>
              )}
            </div>
            <h2
              id="drawer-gear-title"
              className="mt-1 font-display text-3xl font-extrabold uppercase tracking-wide text-white truncate"
            >
              {gear.name}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onEditGear(gear)}
              aria-label={`Edit ${gear.name}`}
              className="p-2 border border-[#1E3B72] text-[#8FB3D9] hover:text-white hover:border-[#00D8FF] transition-colors"
            >
              <Edit3 className="w-4 h-4" />
            </button>
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label={`Delete ${gear.name}`}
                className="p-2 border border-[#1E3B72] text-[#8FB3D9] hover:text-[#FDA4AF] hover:border-[#F43F5E] transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onDeleteGear(gear.id);
                  onClose();
                }}
                className="px-2.5 py-1.5 text-xs font-bold uppercase bg-[#F43F5E] text-white hover:bg-[#FB7185] transition-colors"
              >
                Confirm Delete
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close inspection drawer"
              className="p-2 text-[#8FB3D9] hover:text-white hover:bg-[#142B54] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Drawer Scroll Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Core Stats & Ownership Strip */}
          <section className="bg-[#09152B] border border-[#1A3564] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-6 font-mono tabular-nums">
                {gear.slot === 'Weapon' && (
                  <>
                    <div>
                      <div className="text-[11px] uppercase text-[#8FB3D9] font-sans">ATK</div>
                      <div className="text-2xl font-bold text-white">{gear.atk ?? '—'}</div>
                    </div>
                    <div>
                      <div className="text-[11px] uppercase text-[#8FB3D9] font-sans">ACC</div>
                      <div className="text-2xl font-bold text-[#29B6F6]">{gear.acc ?? '—'}</div>
                    </div>
                  </>
                )}
                {gear.slot === 'Armor' && (
                  <div>
                    <div className="text-[11px] uppercase text-[#8FB3D9] font-sans">DEF</div>
                    <div className="text-2xl font-bold text-white">{gear.def ?? '—'}</div>
                  </div>
                )}
                {gear.slot === 'Footwear' && (
                  <div>
                    <div className="text-[11px] uppercase text-[#8FB3D9] font-sans">EV</div>
                    <div className="text-2xl font-bold text-white">{gear.ev ?? '—'}</div>
                  </div>
                )}
                {gear.slot === 'Accessory' && (
                  <div>
                    <div className="text-[11px] uppercase text-[#8FB3D9] font-sans">Type</div>
                    <div className="text-base font-bold text-white font-sans">Passive Accessory</div>
                  </div>
                )}

                {gear.source === 'Tatsumi Police Station' && (
                  <div className="border-l border-[#1A3564] pl-5">
                    <div className="text-[11px] uppercase text-[#8FB3D9] font-sans">Price</div>
                    <div className="text-xl font-bold text-white">{formatYen(gear.priceYen)}</div>
                    <div
                      className={`text-[11px] font-sans font-semibold ${
                        isPoliceGearAffordable(gear, state.yen)
                          ? 'text-[#10B981]'
                          : 'text-[#F43F5E]'
                      }`}
                    >
                      {isPoliceGearAffordable(gear, state.yen)
                        ? 'Within Yen budget'
                        : `Short ${formatYen((gear.priceYen ?? 0) - state.yen)}`}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => onToggleOwned(gear.id)}
                className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider border transition-colors whitespace-nowrap ${
                  gear.owned
                    ? 'bg-[#10B981]/15 border-[#10B981] text-[#34D399]'
                    : 'bg-[#050B18] border-[#1E3B72] text-[#8FB3D9] hover:text-white hover:border-[#00D8FF]'
                }`}
              >
                {gear.owned ? 'Owned Globally' : 'Mark Owned'}
              </button>
            </div>

            <div className="border-t border-[#162C56] pt-3 text-sm">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#8FB3D9] mr-2">
                Passive Effect:
              </span>
              <span className={cleanEffect ? 'text-white font-medium' : 'text-[#5B7BA8]'}>
                {cleanEffect ?? 'None'}
              </span>
            </div>

            {gear.notes && (
              <p className="text-xs text-[#8FB3D9] leading-relaxed">{gear.notes}</p>
            )}
          </section>

          {/* Mayoido Recipe & Live Stock Indicators */}
          {gear.source === 'Mayoido Antiques' && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display text-lg font-bold uppercase tracking-wider text-white">
                  Mayoido Recipe &amp; Stock
                </h3>
                {craftCandidate && (
                  <button
                    type="button"
                    onClick={() => onToggleReserve(gear.id)}
                    disabled={!isReserved && !craftCandidate.fitsAlone}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold uppercase tracking-wider border transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                      isReserved
                        ? 'bg-[#00D8FF]/15 border-[#00D8FF] text-[#00D8FF] hover:bg-[#00D8FF]/25'
                        : 'bg-[#09152B] border-[#244A8E] text-white hover:border-[#00D8FF]'
                    }`}
                  >
                    {isReserved ? (
                      <>
                        <BookmarkCheck className="w-3.5 h-3.5" />
                        Release Reservation
                      </>
                    ) : (
                      <>
                        <BookmarkPlus className="w-3.5 h-3.5" />
                        Reserve Materials
                      </>
                    )}
                  </button>
                )}
              </div>

              {requirements.length === 0 ? (
                <div className="bg-[#09152B] border border-dashed border-[#1B3A70] p-4 text-xs text-[#8FB3D9]">
                  No base model or crafting materials configured for this item.
                </div>
              ) : (
                <div className="bg-[#09152B] border border-[#1A3564] divide-y divide-[#152B54]">
                  {requirements.map((req) => {
                    const res = state.resources.find((r) => r.id === req.resourceId);
                    const acct = solver.accountingByResourceId[req.resourceId];
                    const owned = acct?.owned ?? 0;
                    const free = acct?.free ?? 0;
                    const available = isReserved
                      ? Math.min(owned, free + req.quantity)
                      : free;
                    const enough = available >= req.quantity;
                    const isBase = req.resourceId === gear.baseModelId;

                    return (
                      <div
                        key={req.resourceId}
                        className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-white">
                            {res?.name ?? req.resourceId}
                            {isBase && (
                              <span className="ml-2 text-[11px] font-normal text-[#00D8FF]">
                                Base Model
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#6B8FBC]">
                            {res?.category ?? 'Resource'}
                          </div>
                        </div>

                        <div className="flex items-center gap-4 font-mono tabular-nums">
                          <span className="text-[#8FB3D9]">
                            Owned <strong className="text-white">{owned}</strong>
                          </span>
                          <span className="text-[#8FB3D9]">
                            Free <strong className="text-white">{free}</strong>
                          </span>
                          <span className="text-[#8FB3D9]">
                            Need <strong className="text-white">{req.quantity}</strong>
                          </span>
                          <span
                            className={`w-20 text-right font-bold ${
                              enough ? 'text-[#10B981]' : 'text-[#F43F5E]'
                            }`}
                          >
                            {enough ? 'Ready' : `Short -${req.quantity - available}`}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Per-Member Automatic Comparison & Isolated Plan Controls */}
          <section className="space-y-2.5">
            <div>
              <h3 className="font-display text-lg font-bold uppercase tracking-wider text-white">
                Eligible SEES Members ({comparisons.length})
              </h3>
              <p className="text-xs text-[#8FB3D9] mt-0.5">
                Plan statuses are saved per member. Changing one member never alters other eligible members.
              </p>
            </div>

            {comparisons.length === 0 ? (
              <div className="bg-[#09152B] border border-dashed border-[#1B3A70] p-4 text-xs text-[#8FB3D9]">
                No eligible SEES members assigned to this gear.
              </div>
            ) : (
              <div className="space-y-2">
                {comparisons.map((cmp) => (
                  <div
                    key={cmp.memberId}
                    className={`bg-[#09152B] border p-3.5 space-y-2.5 ${
                      cmp.isEquipped
                        ? 'border-[#00D8FF]'
                        : 'border-[#1A3564]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-display text-lg font-extrabold uppercase tracking-wide text-white">
                            {cmp.memberName}
                          </span>
                          <span className="text-xs text-[#8FB3D9]">
                            Current: {cmp.currentGear?.name ?? 'Empty'}
                          </span>
                        </div>

                        {/* Stat Deltas */}
                        <div className="mt-1 flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums">
                          {gear.slot === 'Weapon' && (
                            <>
                              <InlineDelta label="ATK" value={cmp.atkDelta} />
                              <InlineDelta label="ACC" value={cmp.accDelta} />
                            </>
                          )}
                          {gear.slot === 'Armor' && (
                            <InlineDelta label="DEF" value={cmp.defDelta} />
                          )}
                          {gear.slot === 'Footwear' && (
                            <InlineDelta label="EV" value={cmp.evDelta} />
                          )}
                        </div>
                      </div>

                      {/* Per-member Plan Select + One-Click Equip */}
                      <div className="flex items-center gap-2">
                        <label
                          htmlFor={`plan-${gear.id}-${cmp.memberId}`}
                          className="sr-only"
                        >
                          Plan status for {cmp.memberName}
                        </label>
                        <select
                          id={`plan-${gear.id}-${cmp.memberId}`}
                          aria-label={`Plan status for ${cmp.memberName}`}
                          value={cmp.planStatus ?? ''}
                          onChange={(e) => {
                            const val = e.target.value as '' | PlanStatus;
                            onUpdatePlanStatus(
                              gear.id,
                              cmp.memberId,
                              val === '' ? null : val
                            );
                          }}
                          className="bg-[#050B18] border border-[#234A8C] px-2.5 py-1.5 text-xs font-semibold text-white focus:border-[#00D8FF]"
                        >
                          {PLAN_OPTIONS.map((opt) => (
                            <option key={opt.label} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>

                        {gear.owned && (
                          cmp.isEquipped ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#00D8FF]">
                              <Check className="w-3.5 h-3.5" />
                              Equipped
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onEquipGear(gear.id, cmp.memberId)}
                              aria-label={`Equip ${gear.name} on ${cmp.memberName}`}
                              className="px-3 py-1.5 text-xs font-bold uppercase tracking-wider bg-[#00D8FF] text-[#050B18] hover:bg-[#5BE6FF] transition-colors whitespace-nowrap"
                            >
                              Equip
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    {/* Effect Transition Row */}
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#8FB3D9] pt-2 border-t border-[#142A52]">
                      <span>{cmp.currentEffect ?? 'No effect'}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#00D8FF] shrink-0" aria-hidden="true" />
                      <span className={cmp.candidateEffect ? 'text-white font-medium' : 'text-[#5B7BA8]'}>
                        {cmp.candidateEffect ?? 'No effect'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
};

function InlineDelta({ label, value }: { label: string; value: number | null }) {
  if (value === null) return null;
  if (value === 0) {
    return <span className="text-[#6B8FBC]">±0 {label}</span>;
  }
  return (
    <span className={value > 0 ? 'text-[#10B981] font-bold' : 'text-[#F43F5E] font-bold'}>
      {value > 0 ? `▲ +${value}` : `▼ ${value}`} {label}
    </span>
  );
}
