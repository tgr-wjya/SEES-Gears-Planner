import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAsRefinedCatalogUpdate,
  applyCatalogUpdates,
  createSeedState,
} from './seedData';
import {
  clampYen,
  compareGearForMember,
  equipGearForMember,
  executeCraftAndOwn,
  filterArmoryGear,
  getEligibleMembers,
  getMemberTotals,
  isMemberEligibleForGear,
  matchesBaseModelFilter,
  normalizeEffect,
  normalizeMayoidoBaseModel,
  parseAndValidateImport,
  serializePlannerState,
  setMemberPlanStatus,
  solveCraftability,
  solveMaxAdditionalSimultaneous,
  toggleReserveGear,
} from './plannerLogic';
import { GearItem } from './types';

test('Fuuka can never equip any Weapon even if explicitly listed in memberIds', () => {
  const state = createSeedState();
  const fuuka = state.members.find((m) => m.id === 'fuuka')!;
  const hackedWeapon: GearItem = {
    id: 'test-weapon',
    name: 'Test Blade',
    slot: 'Weapon',
    source: 'Equipped Baseline',
    memberIds: ['mc', 'fuuka'],
    atk: 200,
    acc: 95,
    owned: true,
  };

  assert.equal(isMemberEligibleForGear(fuuka, hackedWeapon), false);
  const eligibleIds = getEligibleMembers(state.members, hackedWeapon).map((m) => m.id);
  assert.deepEqual(eligibleIds, ['mc']);

  // Fuuka CAN equip Female / All Humans / All armor, footwear, and any accessory
  const armor = state.gear.find((g) => g.id === 'may-armor-of-light')!;
  const accessory = state.gear.find((g) => g.id === 'may-barbaric-bracers')!;
  assert.equal(isMemberEligibleForGear(fuuka, armor), true);
  assert.equal(isMemberEligibleForGear(fuuka, accessory), true);
});

test('Armor and Footwear restrictions resolve accurately across human, gender, Aigis, and Koromaru', () => {
  const state = createSeedState();

  const maleArmor = state.gear.find((g) => g.id === 'pol-titanium-plate')!;
  assert.deepEqual(
    getEligibleMembers(state.members, maleArmor).map((m) => m.id),
    ['mc', 'junpei', 'akihiko', 'ken']
  );

  const femaleShoes = state.gear.find((g) => g.id === 'may-swan-legs')!;
  assert.deepEqual(
    getEligibleMembers(state.members, femaleShoes).map((m) => m.id),
    ['yukari', 'mitsuru', 'fuuka']
  );

  const aigisArmor = state.gear.find((g) => g.id === 'may-soul-of-athena')!;
  assert.deepEqual(
    getEligibleMembers(state.members, aigisArmor).map((m) => m.id),
    ['aigis']
  );

  const koroArmor = state.gear.find((g) => g.id === 'may-aura-dog-suit')!;
  assert.deepEqual(
    getEligibleMembers(state.members, koroArmor).map((m) => m.id),
    ['koromaru']
  );

  const allHumans = state.gear.find((g) => g.id === 'may-armor-of-light')!;
  assert.deepEqual(
    getEligibleMembers(state.members, allHumans).map((m) => m.id),
    ['mc', 'yukari', 'junpei', 'akihiko', 'mitsuru', 'ken', 'fuuka']
  );
});

test('Data hygiene normalizes dash effects to null and clamps Yen budget', () => {
  assert.equal(normalizeEffect('-'), null);
  assert.equal(normalizeEffect('  -  '), null);
  assert.equal(normalizeEffect('—'), null);
  assert.equal(normalizeEffect('   '), null);
  assert.equal(normalizeEffect('Auto-Tarukaja'), 'Auto-Tarukaja');

  assert.equal(clampYen(-500), 0);
  assert.equal(clampYen(123456), 123456);
  assert.equal(clampYen(2_000_000_000), 999_999_999);
});

