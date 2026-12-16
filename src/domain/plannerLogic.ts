import {
  CraftabilitySolverResult,
  CraftCandidateSummary,
  EquipSlot,
  GearItem,
  MemberId,
  PlannerState,
  PlanStatus,
  RecipeIngredient,
  ResourceAccounting,
  SeesMember,
  StatComparison,
} from './types';

export const MAX_YEN = 999_999_999;

export function clampYen(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(MAX_YEN, Math.max(0, Math.round(value)));
}

/**
 * Data hygiene rule:
 * Blank optional strings stay null; entering "-" (or "—") stores null (no effect).
 */
export function normalizeEffect(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '-' || trimmed === '—' || trimmed === '--') {
    return null;
  }
  return trimmed;
}

export function sanitizeOptionalNumber(raw: unknown): number | null {
  if (raw === '' || raw === null || raw === undefined) return null;
  const parsed = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(parsed)) return null;
  return Math.max(0, Math.round(parsed));
}

export function formatYen(amount: number | null | undefined): string {
  if (amount == null || !Number.isFinite(amount)) return '—';
  return `¥${Math.round(amount).toLocaleString('en-US')}`;
}

export function isMemberEligibleForGear(
  member: SeesMember,
  gear: GearItem
): boolean {
  if (gear.slot === 'Weapon') {
    // Hard domain rule: Fuuka is a navigator and can never equip Weapon items.
    if (member.id === 'fuuka' || member.isNavigator) {
      return false;
    }
    return Array.isArray(gear.memberIds) && gear.memberIds.includes(member.id);
  }

  if (gear.slot === 'Accessory') {
    return true;
  }

  // Hard domain rule: Koromaru cannot equip Footwear.
  if (
    gear.slot === 'Footwear' &&
    (member.id === 'koromaru' || member.tags.includes('koromaru'))
  ) {
    return false;
  }

  // Armor & Footwear resolve restriction tags
  const restriction = gear.restriction ?? 'All';
  switch (restriction) {
    case 'All':
      return true;
    case 'All Humans':
      return member.tags.includes('human');
    case 'Male':
      return member.tags.includes('male');
    case 'Female':
      return member.tags.includes('female');
    case 'Aigis Only':
      return member.tags.includes('aigis');
    case 'Koromaru Only':
      return member.tags.includes('koromaru');
    default:
      return false;
  }
}

export function getEligibleMembers(
  members: SeesMember[],
  gear: GearItem
): SeesMember[] {
  return members.filter((m) => isMemberEligibleForGear(m, gear));
}

export function getGearById(
  gearList: GearItem[],
  gearId: string | null | undefined
): GearItem | null {
  if (!gearId) return null;
  return gearList.find((g) => g.id === gearId) ?? null;
}

export function getMemberEquippedGear(
  member: SeesMember,
  slot: EquipSlot,
  gearList: GearItem[]
): GearItem | null {
  if (slot === 'Weapon' && (member.id === 'fuuka' || member.isNavigator)) {
    return null;
  }
  if (slot === 'Footwear' && (member.id === 'koromaru' || member.tags.includes('koromaru'))) {
    return null;
  }
  return getGearById(gearList, member.equipped[slot]);
}

export function getMemberTotals(
  member: SeesMember,
  gearList: GearItem[]
): {
  atk: number | null;
  acc: number | null;
  def: number;
  ev: number | null;
  effects: { slot: EquipSlot; gearName: string; effect: string }[];
} {
  const weapon = getMemberEquippedGear(member, 'Weapon', gearList);
  const armor = getMemberEquippedGear(member, 'Armor', gearList);
  const footwear = getMemberEquippedGear(member, 'Footwear', gearList);
  const accessory = getMemberEquippedGear(member, 'Accessory', gearList);

  const effects: { slot: EquipSlot; gearName: string; effect: string }[] = [];
  const slots: [EquipSlot, GearItem | null][] = [
    ['Weapon', weapon],
    ['Armor', armor],
    ['Footwear', footwear],
    ['Accessory', accessory],
  ];

  for (const [slot, item] of slots) {
    const clean = normalizeEffect(item?.effect);
    if (item && clean) {
      effects.push({ slot, gearName: item.name, effect: clean });
    }
  }

  const isNav = member.id === 'fuuka' || Boolean(member.isNavigator);
  const isKoromaru = member.id === 'koromaru' || member.tags.includes('koromaru');

  return {
    atk: isNav ? null : (weapon?.atk ?? 0),
    acc: isNav ? null : (weapon?.acc ?? 0),
    def: armor?.def ?? 0,
    ev: isKoromaru ? null : (footwear?.ev ?? 0),
    effects,
  };
}

