import {
  compareGearForMember,
  getEligibleMembers,
  getGearMaterialRequirements,
  getMemberEquippedGear,
  getMemberTotals,
  getPlanStatus,
  isPoliceGearAffordable,
  normalizeEffect,
  solveCraftability,
} from './plannerLogic';
import {
  CraftabilitySolverResult,
  GearItem,
  MemberId,
  PlannerState,
  ResourceItem,
  SeesMember,
} from './types';

export type CsvExportMode =
  | 'priority-brief'
  | 'roster-detail'
  | 'stock-ledger'
  | 'full-catalog';

export interface CsvExportOptions {
  mode: CsvExportMode;
  includeUnusedZeroStock: boolean;
}

export interface CsvExportResult {
  csv: string;
  filename: string;
  rowCount: number;
  memberCount: number;
  materialCount: number;
  omittedZeroStockCount: number;
  gearCount: number;
  byteSize: number;
}

/**
 * RFC 4180 CSV cell escaping. Normalizes embedded newlines to single spaces so
 * every exported record occupies exactly one line.
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value).replace(/\r?\n+/g, ' ');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsvLine(cells: (string | number | null | undefined)[]): string {
  return cells.map(escapeCsvCell).join(',');
}

function formatSigned(delta: number): string {
  return delta >= 0 ? `+${delta}` : `${delta}`;
}

function formatGearStats(gear: GearItem): string {
  if (gear.slot === 'Weapon') {
    const parts: string[] = [];
    if (gear.atk != null) parts.push(`ATK ${gear.atk}`);
    if (gear.acc != null) parts.push(`ACC ${gear.acc}`);
    return parts.join(' / ');
  }
  if (gear.slot === 'Armor') {
    return gear.def != null ? `DEF ${gear.def}` : '';
  }
  if (gear.slot === 'Footwear') {
    return gear.ev != null ? `EV ${gear.ev}` : '';
  }
  return 'Accessory';
}

function formatGearCost(
  gear: GearItem,
  resourceNameById: Map<string, string>
): string {
  if (gear.source === 'Tatsumi Police Station') {
    return gear.priceYen != null ? `${gear.priceYen.toLocaleString('en-US')} Yen` : 'Price N/A';
  }
  if (gear.source === 'Mayoido Antiques') {
    const reqs = getGearMaterialRequirements(gear);
    if (reqs.length === 0) return 'No materials';
    return reqs
      .map((req) => `${req.quantity}x ${resourceNameById.get(req.resourceId) ?? req.resourceId}`)
      .join('; ');
  }
  return 'Baseline';
}

function formatMemberDelta(
  state: PlannerState,
  gear: GearItem,
  member: SeesMember
): string {
  const cmp = compareGearForMember(state, gear, member);
  if (!cmp) return member.name;

  const vsName = cmp.currentGear ? cmp.currentGear.name : 'Empty';
  if (gear.slot === 'Weapon') {
    const atkStr = cmp.atkDelta != null ? `ATK ${formatSigned(cmp.atkDelta)}` : '';
    const accStr = cmp.accDelta != null ? `ACC ${formatSigned(cmp.accDelta)}` : '';
    const statPart = [atkStr, accStr].filter(Boolean).join(' ');
    return `${member.name} (Lv${member.level}): ${statPart} vs ${vsName}`;
  }
  if (gear.slot === 'Armor') {
    const defStr = cmp.defDelta != null ? `DEF ${formatSigned(cmp.defDelta)}` : 'DEF +0';
    return `${member.name} (Lv${member.level}): ${defStr} vs ${vsName}`;
  }
  if (gear.slot === 'Footwear') {
    const evStr = cmp.evDelta != null ? `EV ${formatSigned(cmp.evDelta)}` : 'EV +0';
    return `${member.name} (Lv${member.level}): ${evStr} vs ${vsName}`;
  }
  const currentEff = cmp.currentEffect ? ` (${cmp.currentEffect})` : '';
  return `${member.name} (Lv${member.level}): vs ${vsName}${currentEff}`;
}

function formatUnplannedUpgradeSummary(state: PlannerState, gear: GearItem): string {
  const eligible = getEligibleMembers(state.members, gear);
  if (eligible.length === 0) return 'None';
  if (eligible.length === 1) {
    return formatMemberDelta(state, gear, eligible[0]);
  }

  const label = gear.slot === 'Accessory' ? 'All SEES' : (gear.restriction ?? 'All');
  const comparisons = eligible
    .map((m) => compareGearForMember(state, gear, m))
    .filter((c): c is NonNullable<typeof c> => c !== null);

  if (gear.slot === 'Armor') {
    const sorted = [...comparisons].sort((a, b) => (b.defDelta ?? 0) - (a.defDelta ?? 0));
    const best = sorted[0];
    const worst = sorted[sorted.length - 1];
    if (best && worst) {
      const range =
        best.defDelta === worst.defDelta
          ? `DEF ${formatSigned(best.defDelta ?? 0)}`
          : `DEF ${formatSigned(worst.defDelta ?? 0)} to ${formatSigned(best.defDelta ?? 0)}`;
      return `${label} (${eligible.length}): ${range} (best ${best.memberName})`;
    }
  }
  if (gear.slot === 'Footwear') {
    const sorted = [...comparisons].sort((a, b) => (b.evDelta ?? 0) - (a.evDelta ?? 0));
    const best = sorted[0];
    const worst = sorted[sorted.length - 1];
    if (best && worst) {
      const range =
        best.evDelta === worst.evDelta
          ? `EV ${formatSigned(best.evDelta ?? 0)}`
          : `EV ${formatSigned(worst.evDelta ?? 0)} to ${formatSigned(best.evDelta ?? 0)}`;
      return `${label} (${eligible.length}): ${range} (best ${best.memberName})`;
    }
  }
  return `${label} (${eligible.length} eligible)`;
}

function formatReadiness(
  state: PlannerState,
  solver: CraftabilitySolverResult,
  gear: GearItem,
  planKind: 'Craft' | 'Maybe' | 'Shop',
  resourceNameById: Map<string, string>
): string {
  if (gear.source === 'Tatsumi Police Station') {
    if (isPoliceGearAffordable(gear, state.yen)) {
      return 'Affordable now';
    }
    const needMore = Math.max(0, (gear.priceYen ?? 0) - state.yen);
    return `Need ${needMore.toLocaleString('en-US')} more Yen`;
  }

  if (planKind === 'Craft') {
    const cand = solver.craftCandidates.find((c) => c.gear.id === gear.id);
    if (cand) {
      if (cand.isReserved && cand.canCraftNow) return 'Reserved (Ready)';
      if (cand.fitsAlone) return 'Ready now';
      const missing = cand.isReserved ? cand.missingFromOwned : cand.missingFromFree;
      if (missing.length > 0) {
        const list = missing
          .map((m) => `${m.missing}x ${resourceNameById.get(m.resourceId) ?? m.resourceId}`)
          .join('; ');
        return `Missing: ${list}`;
      }
    }
  }

  // Maybe or unowned shop item: compare against current Free stock
  const reqs = getGearMaterialRequirements(gear);
  const missing: string[] = [];
  for (const req of reqs) {
    const free = solver.accountingByResourceId[req.resourceId]?.free ?? 0;
    if (free < req.quantity) {
      missing.push(
        `${req.quantity - free}x ${resourceNameById.get(req.resourceId) ?? req.resourceId}`
      );
    }
  }
  if (missing.length === 0) return 'Fits Free stock';
  return `Missing: ${missing.join('; ')}`;
}

interface MaterialUsageEntry {
  gearName: string;
  kind: 'Craft' | 'Maybe';
  quantity: number;
}

function buildMaterialUsageMap(
  state: PlannerState,
  solver: CraftabilitySolverResult
): Map<string, MaterialUsageEntry[]> {
  const usage = new Map<string, MaterialUsageEntry[]>();

  const pushUsage = (gear: GearItem, kind: 'Craft' | 'Maybe') => {
    const reqs = getGearMaterialRequirements(gear);
    for (const req of reqs) {
      const list = usage.get(req.resourceId) ?? [];
      list.push({ gearName: gear.name, kind, quantity: req.quantity });
      usage.set(req.resourceId, list);
    }
  };

  for (const cand of solver.craftCandidates) {
    pushUsage(cand.gear, 'Craft');
  }
  for (const maybe of solver.maybeCandidates) {
    pushUsage(maybe.gear, 'Maybe');
  }

  return usage;
}

function buildSortedMaterialRows(
  state: PlannerState,
  solver: CraftabilitySolverResult,
  usageMap: Map<string, MaterialUsageEntry[]>,
  includeUnusedZeroStock: boolean
): { included: ResourceItem[]; omittedCount: number } {
  const included: ResourceItem[] = [];
  let omittedCount = 0;

  for (const res of state.resources) {
    const acct = solver.accountingByResourceId[res.id];
    const owned = acct?.owned ?? res.owned;
    const planNeed = acct?.planNeed ?? 0;
    const hasMaybeUsage = (usageMap.get(res.id)?.length ?? 0) > 0;
    const isActiveOrOwned = owned > 0 || planNeed > 0 || hasMaybeUsage;

    if (includeUnusedZeroStock || isActiveOrOwned) {
      included.push(res);
    } else {
      omittedCount += 1;
    }
  }

  included.sort((a, b) => {
    const acctA = solver.accountingByResourceId[a.id];
    const acctB = solver.accountingByResourceId[b.id];
    const shortA = acctA?.short ?? 0;
    const shortB = acctB?.short ?? 0;
    if (shortB !== shortA) return shortB - shortA;

    const needA = acctA?.planNeed ?? 0;
    const needB = acctB?.planNeed ?? 0;
    if (needB !== needA) return needB - needA;

    const usageA = usageMap.get(a.id)?.length ?? 0;
    const usageB = usageMap.get(b.id)?.length ?? 0;
    if (usageB !== usageA) return usageB - usageA;

    const ownedA = acctA?.owned ?? a.owned;
    const ownedB = acctB?.owned ?? b.owned;
    if (ownedB !== ownedA) return ownedB - ownedA;

    return a.name.localeCompare(b.name);
  });

  return { included, omittedCount };
}

function formatMaterialRow(
  res: ResourceItem,
  solver: CraftabilitySolverResult,
  usageMap: Map<string, MaterialUsageEntry[]>,
  includeShortageCostCol: boolean
): string {
  const acct = solver.accountingByResourceId[res.id] ?? {
    owned: res.owned,
    planNeed: 0,
    reserved: 0,
    free: res.owned,
    short: 0,
  };

  const usedBy = (usageMap.get(res.id) ?? [])
    .map((u) => `${u.gearName} (${u.kind} x${u.quantity})`)
    .join('; ');

  const shortageCost =
    res.buyCostYen != null && acct.short > 0 ? res.buyCostYen * acct.short : '';

  if (includeShortageCostCol) {
    return toCsvLine([
      res.name,
      res.category,
      acct.owned,
      acct.planNeed,
      acct.reserved,
      acct.free,
      acct.short,
      res.buyCostYen ?? '',
      shortageCost,
      res.sourceNote ?? '',
      usedBy,
    ]);
  }

  return toCsvLine([
    res.name,
    res.category,
    acct.owned,
    acct.planNeed,
    acct.reserved,
    acct.free,
    acct.short,
    res.buyCostYen ?? '',
    res.sourceNote ?? '',
    usedBy,
  ]);
}

function buildPriorityGearLines(
  state: PlannerState,
  solver: CraftabilitySolverResult,
  resourceNameById: Map<string, string>,
  includeUnownedShop: boolean
): { lines: string[]; gearCount: number } {
  const lines: string[] = [];
  const includedGearIds = new Set<string>();
  const memberById = new Map(state.members.map((m) => [m.id, m]));

  const pushPlannedGear = (
    gear: GearItem,
    memberIds: MemberId[],
    kind: 'Craft' | 'Maybe',
    isReserved: boolean
  ) => {
    includedGearIds.add(gear.id);
    const planLabel = kind === 'Craft' && isReserved ? 'Craft (Reserved)' : kind;
    const targets = memberIds
      .map((id) => memberById.get(id))
      .filter((m): m is SeesMember => Boolean(m))
      .map((m) => formatMemberDelta(state, gear, m))
      .join('; ');

    lines.push(
      toCsvLine([
        gear.name,
        planLabel,
        formatReadiness(state, solver, gear, kind, resourceNameById),
        gear.slot,
        gear.source,
        formatGearCost(gear, resourceNameById),
        formatGearStats(gear),
        normalizeEffect(gear.effect) ?? '',
        targets,
        gear.notes ?? '',
      ])
    );
  };

  // Sort Craft candidates: Reserved first, then Fits Alone, then alphabetical
  const sortedCraft = [...solver.craftCandidates].sort((a, b) => {
    if (a.isReserved !== b.isReserved) return a.isReserved ? -1 : 1;
    if (a.fitsAlone !== b.fitsAlone) return a.fitsAlone ? -1 : 1;
    return a.gear.name.localeCompare(b.gear.name);
  });

  for (const cand of sortedCraft) {
    pushPlannedGear(cand.gear, cand.memberIds, 'Craft', cand.isReserved);
  }

  const sortedMaybe = [...solver.maybeCandidates].sort((a, b) =>
    a.gear.name.localeCompare(b.gear.name)
  );
  for (const maybe of sortedMaybe) {
    if (includedGearIds.has(maybe.gear.id)) continue;
    pushPlannedGear(maybe.gear, maybe.memberIds, 'Maybe', false);
  }

  if (includeUnownedShop) {
    const shopGear = state.gear
      .filter(
        (g) =>
          !includedGearIds.has(g.id) &&
          !g.owned &&
          (g.source === 'Mayoido Antiques' || g.source === 'Tatsumi Police Station')
      )
      .sort((a, b) => {
        if (a.source !== b.source) return a.source.localeCompare(b.source);
        if (a.slot !== b.slot) return a.slot.localeCompare(b.slot);
        return a.name.localeCompare(b.name);
      });

    for (const gear of shopGear) {
      // Skip items explicitly marked Skip by all eligible members
      const eligible = getEligibleMembers(state.members, gear);
      const allSkipped =
        eligible.length > 0 &&
        eligible.every((m) => getPlanStatus(state, gear.id, m.id) === 'Skip');
      if (allSkipped) continue;

      includedGearIds.add(gear.id);
      lines.push(
        toCsvLine([
          gear.name,
          'Unplanned Shop',
          formatReadiness(state, solver, gear, 'Shop', resourceNameById),
          gear.slot,
          gear.source,
          formatGearCost(gear, resourceNameById),
          formatGearStats(gear),
          normalizeEffect(gear.effect) ?? '',
          formatUnplannedUpgradeSummary(state, gear),
          gear.notes ?? '',
        ])
      );
    }
  }

  return { lines, gearCount: includedGearIds.size };
}

const ROSTER_DETAIL_HEADER = [
  'Member',
  'Full Name',
  'Arcana',
  'Level',
  'Weapon Type',
  'Weapon',
  'Armor',
  'Footwear',
  'Accessory',
  'ATK',
  'ACC',
  'DEF',
  'EV',
  'Active Passives',
  'Planned Gear (Craft / Maybe)',
];

function buildMemberPlannedSummary(
  memberId: MemberId,
  solver: CraftabilitySolverResult
): string {
  const entries: string[] = [];
  for (const cand of solver.craftCandidates) {
    if (cand.memberIds.includes(memberId)) {
      const label = cand.isReserved ? 'Craft - Reserved' : 'Craft';
      entries.push(`${cand.gear.name} (${label})`);
    }
  }
  for (const maybe of solver.maybeCandidates) {
    if (maybe.memberIds.includes(memberId)) {
      entries.push(`${maybe.gear.name} (Maybe)`);
    }
  }
  return entries.join('; ');
}

function buildPartyLoadoutLines(
  state: PlannerState,
  solver: CraftabilitySolverResult
): string[] {
  return state.members.map((member) => {
    const isNav = member.id === 'fuuka' || Boolean(member.isNavigator);
    const isKoromaru = member.id === 'koromaru' || member.tags.includes('koromaru');
    const weapon = getMemberEquippedGear(member, 'Weapon', state.gear);
    const armor = getMemberEquippedGear(member, 'Armor', state.gear);
    const footwear = getMemberEquippedGear(member, 'Footwear', state.gear);
    const accessory = getMemberEquippedGear(member, 'Accessory', state.gear);
    const totals = getMemberTotals(member, state.gear);
    const passives = totals.effects
      .map((e) => `${e.slot}: ${e.effect}`)
      .join('; ');
    const planned = buildMemberPlannedSummary(member.id, solver);

    return toCsvLine([
      member.name,
      member.fullName,
      member.arcana,
      member.level,
      member.weaponType,
      isNav ? 'N/A (Navigator)' : (weapon?.name ?? 'Empty'),
      armor?.name ?? 'Empty',
      isKoromaru ? 'N/A' : (footwear?.name ?? 'Empty'),
      accessory?.name ?? 'Empty',
      totals.atk ?? '',
      totals.acc ?? '',
      totals.def,
      totals.ev ?? '',
      passives,
      planned,
    ]);
  });
}

export function buildPlannerCsvExport(
  state: PlannerState,
  options: CsvExportOptions,
  existingSolver?: CraftabilitySolverResult,
  dateStamp: string = new Date().toISOString().slice(0, 10)
): CsvExportResult {
  const solver = existingSolver ?? solveCraftability(state);
  const resourceNameById = new Map(state.resources.map((r) => [r.id, r.name]));

  if (options.mode === 'roster-detail') {
    const lines = [
      toCsvLine(ROSTER_DETAIL_HEADER),
      ...buildPartyLoadoutLines(state, solver),
    ];
    const csv = lines.join('\r\n');
    return {
      csv,
      filename: `sees-roster-detail-${dateStamp}.csv`,
      rowCount: state.members.length,
      memberCount: state.members.length,
      materialCount: 0,
      omittedZeroStockCount: 0,
      gearCount: 0,
      byteSize: new TextEncoder().encode(csv).length,
    };
  }

  const usageMap = buildMaterialUsageMap(state, solver);
  const { included: materials, omittedCount } = buildSortedMaterialRows(
    state,
    solver,
    usageMap,
    options.includeUnusedZeroStock
  );

  const lines: string[] = [];
  let gearCount = 0;

  if (options.mode === 'stock-ledger') {
    lines.push(
      toCsvLine([
        'Material',
        'Category',
        'Owned',
        'Plan Need',
        'Reserved',
        'Free',
        'Short',
        'Unit Buy Cost (Yen)',
        'Shortage Cost (Yen)',
        'Where to Get',
        'Used By (Craft / Maybe)',
      ])
    );

    for (const res of materials) {
      lines.push(formatMaterialRow(res, solver, usageMap, true));
    }

    const csv = lines.join('\r\n');
    return {
      csv,
      filename: `sees-stock-ledger-${dateStamp}.csv`,
      rowCount: materials.length,
      memberCount: 0,
      materialCount: materials.length,
      omittedZeroStockCount: omittedCount,
      gearCount: 0,
      byteSize: new TextEncoder().encode(csv).length,
    };
  }

  // Priority Brief or Full Catalog + Stock
  const includeUnownedShop = options.mode === 'full-catalog';
  const gearBlock = buildPriorityGearLines(state, solver, resourceNameById, includeUnownedShop);
  gearCount = gearBlock.gearCount;

  // Section 1: Compact Summary
  lines.push('# SUMMARY');
  lines.push(
    toCsvLine([
      'Yen Budget',
      'Planned Craft',
      'Planned Maybe',
      'Reserved',
      'Max Simultaneous Crafts Now',
      'Shortage Materials',
    ])
  );
  lines.push(
    toCsvLine([
      state.yen,
      solver.totalCraftCandidates,
      solver.maybeCandidates.length,
      solver.reservedCount,
      solver.totalFitCount,
      solver.shortageChips.length,
    ])
  );

  // Section 2: Current SEES Roster Detail (always included in brief & full catalog)
  lines.push('');
  lines.push('# SEES CURRENT ROSTER DETAIL');
  lines.push(toCsvLine(ROSTER_DETAIL_HEADER));
  lines.push(...buildPartyLoadoutLines(state, solver));

  // Section 3: Priority / Candidate Gear
  lines.push('');
  lines.push(
    includeUnownedShop
      ? '# GEAR PRIORITIES & UNOWNED SHOP OPTIONS'
      : '# PRIORITY GEAR (CRAFT & MAYBE)'
  );
  lines.push(
    toCsvLine([
      'Gear',
      'Plan Status',
      'Readiness',
      'Slot',
      'Shop',
      'Cost / Materials',
      'Stats',
      'Effect',
      'Target & Upgrade vs Equipped',
      'Notes',
    ])
  );
  lines.push(...gearBlock.lines);

  // Section 4: Material Stock & Where to Get Them
  lines.push('');
  lines.push('# MATERIAL STOCK & HOW TO GET');
  lines.push(
    toCsvLine([
      'Material',
      'Category',
      'Owned',
      'Plan Need',
      'Reserved',
      'Free',
      'Short',
      'Buy Cost (Yen)',
      'Where to Get',
      'Used By (Craft / Maybe)',
    ])
  );
  for (const res of materials) {
    lines.push(formatMaterialRow(res, solver, usageMap, false));
  }

  const csv = lines.join('\r\n');
  const dataRows = 1 + state.members.length + gearCount + materials.length;

  return {
    csv,
    filename:
      options.mode === 'full-catalog'
        ? `sees-full-catalog-${dateStamp}.csv`
        : `sees-priority-brief-${dateStamp}.csv`,
    rowCount: dataRows,
    memberCount: state.members.length,
    materialCount: materials.length,
    omittedZeroStockCount: omittedCount,
    gearCount,
    byteSize: new TextEncoder().encode(csv).length,
  };
}