test('Live stat comparison computes accurate deltas and effect transitions', () => {
  const state = createSeedState();
  const mc = state.members.find((m) => m.id === 'mc')!;
  const balmung = state.gear.find((g) => g.id === 'may-balmung')!; // ATK 315, ACC 96 vs Blessed Blade ATK 228, ACC 94

  const cmp = compareGearForMember(state, balmung, mc);
  assert.ok(cmp);
  assert.equal(cmp.atkDelta, 87);
  assert.equal(cmp.accDelta, 2);
  assert.equal(cmp.currentEffect, '+2 Mag');
  assert.equal(cmp.candidateEffect, 'Auto-Tarukaja, +5 Str');
});

test('Per-member plan isolation: updating shared gear for one member never affects other eligible members', () => {
  let state = createSeedState();
  // Reset plans on shared Armor of Light
  state = { ...state, plans: {} };

  state = setMemberPlanStatus(state, 'may-armor-of-light', 'mc', 'Craft');
  assert.equal(state.plans['may-armor-of-light']?.mc, 'Craft');
  assert.equal(state.plans['may-armor-of-light']?.yukari, undefined);
  assert.equal(state.plans['may-armor-of-light']?.mitsuru, undefined);
  assert.equal(state.plans['may-armor-of-light']?.junpei, undefined);

  // Setting Maybe for Mitsuru leaves MC as Craft and others untouched
  state = setMemberPlanStatus(state, 'may-armor-of-light', 'mitsuru', 'Maybe');
  assert.equal(state.plans['may-armor-of-light']?.mc, 'Craft');
  assert.equal(state.plans['may-armor-of-light']?.mitsuru, 'Maybe');
  assert.equal(state.plans['may-armor-of-light']?.yukari, undefined);
});

test('Shared Craft gear only counts once in material accounting and Maybe stays uncounted', () => {
  let state = createSeedState();
  state = {
    ...state,
    plans: {
      'may-armor-of-light': { mc: 'Craft', yukari: 'Craft', mitsuru: 'Craft' },
      'may-lucifers-blade': { mc: 'Maybe' }, // Needs Lucifer's Heart & 3 Diamond - must NOT count!
    },
    reservedGearIds: [],
  };

  const solver = solveCraftability(state);
  assert.equal(solver.totalCraftCandidates, 1);
  assert.equal(solver.maybeCandidates.length, 1);
  // Armor of Light needs 1 Nihil Cloth, 2 Diamond, 2 Ruby, 2 Sapphire (NOT 3x!)
  assert.equal(solver.accountingByResourceId['bm-nihil-cloth'].planNeed, 1);
  assert.equal(solver.accountingByResourceId['res-diamond'].planNeed, 2);
  assert.equal(solver.accountingByResourceId['hv-lucifer-heart'].planNeed, 0);
});

test('Exact branch-and-bound solver finds true maximum simultaneous crafts over greedy traps', () => {
  // Trap scenario:
  // Stock: 2 Ruby, 2 Sapphire
  // Item A needs 2 Ruby + 2 Sapphire (consumes everything -> count 1)
  // Item B needs 2 Ruby
  // Item C needs 2 Sapphire
  // Optimal simultaneous count is 2 (B + C), NOT 1 (A).
  const result = solveMaxAdditionalSimultaneous(
    [
      {
        gearId: 'A',
        requirements: [
          { resourceId: 'ruby', quantity: 2 },
          { resourceId: 'sapphire', quantity: 2 },
        ],
      },
      {
        gearId: 'B',
        requirements: [{ resourceId: 'ruby', quantity: 2 }],
      },
      {
        gearId: 'C',
        requirements: [{ resourceId: 'sapphire', quantity: 2 }],
      },
    ],
    { ruby: 2, sapphire: 2 }
  );

  assert.equal(result.maxCount, 2);
  assert.deepEqual(result.chosenGearIds.sort(), ['B', 'C']);
});