export function getPlanStatus(
  state: Pick<PlannerState, 'plans' | 'members'>,
  gearId: string,
  memberId: MemberId
): PlanStatus | null {
  const member = state.members.find((m) => m.id === memberId);
  if (member) {
    const isCurrentlyEquipped = Object.values(member.equipped).includes(gearId);
    if (isCurrentlyEquipped) {
      return 'Equipped';
    }
  }
  return state.plans[gearId]?.[memberId] ?? null;
}

export function compareGearForMember(
  state: Pick<PlannerState, 'gear' | 'plans' | 'members'>,
  gear: GearItem,
  member: SeesMember
): StatComparison | null {
  if (!isMemberEligibleForGear(member, gear)) return null;

  const currentGear = getMemberEquippedGear(member, gear.slot, state.gear);
  const isEquipped = currentGear?.id === gear.id;

  let atkDelta: number | null = null;
  let accDelta: number | null = null;
  let defDelta: number | null = null;
  let evDelta: number | null = null;

  if (gear.slot === 'Weapon') {
    atkDelta = (gear.atk ?? 0) - (currentGear?.atk ?? 0);
    accDelta = (gear.acc ?? 0) - (currentGear?.acc ?? 0);
  } else if (gear.slot === 'Armor') {
    defDelta = (gear.def ?? 0) - (currentGear?.def ?? 0);
  } else if (gear.slot === 'Footwear') {
    evDelta = (gear.ev ?? 0) - (currentGear?.ev ?? 0);
  }

  return {
    memberId: member.id,
    memberName: member.name,
    currentGear,
    atkDelta,
    accDelta,
    defDelta,
    evDelta,
    currentEffect: normalizeEffect(currentGear?.effect),
    candidateEffect: normalizeEffect(gear.effect),
    planStatus: getPlanStatus(state, gear.id, member.id),
    isEquipped,
  };
}

export function getAllComparisonsForGear(
  state: Pick<PlannerState, 'gear' | 'plans' | 'members'>,
  gear: GearItem
): StatComparison[] {
  return getEligibleMembers(state.members, gear)
    .map((member) => compareGearForMember(state, gear, member))
    .filter((c): c is StatComparison => c !== null);
}

/**
 * Returns consolidated material requirements for a gear item.
 * Only Mayoido Antiques items consume Base Models + Recipe ingredients.
 */
export function getGearMaterialRequirements(gear: GearItem): RecipeIngredient[] {
  if (gear.source !== 'Mayoido Antiques') return [];

  const totals = new Map<string, number>();

  if (gear.baseModelId) {
    totals.set(gear.baseModelId, (totals.get(gear.baseModelId) ?? 0) + 1);
  }

  if (Array.isArray(gear.recipe)) {
    for (const ing of gear.recipe) {
      if (!ing.resourceId || ing.quantity <= 0) continue;
      totals.set(ing.resourceId, (totals.get(ing.resourceId) ?? 0) + Math.round(ing.quantity));
    }
  }

  return Array.from(totals.entries()).map(([resourceId, quantity]) => ({
    resourceId,
    quantity,
  }));
}

export function isPoliceGearAffordable(gear: GearItem, yen: number): boolean {
  if (gear.source !== 'Tatsumi Police Station') return false;
  if (gear.priceYen == null) return true;
  return yen >= gear.priceYen;
}

/**
 * Crucial domain rule:
 * Setting a status for one member on shared gear must NEVER change or create
 * plan entries for other eligible members.
 */
export function setMemberPlanStatus(
  state: PlannerState,
  gearId: string,
  memberId: MemberId,
  status: PlanStatus | null
): PlannerState {
  const gear = getGearById(state.gear, gearId);
  const member = state.members.find((m) => m.id === memberId);
  if (!gear || !member || !isMemberEligibleForGear(member, gear)) {
    return state;
  }

  // If setting directly to 'Equipped', route through equipGearForMember
  if (status === 'Equipped') {
    return equipGearForMember(state, gearId, memberId);
  }

  const nextPlans = { ...state.plans };
  const currentEntry = { ...(nextPlans[gearId] ?? {}) };

  if (status === null) {
    delete currentEntry[memberId];
  } else {
    currentEntry[memberId] = status;
  }

  if (Object.keys(currentEntry).length === 0) {
    delete nextPlans[gearId];
  } else {
    nextPlans[gearId] = currentEntry;
  }

  // If user clears/changes Equipped status away from Equipped on a currently equipped item, unequip it for that member only
  let nextMembers = state.members;
  if (member.equipped[gear.slot] === gearId) {
    nextMembers = state.members.map((m) =>
      m.id === memberId
        ? { ...m, equipped: { ...m.equipped, [gear.slot]: null } }
        : m
    );
  }

  // If no member has 'Craft' on this gear anymore, release any active reservation for it
  const stillHasCraft = Object.values(nextPlans[gearId] ?? {}).some((s) => s === 'Craft');
  const nextReserved = stillHasCraft
    ? state.reservedGearIds
    : state.reservedGearIds.filter((id) => id !== gearId);

  return {
    ...state,
    members: nextMembers,
    plans: nextPlans,
    reservedGearIds: nextReserved,
  };
}