test('Explicit reservation reduces Free stock and updates Fits Alone / solver totals', () => {
  const initial = createSeedState();
  const before = solveCraftability(initial);
  const rubyBefore = before.accountingByResourceId['res-ruby'];
  assert.equal(rubyBefore.reserved, 0);
  assert.equal(rubyBefore.free, rubyBefore.owned);

  // Reserve Balmung (requires 1 Nihil Blade, 2 Ruby, 1 Diamond, 2 Opal)
  const reservedRes = toggleReserveGear(initial, 'may-balmung');
  assert.equal(reservedRes.changed, true);

  const after = solveCraftability(reservedRes.state);
  assert.equal(after.reservedCount, 1);
  assert.equal(after.accountingByResourceId['res-ruby'].reserved, 2);
  assert.equal(after.accountingByResourceId['res-ruby'].free, rubyBefore.owned - 2);
  assert.equal(after.accountingByResourceId['bm-nihil-blade'].reserved, 1);

  // Release Balmung restores Free stock
  const releasedRes = toggleReserveGear(reservedRes.state, 'may-balmung');
  assert.equal(releasedRes.changed, true);
  const afterRelease = solveCraftability(releasedRes.state);
  assert.equal(afterRelease.reservedCount, 0);
  assert.equal(afterRelease.accountingByResourceId['res-ruby'].reserved, 0);
});

test('Atomic Craft Completion deducts stock, releases reservation, marks Owned, and optionally equips', () => {
  let state = createSeedState();
  const reserve = toggleReserveGear(state, 'may-balmung');
  assert.equal(reserve.changed, true);
  state = reserve.state;

  const prevRuby = state.resources.find((r) => r.id === 'res-ruby')!.owned;
  const prevBlade = state.resources.find((r) => r.id === 'bm-nihil-blade')!.owned;

  const crafted = executeCraftAndOwn(state, 'may-balmung', 'mc', true);
  assert.equal(crafted.ok, true);

  const next = crafted.state;
  // Materials deducted
  assert.equal(next.resources.find((r) => r.id === 'res-ruby')!.owned, prevRuby - 2);
  assert.equal(next.resources.find((r) => r.id === 'bm-nihil-blade')!.owned, prevBlade - 1);
  // Reservation released
  assert.equal(next.reservedGearIds.includes('may-balmung'), false);
  // Globally Owned
  assert.equal(next.gear.find((g) => g.id === 'may-balmung')!.owned, true);
  // Equipped on MC & totals updated
  const mc = next.members.find((m) => m.id === 'mc')!;
  assert.equal(mc.equipped.Weapon, 'may-balmung');
  assert.equal(next.plans['may-balmung']?.mc, 'Equipped');
  assert.equal(next.plans['base-blessed-blade']?.mc, 'Owned');

  const totals = getMemberTotals(mc, next.gear);
  assert.equal(totals.atk, 315);
});

test('Equip action never equips Weapon to Fuuka and JSON round-trip preserves sanitized state', () => {
  const state = createSeedState();
  const attempt = equipGearForMember(state, 'base-blessed-blade', 'fuuka');
  const fuuka = attempt.members.find((m) => m.id === 'fuuka')!;
  assert.equal(fuuka.equipped.Weapon, null);

  const json = serializePlannerState(state);
  const imported = parseAndValidateImport(json);
  assert.equal(imported.ok, true);
  if (imported.ok) {
    assert.equal(imported.state.members.length, 9);
    assert.equal(imported.state.yen, state.yen);
  }

  const bad = parseAndValidateImport('{"not":"valid"}');
  assert.equal(bad.ok, false);
});

test('Koromaru can never equip Footwear even with All or Koromaru Only restrictions', () => {
  const state = createSeedState();
  const koromaru = state.members.find((m) => m.id === 'koromaru')!;

  // Starter loadout has no Footwear and EV is null
  assert.equal(koromaru.equipped.Footwear, null);
  assert.equal(getMemberTotals(koromaru, state.gear).ev, null);

  const allFootwear: GearItem = {
    id: 'test-all-boots',
    name: 'Universal Boots',
    slot: 'Footwear',
    source: 'Equipped Baseline',
    restriction: 'All',
    ev: 120,
    owned: true,
  };
  const koroFootwear: GearItem = {
    id: 'test-koro-boots',
    name: 'Dog Boots',
    slot: 'Footwear',
    source: 'Equipped Baseline',
    restriction: 'Koromaru Only',
    ev: 120,
    owned: true,
  };

  assert.equal(isMemberEligibleForGear(koromaru, allFootwear), false);
  assert.equal(isMemberEligibleForGear(koromaru, koroFootwear), false);
  assert.equal(
    getEligibleMembers(state.members, allFootwear).some((m) => m.id === 'koromaru'),
    false
  );
  assert.deepEqual(getEligibleMembers(state.members, koroFootwear), []);

  // Equip attempt is a no-op for Koromaru on Footwear
  const withTestGear = { ...state, gear: [...state.gear, allFootwear] };
  const afterEquip = equipGearForMember(withTestGear, allFootwear.id, 'koromaru');
  assert.equal(
    afterEquip.members.find((m) => m.id === 'koromaru')!.equipped.Footwear,
    null
  );

  // Import sanitizer strips any legacy Footwear equipped on Koromaru
  const legacyPayload = JSON.parse(serializePlannerState(withTestGear));
  const legacyKoro = legacyPayload.members.find((m: { id: string }) => m.id === 'koromaru');
  legacyKoro.equipped.Footwear = allFootwear.id;
  const imported = parseAndValidateImport(JSON.stringify(legacyPayload));
  assert.equal(imported.ok, true);
  if (imported.ok) {
    assert.equal(
      imported.state.members.find((m) => m.id === 'koromaru')!.equipped.Footwear,
      null
    );
  }
});

test('Base Model filter matches Nihil White Model across baseModelId, legacy recipe entries, and duplicate names', () => {
  const state = createSeedState();
  const solver = solveCraftability(state);

  // Seed data: Lucifer's Blade matches Nihil White Model (bm-nihil-white)
  const seedMatches = filterArmoryGear(state, solver, {
    activeShop: 'Mayoido Antiques',
    slotFilter: 'all',
    memberFilter: 'all',
    restrictionFilter: 'all',
    baseModelFilter: 'bm-nihil-white',
    craftableOnly: false,
    affordableOnly: false,
    searchQuery: '',
  });
  assert.deepEqual(
    seedMatches.map((g) => g.id),
    ['may-lucifers-blade']
  );

  // Legacy/custom gear where Nihil White Model was placed inside recipe instead of baseModelId
  const recipePlacedGear: GearItem = {
    id: 'custom-white-sword',
    name: 'Messiah Edge',
    slot: 'Weapon',
    source: 'Mayoido Antiques',
    memberIds: ['mc'],
    atk: 410,
    acc: 99,
    baseModelId: null,
    recipe: [
      { resourceId: 'bm-nihil-white', quantity: 1 },
      { resourceId: 'res-diamond', quantity: 2 },
    ],
    owned: false,
  };

  assert.equal(
    matchesBaseModelFilter(recipePlacedGear, 'bm-nihil-white', state.resources),
    true
  );

  // Normalization promotes Base Model from recipe into baseModelId cleanly
  const normalized = normalizeMayoidoBaseModel(recipePlacedGear, state.resources);
  assert.equal(normalized.baseModelId, 'bm-nihil-white');
  assert.deepEqual(normalized.recipe, [{ resourceId: 'res-diamond', quantity: 2 }]);

  // Duplicate Base Model resource with the same name also matches
  const dupRes = {
    id: 'res-dup-white',
    name: 'Nihil White Model',
    category: 'Base Models' as const,
    owned: 1,
  };
  const resourcesWithDup = [...state.resources, dupRes];
  const lucifer = state.gear.find((g) => g.id === 'may-lucifers-blade')!;
  assert.equal(
    matchesBaseModelFilter(lucifer, dupRes.id, resourcesWithDup),
    true
  );
});