export function equipGearForMember(
  state: PlannerState,
  gearId: string,
  memberId: MemberId
): PlannerState {
  const gear = getGearById(state.gear, gearId);
  const member = state.members.find((m) => m.id === memberId);
  if (!gear || !member || !isMemberEligibleForGear(member, gear)) {
    return state;
  }

  const prevGearId = member.equipped[gear.slot];
  const nextMembers = state.members.map((m) =>
    m.id === memberId
      ? {
          ...m,
          equipped: {
            ...m.equipped,
            [gear.slot]: gearId,
          },
        }
      : m
  );

  // Mark gear globally owned if equipped
  const nextGear = gear.owned
    ? state.gear
    : state.gear.map((g) => (g.id === gearId ? { ...g, owned: true } : g));

  const nextPlans = { ...state.plans };

  // Update only this member's plan status for the newly equipped gear
  nextPlans[gearId] = {
    ...(nextPlans[gearId] ?? {}),
    [memberId]: 'Equipped',
  };

  // Update only this member's plan status for the previously equipped gear (to Owned)
  if (prevGearId && prevGearId !== gearId) {
    nextPlans[prevGearId] = {
      ...(nextPlans[prevGearId] ?? {}),
      [memberId]: 'Owned',
    };
  }

  // Release reservation if nobody else has 'Craft' on gearId
  const stillHasCraft = Object.values(nextPlans[gearId] ?? {}).some((s) => s === 'Craft');
  const nextReserved = stillHasCraft
    ? state.reservedGearIds
    : state.reservedGearIds.filter((id) => id !== gearId);

  return {
    ...state,
    members: nextMembers,
    gear: nextGear,
    plans: nextPlans,
    reservedGearIds: nextReserved,
  };
}

/**
 * Exact branch-and-bound solver for the maximum number of additional unreserved
 * Craft candidates that can be crafted simultaneously from current Free stock.
 */
export function solveMaxAdditionalSimultaneous(
  candidates: { gearId: string; requirements: RecipeIngredient[] }[],
  freeStockByResource: Record<string, number>
): { maxCount: number; chosenGearIds: string[] } {
  // Separate zero-requirement items (always craftable without consuming stock)
  const zeroCost: string[] = [];
  const materialItems: { gearId: string; requirements: RecipeIngredient[] }[] = [];

  for (const cand of candidates) {
    if (cand.requirements.length === 0) {
      zeroCost.push(cand.gearId);
    } else {
      // Check individual feasibility first
      const fits = cand.requirements.every(
        (req) => (freeStockByResource[req.resourceId] ?? 0) >= req.quantity
      );
      if (fits) {
        materialItems.push(cand);
      }
    }
  }

  if (materialItems.length === 0) {
    return { maxCount: zeroCost.length, chosenGearIds: zeroCost };
  }

  // Map resource IDs used by candidates to compact integer indices for fast recursion
  const resIds = Array.from(
    new Set(materialItems.flatMap((item) => item.requirements.map((r) => r.resourceId)))
  );
  const resIndex = new Map<string, number>(resIds.map((id, idx) => [id, idx]));
  const stock = resIds.map((id) => Math.max(0, freeStockByResource[id] ?? 0));

  // Heuristic order: items with smaller normalized demand first to reach high lower bounds early
  const encoded = materialItems
    .map((item) => {
      const reqs = item.requirements.map((r) => ({
        idx: resIndex.get(r.resourceId)!,
        qty: r.quantity,
      }));
      const scarcityScore = reqs.reduce((acc, r) => {
        const avail = stock[r.idx] || 1;
        return acc + r.qty / avail;
      }, 0);
      return { gearId: item.gearId, reqs, scarcityScore };
    })
    .sort((a, b) => a.scarcityScore - b.scarcityScore);

  const n = encoded.length;
  let bestCount = 0;
  let bestSelection: number[] = [];
  const currentSelection: number[] = [];

  function canFit(itemIdx: number): boolean {
    const reqs = encoded[itemIdx].reqs;
    for (let k = 0; k < reqs.length; k++) {
      if (stock[reqs[k].idx] < reqs[k].qty) return false;
    }
    return true;
  }

  function countFeasibleRemaining(startIdx: number): number {
    let count = 0;
    for (let i = startIdx; i < n; i++) {
      if (canFit(i)) count++;
    }
    return count;
  }

  function dfs(index: number, currentCount: number): void {
    if (currentCount > bestCount) {
      bestCount = currentCount;
      bestSelection = [...currentSelection];
    }

    if (index >= n) return;

    // Tight optimistic upper bound: how many remaining items individually fit current remaining stock
    const upperBound = currentCount + countFeasibleRemaining(index);
    if (upperBound <= bestCount) return;

    // Branch 1: include encoded[index] if feasible
    if (canFit(index)) {
      const reqs = encoded[index].reqs;
      for (let k = 0; k < reqs.length; k++) {
        stock[reqs[k].idx] -= reqs[k].qty;
      }
      currentSelection.push(index);
      dfs(index + 1, currentCount + 1);
      currentSelection.pop();
      for (let k = 0; k < reqs.length; k++) {
        stock[reqs[k].idx] += reqs[k].qty;
      }
    }

    // Branch 2: skip encoded[index]
    dfs(index + 1, currentCount);
  }

  dfs(0, 0);

  return {
    maxCount: zeroCost.length + bestCount,
    chosenGearIds: [...zeroCost, ...bestSelection.map((i) => encoded[i].gearId)],
  };
}