test('All 14 AS Refined Material Mayoido items are present with exact stats/recipes and migrate cleanly from v1 saves', () => {
  const seed = createSeedState();
  const solver = solveCraftability(seed);

  const asRefinedGear = filterArmoryGear(seed, solver, {
    activeShop: 'Mayoido Antiques',
    slotFilter: 'all',
    memberFilter: 'all',
    restrictionFilter: 'all',
    baseModelFilter: 'bm-as-refined-material',
    craftableOnly: false,
    affordableOnly: false,
    searchQuery: '',
  });
  assert.equal(asRefinedGear.length, 14);

  const byName = new Map(asRefinedGear.map((g) => [g.name, g]));
  assert.equal(byName.get('Sabazios')?.atk, 350);
  assert.equal(byName.get('Sabazios')?.acc, 97);
  assert.equal(byName.get('Snow Queen Whip')?.atk, 377);
  assert.equal(byName.get('Pandemonium')?.atk, 400);
  assert.equal(byName.get('Underworld Kunai')?.atk, 330);
  assert.equal(byName.get('Divine Black Tights')?.def, 345);
  assert.equal(byName.get('Fallen Noble Armor')?.def, 345);
  assert.equal(byName.get('Papillon Method')?.def, 360);
  assert.equal(byName.get('Gaia Dog Suit')?.def, 345);
  assert.equal(byName.get('Kugelbein')?.ev, 100);
  assert.equal(byName.get("Soldier's Flag")?.slot, 'Accessory');
  assert.equal(byName.get("Masakado's Hair")?.slot, 'Accessory');
  assert.equal(byName.get('Book of Enoch')?.slot, 'Accessory');
  assert.equal(byName.get('Tome of the Void')?.slot, 'Accessory');
  assert.equal(byName.get('Sacrificial Idol')?.slot, 'Accessory');

  // Simulate a saved v1 state with custom Yen, custom owned Gold Quartz, and old Sabazios
  const v1State = {
    ...seed,
    version: 1,
    yen: 555000,
    resources: [
      ...seed.resources.filter(
        (r) =>
          !r.id.startsWith('hv-') &&
          r.id !== 'bm-as-refined-material' &&
          r.id !== 'res-gold-quartz'
      ),
      {
        id: 'custom-gold-quartz',
        name: 'Gold Quartz',
        category: 'Gems & Materials' as const,
        owned: 7,
      },
    ],
    gear: seed.gear
      .filter((g) => g.baseModelId !== 'bm-as-refined-material' || g.id === 'may-sabazios')
      .map((g) =>
        g.id === 'may-sabazios'
          ? { ...g, atk: 360, acc: 95, owned: true, baseModelId: 'bm-nihil-ore' }
          : g
      ),
  };

  const migrated = applyAsRefinedCatalogUpdate(v1State);
  assert.equal(migrated.version, 2);
  assert.equal(migrated.yen, 555000);

  // Reuses existing Gold Quartz (preserving owned: 7) and links Fallen Noble Armor to it
  const goldQuartz = migrated.resources.find((r) => r.name === 'Gold Quartz');
  assert.equal(goldQuartz?.id, 'custom-gold-quartz');
  assert.equal(goldQuartz?.owned, 7);

  const fallen = migrated.gear.find((g) => g.name === 'Fallen Noble Armor')!;
  assert.equal(
    fallen.recipe?.find((ing) => ing.resourceId === 'custom-gold-quartz')?.quantity,
    3
  );

  // Updates Sabazios stats while keeping its owned: true flag
  const sabazios = migrated.gear.find((g) => g.id === 'may-sabazios')!;
  assert.equal(sabazios.atk, 350);
  assert.equal(sabazios.acc, 97);
  assert.equal(sabazios.owned, true);

  // Idempotent on second call (e.g., if user deletes Book of Enoch after migration)
  const afterDelete = {
    ...migrated,
    gear: migrated.gear.filter((g) => g.name !== 'Book of Enoch'),
  };
  const secondPass = applyAsRefinedCatalogUpdate(afterDelete);
  assert.equal(
    secondPass.gear.some((g) => g.name === 'Book of Enoch'),
    false
  );
});