/**
 * Computes full inventory accounting, per-item craftability, exact maximum simultaneous
 * craftability from Free stock, and scarce-material shortages/bottlenecks.
 */
export function solveCraftability(state: PlannerState): CraftabilitySolverResult {
  const craftMap = new Map<string, MemberId[]>();
  const maybeMap = new Map<string, MemberId[]>();

  // Scan plans per (gear, member)
  for (const gear of state.gear) {
    const entry = state.plans[gear.id];
    if (!entry) continue;

    const craftMembers: MemberId[] = [];
    const maybeMembers: MemberId[] = [];

    for (const member of state.members) {
      const status = getPlanStatus(state, gear.id, member.id);
      if (status === 'Craft') {
        craftMembers.push(member.id);
      } else if (status === 'Maybe') {
        maybeMembers.push(member.id);
      }
    }

    if (craftMembers.length > 0) {
      craftMap.set(gear.id, craftMembers);
    }
    if (maybeMembers.length > 0) {
      maybeMap.set(gear.id, maybeMembers);
    }
  }

  const activeCraftGearIds = new Set(craftMap.keys());
  // Only reservations belonging to active Craft items count
  const validReservedSet = new Set(
    state.reservedGearIds.filter((id) => activeCraftGearIds.has(id))
  );

  // Initialize accounting for every resource
  const accountingByResourceId: Record<string, ResourceAccounting> = {};
  for (const res of state.resources) {
    accountingByResourceId[res.id] = {
      resourceId: res.id,
      owned: Math.max(0, Math.round(res.owned)),
      planNeed: 0,
      reserved: 0,
      free: Math.max(0, Math.round(res.owned)),
      short: 0,
    };
  }

  // Track which craft items need each resource (1 recipe requirement per catalog item!)
  const affectedGearByRes = new Map<string, string[]>();

  for (const gearId of craftMap.keys()) {
    const gear = getGearById(state.gear, gearId);
    if (!gear) continue;
    const reqs = getGearMaterialRequirements(gear);
    const isRes = validReservedSet.has(gearId);

    for (const req of reqs) {
      const acct = accountingByResourceId[req.resourceId];
      if (!acct) continue;
      acct.planNeed += req.quantity;
      if (isRes) {
        acct.reserved += req.quantity;
      }
      const list = affectedGearByRes.get(req.resourceId) ?? [];
      list.push(gearId);
      affectedGearByRes.set(req.resourceId, list);
    }
  }

  const freeStockByResource: Record<string, number> = {};
  for (const res of state.resources) {
    const acct = accountingByResourceId[res.id];
    acct.free = Math.max(0, acct.owned - acct.reserved);
    acct.short = Math.max(0, acct.planNeed - acct.owned);
    freeStockByResource[res.id] = acct.free;
  }

  // Evaluate each Craft candidate
  const craftCandidates: CraftCandidateSummary[] = [];
  const unreservedSolverInputs: { gearId: string; requirements: RecipeIngredient[] }[] = [];

  for (const [gearId, memberIds] of craftMap.entries()) {
    const gear = getGearById(state.gear, gearId);
    if (!gear) continue;

    const requirements = getGearMaterialRequirements(gear);
    const isReserved = validReservedSet.has(gearId);

    const missingFromFree: { resourceId: string; missing: number }[] = [];
    const missingFromOwned: { resourceId: string; missing: number }[] = [];

    for (const req of requirements) {
      const acct = accountingByResourceId[req.resourceId];
      const owned = acct?.owned ?? 0;
      const free = acct?.free ?? 0;

      // Stock available to craft this specific item right now:
      // If reserved, its own reserved portion is already set aside for it.
      const availableForThisItem = isReserved
        ? Math.min(owned, free + req.quantity)
        : free;

      if (availableForThisItem < req.quantity) {
        missingFromOwned.push({
          resourceId: req.resourceId,
          missing: req.quantity - availableForThisItem,
        });
      }

      if (free < req.quantity) {
        missingFromFree.push({
          resourceId: req.resourceId,
          missing: req.quantity - free,
        });
      }
    }

    const policeCanAfford =
      gear.source === 'Tatsumi Police Station'
        ? isPoliceGearAffordable(gear, state.yen)
        : true;

    const fitsAlone =
      gear.source === 'Tatsumi Police Station'
        ? policeCanAfford
        : isReserved
          ? missingFromOwned.length === 0
          : missingFromFree.length === 0;

    const canCraftNow =
      gear.source === 'Tatsumi Police Station'
        ? policeCanAfford
        : missingFromOwned.length === 0;

    if (!isReserved) {
      if (gear.source === 'Mayoido Antiques') {
        if (fitsAlone) {
          unreservedSolverInputs.push({ gearId, requirements });
        }
      } else if (gear.source === 'Tatsumi Police Station' && policeCanAfford) {
        unreservedSolverInputs.push({ gearId, requirements: [] });
      } else if (gear.source === 'Equipped Baseline') {
        unreservedSolverInputs.push({ gearId, requirements: [] });
      }
    }

    craftCandidates.push({
      gear,
      memberIds,
      isReserved,
      fitsAlone,
      canCraftNow,
      requirements,
      missingFromFree,
      missingFromOwned,
    });
  }

  const { maxCount: maxAdditionalCraftable, chosenGearIds: optimalAdditionalGearIds } =
    solveMaxAdditionalSimultaneous(unreservedSolverInputs, freeStockByResource);

  const reservedCount = craftCandidates.filter((c) => c.isReserved && c.canCraftNow).length;
  const totalFitCount = reservedCount + maxAdditionalCraftable;

  // Compute shortages and contention bottlenecks
  const shortageChips = state.resources
    .map((resource) => {
      const acct = accountingByResourceId[resource.id];
      return {
        resource,
        short: acct.short,
        planNeed: acct.planNeed,
        owned: acct.owned,
        free: acct.free,
        affectedGearIds: affectedGearByRes.get(resource.id) ?? [],
      };
    })
    .filter((chip) => chip.short > 0)
    .sort((a, b) => b.short - a.short || b.affectedGearIds.length - a.affectedGearIds.length);

  // Bottlenecks: resources either globally short OR causing contention among unreserved Fits Alone items
  const contentionDemand: Record<string, number> = {};
  for (const item of unreservedSolverInputs) {
    for (const req of item.requirements) {
      contentionDemand[req.resourceId] = (contentionDemand[req.resourceId] ?? 0) + req.quantity;
    }
  }

  const bottleneckSet = new Set<string>(shortageChips.map((c) => c.resource.id));
  for (const [resId, demand] of Object.entries(contentionDemand)) {
    if (demand > (freeStockByResource[resId] ?? 0)) {
      bottleneckSet.add(resId);
    }
  }

  const maybeCandidates = Array.from(maybeMap.entries())
    .map(([gearId, memberIds]) => {
      const gear = getGearById(state.gear, gearId);
      return gear ? { gear, memberIds } : null;
    })
    .filter((x): x is { gear: GearItem; memberIds: MemberId[] } => x !== null);

  return {
    craftCandidates,
    maybeCandidates,
    reservedCount,
    maxAdditionalCraftable,
    totalFitCount,
    totalCraftCandidates: craftCandidates.length,
    optimalAdditionalGearIds,
    accountingByResourceId,
    shortageChips,
    bottleneckResourceIds: Array.from(bottleneckSet),
  };
}