test('All 15 Prime Nihil Blade & Prime Nihil Cloth items are present and migrate cleanly from v2 saves', () => {
  const seed = createSeedState();
  const solver = solveCraftability(seed);

  const primeBlades = filterArmoryGear(seed, solver, {
    activeShop: 'Mayoido Antiques',
    slotFilter: 'all',
    memberFilter: 'all',
    restrictionFilter: 'all',
    baseModelFilter: 'bm-prime-nihil-blade',
    craftableOnly: false,
    affordableOnly: false,
    searchQuery: '',
  });
  assert.equal(primeBlades.length, 8);

  const primeClothes = filterArmoryGear(seed, solver, {
    activeShop: 'Mayoido Antiques',
    slotFilter: 'all',
    memberFilter: 'all',
    restrictionFilter: 'all',
    baseModelFilter: 'bm-prime-nihil-cloth',
    craftableOnly: false,
    affordableOnly: false,
    searchQuery: '',
  });
  assert.equal(primeClothes.length, 7);

  const byName = new Map([...primeBlades, ...primeClothes].map((g) => [g.name, g]));
  assert.equal(byName.get('Kaneshige')?.atk, 300);
  assert.equal(byName.get("Maki's Resolve")?.atk, 314);
  assert.equal(byName.get('Qingdi Blade')?.atk, 270);
  assert.equal(byName.get('Double Ziggurat')?.atk, 300);
  assert.equal(byName.get('Brionac')?.atk, 270);
  assert.equal(byName.get('Kyriotes')?.atk, 270);
  assert.equal(byName.get("Tyrant's Knife")?.atk, 285);
  assert.equal(byName.get('Tonbo-kiri')?.atk, 330);
  assert.equal(byName.get('Rune Vest')?.def, 255);
  assert.equal(byName.get('Rune Vest')?.restriction, 'All Humans');
  assert.equal(byName.get('Fairy Cloak')?.def, 240);
  assert.equal(byName.get('Golden Dress')?.def, 280);
  assert.equal(byName.get('Star Dog Suit')?.def, 255);
  assert.equal(byName.get('Dragon Boots')?.ev, 108);
  assert.equal(byName.get('Fallen Angel Heels')?.ev, 108);
  assert.equal(byName.get('Proto Butterfly')?.ev, 30);

  // Migrate a saved v2 state that already has custom Silver Quartz stock
  const v2State = {
    ...seed,
    version: 2,
    resources: [
      ...seed.resources.filter(
        (r) =>
          r.id !== 'bm-prime-nihil-blade' &&
          r.id !== 'bm-prime-nihil-cloth' &&
          r.id !== 'res-silver-quartz'
      ),
      {
        id: 'custom-silver-quartz',
        name: 'Silver Quartz',
        category: 'Gems & Materials' as const,
        owned: 9,
      },
    ],
    gear: seed.gear.filter(
      (g) =>
        g.baseModelId !== 'bm-prime-nihil-blade' &&
        g.baseModelId !== 'bm-prime-nihil-cloth'
    ),
  };

  const migrated = applyCatalogUpdates(v2State);
  assert.equal(migrated.version, 3);
  assert.equal(
    migrated.resources.find((r) => r.name === 'Silver Quartz')?.owned,
    9
  );
  assert.equal(
    migrated.resources.find((r) => r.name === 'Prime Nihil Blade')?.owned,
    0
  );
  assert.equal(
    migrated.resources.find((r) => r.name === 'Prime Nihil Cloth')?.owned,
    0
  );

  const qingdi = migrated.gear.find((g) => g.name === 'Qingdi Blade')!;
  assert.equal(
    qingdi.recipe?.find((ing) => ing.resourceId === 'custom-silver-quartz')?.quantity,
    3
  );

  // Idempotent on second call
  const afterDelete = {
    ...migrated,
    gear: migrated.gear.filter((g) => g.name !== 'Proto Butterfly'),
  };
  assert.equal(
    applyCatalogUpdates(afterDelete).gear.some((g) => g.name === 'Proto Butterfly'),
    false
  );
});