export function canGearFitInFreeStock(
  state: PlannerState,
  gear: GearItem,
  existingSolver?: CraftabilitySolverResult
): boolean {
  if (gear.source !== 'Mayoido Antiques') return false;
  const solver = existingSolver ?? solveCraftability(state);
  const reqs = getGearMaterialRequirements(gear);
  if (reqs.length === 0) return true;
  const isReserved = state.reservedGearIds.includes(gear.id);

  return reqs.every((req) => {
    const acct = solver.accountingByResourceId[req.resourceId];
    const owned = acct?.owned ?? 0;
    const free = acct?.free ?? 0;
    const available = isReserved ? Math.min(owned, free + req.quantity) : free;
    return available >= req.quantity;
  });
}

/**
 * Ensures Mayoido Antiques gear that has a Base Model listed inside `recipe`
 * instead of `baseModelId` promotes it cleanly to `baseModelId`.
 */
export function normalizeMayoidoBaseModel(
  gear: GearItem,
  resources: PlannerState['resources']
): GearItem {
  if (gear.source !== 'Mayoido Antiques') return gear;
  if (gear.baseModelId || !Array.isArray(gear.recipe) || gear.recipe.length === 0) {
    return gear;
  }

  const baseModelIds = new Set(
    resources.filter((r) => r.category === 'Base Models').map((r) => r.id)
  );
  const idx = gear.recipe.findIndex(
    (ing) => ing.quantity > 0 && baseModelIds.has(ing.resourceId)
  );
  if (idx === -1) return gear;

  const promoted = gear.recipe[idx];
  const nextRecipe = gear.recipe
    .map((ing, i) =>
      i === idx ? { ...ing, quantity: ing.quantity - 1 } : ing
    )
    .filter((ing) => ing.quantity > 0);

  return {
    ...gear,
    baseModelId: promoted.resourceId,
    recipe: nextRecipe,
  };
}

/**
 * Checks whether a gear item uses a given Base Model resource.
 * Matches direct `baseModelId`, legacy `recipe` references, or duplicate Base Model
 * resources with the same normalized name.
 */
export function matchesBaseModelFilter(
  gear: GearItem,
  baseModelId: string,
  resources: PlannerState['resources']
): boolean {
  if (!baseModelId || baseModelId === 'all') return true;
  if (gear.source !== 'Mayoido Antiques') return false;

  if (gear.baseModelId === baseModelId) return true;
  if (
    Array.isArray(gear.recipe) &&
    gear.recipe.some((ing) => ing.resourceId === baseModelId && ing.quantity > 0)
  ) {
    return true;
  }

  // Fallback: match by normalized resource name in case a duplicate Base Model resource exists
  const targetResource = resources.find((r) => r.id === baseModelId);
  if (!targetResource) return false;
  const targetName = targetResource.name.trim().toLowerCase();
  if (!targetName) return false;

  const matchingIds = new Set(
    resources
      .filter((r) => r.name.trim().toLowerCase() === targetName)
      .map((r) => r.id)
  );

  if (gear.baseModelId && matchingIds.has(gear.baseModelId)) return true;
  return (
    Array.isArray(gear.recipe) &&
    gear.recipe.some((ing) => ing.quantity > 0 && matchingIds.has(ing.resourceId))
  );
}

export interface ArmoryFilterOptions {
  activeShop: GearItem['source'];
  slotFilter: EquipSlot | 'all';
  memberFilter: MemberId | 'all';
  restrictionFilter: GearItem['restriction'] | 'all';
  baseModelFilter: string;
  craftableOnly: boolean;
  affordableOnly: boolean;
  searchQuery: string;
}

export function filterArmoryGear(
  state: PlannerState,
  solver: CraftabilitySolverResult,
  filters: ArmoryFilterOptions
): GearItem[] {
  const q = filters.searchQuery.trim().toLowerCase();
  const resourceNameById = new Map(state.resources.map((r) => [r.id, r.name]));

  return state.gear.filter((gear) => {
    if (gear.source !== filters.activeShop) return false;
    if (filters.slotFilter !== 'all' && gear.slot !== filters.slotFilter) return false;

    if (filters.memberFilter !== 'all') {
      const mem = state.members.find((m) => m.id === filters.memberFilter);
      if (!mem || !isMemberEligibleForGear(mem, gear)) return false;
    }

    if (filters.restrictionFilter && filters.restrictionFilter !== 'all') {
      if (gear.slot === 'Weapon') return false;
      const effectiveRestriction =
        gear.slot === 'Accessory' ? 'All' : (gear.restriction ?? 'All');
      if (effectiveRestriction !== filters.restrictionFilter) return false;
    }

    if (filters.activeShop === 'Mayoido Antiques' && filters.baseModelFilter !== 'all') {
      if (!matchesBaseModelFilter(gear, filters.baseModelFilter, state.resources)) {
        return false;
      }
    }

    if (filters.activeShop === 'Mayoido Antiques' && filters.craftableOnly) {
      if (!canGearFitInFreeStock(state, gear, solver)) return false;
    }

    if (filters.activeShop === 'Tatsumi Police Station' && filters.affordableOnly) {
      if (!isPoliceGearAffordable(gear, state.yen)) return false;
    }

    if (q) {
      const reqNames = getGearMaterialRequirements(gear)
        .map((r) => resourceNameById.get(r.resourceId) ?? '')
        .join(' ');
      const haystack = `${gear.name} ${gear.effect ?? ''} ${gear.notes ?? ''} ${reqNames}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });
}

export function toggleReserveGear(
  state: PlannerState,
  gearId: string
): { state: PlannerState; changed: boolean; reason?: string } {
  const isCurrentlyReserved = state.reservedGearIds.includes(gearId);
  if (isCurrentlyReserved) {
    return {
      state: {
        ...state,
        reservedGearIds: state.reservedGearIds.filter((id) => id !== gearId),
      },
      changed: true,
    };
  }

  const solver = solveCraftability(state);
  const candidate = solver.craftCandidates.find((c) => c.gear.id === gearId);
  if (!candidate) {
    return { state, changed: false, reason: 'Item is not an active Craft candidate.' };
  }
  if (!candidate.fitsAlone) {
    return {
      state,
      changed: false,
      reason: 'Not enough Free stock to reserve this recipe right now.',
    };
  }

  return {
    state: {
      ...state,
      reservedGearIds: [...state.reservedGearIds, gearId],
    },
    changed: true,
  };
}

/**
 * Atomic Craft Completion:
 * - Deducts recipe quantities from inventory Owned stock (or Yen for Police Station)
 * - Releases its reservation
 * - Marks the item globally Owned
 * - Updates the target member's plan status (Equipped or Owned)
 * - Optionally equips it to the target member in one action
 */
export function executeCraftAndOwn(
  state: PlannerState,
  gearId: string,
  targetMemberId: MemberId,
  equipNow: boolean
): { state: PlannerState; ok: boolean; error?: string } {
  const gear = getGearById(state.gear, gearId);
  const member = state.members.find((m) => m.id === targetMemberId);
  if (!gear || !member) {
    return { state, ok: false, error: 'Gear or target member not found.' };
  }
  if (!isMemberEligibleForGear(member, gear)) {
    return {
      state,
      ok: false,
      error: `${member.name} cannot equip ${gear.name}.`,
    };
  }

  const reqs = getGearMaterialRequirements(gear);
  let nextResources = state.resources;
  let nextYen = state.yen;

  if (gear.source === 'Mayoido Antiques') {
    const ownedMap = new Map(state.resources.map((r) => [r.id, r.owned]));
    for (const req of reqs) {
      const current = ownedMap.get(req.resourceId) ?? 0;
      if (current < req.quantity) {
        const resName = state.resources.find((r) => r.id === req.resourceId)?.name ?? 'material';
        return {
          state,
          ok: false,
          error: `Insufficient ${resName} (need ${req.quantity}, own ${current}).`,
        };
      }
    }

    const reqMap = new Map(reqs.map((r) => [r.resourceId, r.quantity]));
    nextResources = state.resources.map((res) => {
      const deduct = reqMap.get(res.id);
      if (!deduct) return res;
      return {
        ...res,
        owned: Math.max(0, res.owned - deduct),
      };
    });
  } else if (gear.source === 'Tatsumi Police Station' && gear.priceYen != null) {
    if (state.yen < gear.priceYen) {
      return {
        state,
        ok: false,
        error: `Insufficient Yen (need ${formatYen(gear.priceYen)}, have ${formatYen(state.yen)}).`,
      };
    }
    nextYen = clampYen(state.yen - gear.priceYen);
  }

  // Release reservation for this gear
  let nextState: PlannerState = {
    ...state,
    yen: nextYen,
    resources: nextResources,
    reservedGearIds: state.reservedGearIds.filter((id) => id !== gearId),
    gear: state.gear.map((g) => (g.id === gearId ? { ...g, owned: true } : g)),
  };

  // Update target member's status & optionally equip
  if (equipNow) {
    nextState = equipGearForMember(nextState, gearId, targetMemberId);
  } else {
    nextState = setMemberPlanStatus(nextState, gearId, targetMemberId, 'Owned');
  }

  // Prune any OTHER reservations whose requirements can no longer be covered after stock deduction
  const postOwned = new Map(nextState.resources.map((r) => [r.id, r.owned]));
  const keptReserved: string[] = [];
  for (const rId of nextState.reservedGearIds) {
    const rGear = getGearById(nextState.gear, rId);
    if (!rGear) continue;
    const rReqs = getGearMaterialRequirements(rGear);
    const fits = rReqs.every((req) => (postOwned.get(req.resourceId) ?? 0) >= req.quantity);
    if (fits) {
      keptReserved.push(rId);
      for (const req of rReqs) {
        postOwned.set(req.resourceId, (postOwned.get(req.resourceId) ?? 0) - req.quantity);
      }
    }
  }

  return {
    state: {
      ...nextState,
      reservedGearIds: keptReserved,
    },
    ok: true,
  };
}

export function serializePlannerState(state: PlannerState): string {
  return JSON.stringify(state, null, 2);
}

export function parseAndValidateImport(
  rawJson: string
): { ok: true; state: PlannerState } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'JSON root must be an object.' };
    }
    if (!Array.isArray(parsed.members) || parsed.members.length !== 9) {
      return { ok: false, error: 'Invalid SEES member roster (expected 9 members).' };
    }
    if (!Array.isArray(parsed.resources)) {
      return { ok: false, error: 'Missing resources array.' };
    }
    if (!Array.isArray(parsed.gear)) {
      return { ok: false, error: 'Missing gear catalog array.' };
    }
    if (!parsed.plans || typeof parsed.plans !== 'object') {
      return { ok: false, error: 'Missing plans object.' };
    }

    // Enforce hygiene rules on imported data
    const cleanMembers: SeesMember[] = parsed.members.map((m: SeesMember) => ({
      ...m,
      level: Math.min(99, Math.max(1, Math.round(Number(m.level) || 1))),
      equipped: {
        Weapon: m.id === 'fuuka' || m.isNavigator ? null : (m.equipped?.Weapon ?? null),
        Armor: m.equipped?.Armor ?? null,
        Footwear:
          m.id === 'koromaru' || m.tags?.includes('koromaru')
            ? null
            : (m.equipped?.Footwear ?? null),
        Accessory: m.equipped?.Accessory ?? null,
      },
    }));

    const cleanResources = parsed.resources.map((r: PlannerState['resources'][number]) => ({
      ...r,
      owned: Math.max(0, Math.round(Number(r.owned) || 0)),
      buyCostYen: sanitizeOptionalNumber(r.buyCostYen),
      sourceNote: r.sourceNote?.trim() ? r.sourceNote.trim() : null,
    }));

    const cleanGear: GearItem[] = parsed.gear.map((g: GearItem) =>
      normalizeMayoidoBaseModel(
        {
          ...g,
          atk: g.slot === 'Weapon' ? sanitizeOptionalNumber(g.atk) : null,
          acc: g.slot === 'Weapon' ? sanitizeOptionalNumber(g.acc) : null,
          def: g.slot === 'Armor' ? sanitizeOptionalNumber(g.def) : null,
          ev: g.slot === 'Footwear' ? sanitizeOptionalNumber(g.ev) : null,
          effect: normalizeEffect(g.effect),
          priceYen:
            g.source === 'Tatsumi Police Station' ? sanitizeOptionalNumber(g.priceYen) : null,
          memberIds:
            g.slot === 'Weapon'
              ? (g.memberIds ?? []).filter((id) => id !== 'fuuka')
              : undefined,
          restriction:
            g.slot === 'Footwear' && g.restriction === 'Koromaru Only'
              ? 'All Humans'
              : g.restriction,
          owned: Boolean(g.owned),
        },
        cleanResources
      )
    );

    return {
      ok: true,
      state: {
        version: Number(parsed.version) || 1,
        yen: clampYen(Number(parsed.yen) || 0),
        members: cleanMembers,
        resources: cleanResources,
        gear: cleanGear,
        plans: parsed.plans,
        reservedGearIds: Array.isArray(parsed.reservedGearIds)
          ? parsed.reservedGearIds.filter((x: unknown) => typeof x === 'string')
          : [],
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? `Invalid JSON: ${err.message}` : 'Could not parse JSON.',
    };
  }
}
