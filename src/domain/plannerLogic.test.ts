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
  const armor = state.gear.find((g) => g.id === 'may-eternal-plate')!;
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

  const allHumans = state.gear.find((g) => g.id === 'may-fallen-noble-armor')!;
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
  const junpei = state.members.find((m) => m.id === 'junpei')!;
  const balmung = state.gear.find((g) => g.id === 'may-balmung')!; // ATK 395, ACC 92 vs Heavy Claymore ATK 232, ACC 90

  const cmp = compareGearForMember(state, balmung, junpei);
  assert.ok(cmp);
  assert.equal(cmp.atkDelta, 163);
  assert.equal(cmp.accDelta, 2);
  assert.equal(cmp.currentEffect, null);
  assert.equal(cmp.candidateEffect, 'Agility+7/Ignore enemy resistances');
});

test('Per-member plan isolation: updating shared gear for one member never affects other eligible members', () => {
  let state = createSeedState();
  // Reset plans on shared Armor of Light
  state = { ...state, plans: {} };

  state = setMemberPlanStatus(state, 'may-armor-of-light', 'mc', 'Craft');
  assert.equal(state.plans['may-armor-of-light']?.mc, 'Craft');
  assert.equal(state.plans['may-armor-of-light']?.akihiko, undefined);
  assert.equal(state.plans['may-armor-of-light']?.ken, undefined);
  assert.equal(state.plans['may-armor-of-light']?.junpei, undefined);

  // Setting Maybe for Ken leaves MC as Craft and others untouched
  state = setMemberPlanStatus(state, 'may-armor-of-light', 'ken', 'Maybe');
  assert.equal(state.plans['may-armor-of-light']?.mc, 'Craft');
  assert.equal(state.plans['may-armor-of-light']?.ken, 'Maybe');
  assert.equal(state.plans['may-armor-of-light']?.akihiko, undefined);
});

test('Shared Craft gear only counts once in material accounting and Maybe stays uncounted', () => {
  let state = createSeedState();
  state = {
    ...state,
    plans: {
      'may-armor-of-light': { mc: 'Craft', junpei: 'Craft', akihiko: 'Craft' },
      'may-lucifers-blade': { mc: 'Maybe' }, // Needs Fallen Angel Wing & 10 Gold Quartz - must NOT count!
    },
    reservedGearIds: [],
  };

  const solver = solveCraftability(state);
  assert.equal(solver.totalCraftCandidates, 1);
  assert.equal(solver.maybeCandidates.length, 1);
  // Armor of Light needs 1 Dead Moon's Husk, 1 Savior's Augite, 10 Diamond, 5 Ruby (NOT 3x!)
  assert.equal(solver.accountingByResourceId['hv-dead-moon'].planNeed, 1);
  assert.equal(solver.accountingByResourceId['res-diamond'].planNeed, 10);
  assert.equal(solver.accountingByResourceId['hv-fallen-angel-wing'].planNeed, 0);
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
  const opalBefore = before.accountingByResourceId['res-opal'];
  assert.equal(opalBefore.reserved, 0);
  assert.equal(opalBefore.free, opalBefore.owned);

  // Reserve Swan Legs (requires 1 Nihil Cloth, 3 Opal, 1 Shining Feather)
  const reservedRes = toggleReserveGear(initial, 'may-swan-legs');
  assert.equal(reservedRes.changed, true);

  const after = solveCraftability(reservedRes.state);
  assert.equal(after.reservedCount, 1);
  assert.equal(after.accountingByResourceId['res-opal'].reserved, 3);
  assert.equal(after.accountingByResourceId['res-opal'].free, opalBefore.owned - 3);
  assert.equal(after.accountingByResourceId['bm-nihil-cloth'].reserved, 1);

  // Release Swan Legs restores Free stock
  const releasedRes = toggleReserveGear(reservedRes.state, 'may-swan-legs');
  assert.equal(releasedRes.changed, true);
  const afterRelease = solveCraftability(releasedRes.state);
  assert.equal(afterRelease.reservedCount, 0);
  assert.equal(afterRelease.accountingByResourceId['res-opal'].reserved, 0);
});

test('Atomic Craft Completion deducts stock, releases reservation, marks Owned, and optionally equips', () => {
  let state = createSeedState();
  // Use craftable Swan Legs (1 Nihil Cloth, 3 Opal, 1 Shining Feather) for Yukari
  const reserve = toggleReserveGear(state, 'may-swan-legs');
  assert.equal(reserve.changed, true);
  state = reserve.state;

  const prevOpal = state.resources.find((r) => r.id === 'res-opal')!.owned;
  const prevCloth = state.resources.find((r) => r.id === 'bm-nihil-cloth')!.owned;
  const prevFeather = state.resources.find((r) => r.id === 'hv-shining-feather')!.owned;

  const crafted = executeCraftAndOwn(state, 'may-swan-legs', 'yukari', true);
  assert.equal(crafted.ok, true);

  const next = crafted.state;
  // Materials deducted
  assert.equal(next.resources.find((r) => r.id === 'res-opal')!.owned, prevOpal - 3);
  assert.equal(next.resources.find((r) => r.id === 'bm-nihil-cloth')!.owned, prevCloth - 1);
  assert.equal(next.resources.find((r) => r.id === 'hv-shining-feather')!.owned, prevFeather - 1);
  // Reservation released
  assert.equal(next.reservedGearIds.includes('may-swan-legs'), false);
  // Globally Owned
  assert.equal(next.gear.find((g) => g.id === 'may-swan-legs')!.owned, true);
  // Equipped on Yukari & totals updated
  const yukari = next.members.find((m) => m.id === 'yukari')!;
  assert.equal(yukari.equipped.Footwear, 'may-swan-legs');
  assert.equal(next.plans['may-swan-legs']?.yukari, 'Equipped');
  assert.equal(next.plans['base-feather-pumps']?.yukari, 'Owned');

  const totals = getMemberTotals(yukari, next.gear);
  assert.equal(totals.ev, 145);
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

test('Base Model filter matches base models across baseModelId, legacy recipe entries, and duplicate names', () => {
  const state = createSeedState();
  const solver = solveCraftability(state);

  // Seed data: Kokusei matches Nihil Blade (bm-nihil-blade)
  const seedMatches = filterArmoryGear(state, solver, {
    activeShop: 'Mayoido Antiques',
    slotFilter: 'all',
    memberFilter: 'all',
    restrictionFilter: 'all',
    baseModelFilter: 'bm-nihil-blade',
    craftableOnly: false,
    affordableOnly: false,
    searchQuery: '',
  });
  assert.deepEqual(
    seedMatches.map((g) => g.id),
    ['may-kokusei']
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
    id: 'res-dup-black',
    name: 'Nihil Black Model',
    category: 'Base Models' as const,
    owned: 1,
  };
  const resourcesWithDup = [...state.resources, dupRes];
  const deus = state.gear.find((g) => g.id === 'may-deus-xiphos')!;
  assert.equal(
    matchesBaseModelFilter(deus, dupRes.id, resourcesWithDup),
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
  assert.equal(migrated.version, 7);
  assert.equal(
    migrated.resources.find((r) => r.name === 'Silver Quartz')?.id,
    'custom-silver-quartz'
  );
  assert.equal(
    migrated.resources.find((r) => r.name === 'Silver Quartz')?.owned,
    40
  );
  assert.equal(
    migrated.resources.find((r) => r.name === 'Prime Nihil Blade')?.owned,
    20
  );
  assert.equal(
    migrated.resources.find((r) => r.name === 'Prime Nihil Cloth')?.owned,
    27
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

test('All 16 new Tatsumi Police Station weapons are present without descriptions and migrate cleanly from v3 saves', () => {
  const seed = createSeedState();
  const expected: Array<{
    name: string;
    memberId: string;
    priceYen: number;
    atk: number;
    acc: number;
    effect: string | null;
  }> = [
    { name: 'Gimlet', memberId: 'mc', priceYen: 46500, atk: 313, acc: 95, effect: null },
    { name: 'Dual Sword', memberId: 'mc', priceYen: 41700, atk: 295, acc: 95, effect: '+30 SP' },
    { name: "Yoichi's Bow", memberId: 'yukari', priceYen: 41900, atk: 303, acc: 98, effect: null },
    { name: 'Dhanush', memberId: 'yukari', priceYen: 37700, atk: 284, acc: 98, effect: '+Confuse (med)' },
    { name: 'Tobi-botaru', memberId: 'junpei', priceYen: 48800, atk: 328, acc: 92, effect: null },
    { name: 'Elixir Sword', memberId: 'junpei', priceYen: 44000, atk: 303, acc: 92, effect: 'Magic+5' },
    { name: 'Golden Gloves', memberId: 'akihiko', priceYen: 43100, atk: 310, acc: 97, effect: null },
    { name: 'Dragon Fangs', memberId: 'akihiko', priceYen: 38600, atk: 289, acc: 97, effect: '+Auto Rebellion' },
    { name: 'Damascus Rapier', memberId: 'mitsuru', priceYen: 44850, atk: 310, acc: 95, effect: null },
    { name: 'Illuminati', memberId: 'mitsuru', priceYen: 40200, atk: 292, acc: 95, effect: '+Critical rate up (med)' },
    { name: 'Megido Fire', memberId: 'aigis', priceYen: 50500, atk: 335, acc: 93, effect: null },
    { name: 'Infanterie', memberId: 'aigis', priceYen: 45200, atk: 308, acc: 93, effect: 'All stats+1' },
    { name: 'Nihon-gou', memberId: 'ken', priceYen: 46550, atk: 319, acc: 94, effect: null },
    { name: "Romulus's Spear", memberId: 'ken', priceYen: 41700, atk: 298, acc: 94, effect: '+50 HP' },
    { name: 'Athame', memberId: 'koromaru', priceYen: 42600, atk: 305, acc: 96, effect: null },
    { name: 'Full Moon Kunai', memberId: 'koromaru', priceYen: 38100, atk: 288, acc: 96, effect: '+Slash Boost' },
  ];

  const policeWeapons = seed.gear.filter(
    (g) => g.source === 'Tatsumi Police Station' && g.slot === 'Weapon'
  );
  const byName = new Map(policeWeapons.map((g) => [g.name, g]));

  for (const exp of expected) {
    const item = byName.get(exp.name);
    assert.ok(item, `missing ${exp.name}`);
    assert.deepEqual(item.memberIds, [exp.memberId]);
    assert.equal(item.priceYen, exp.priceYen);
    assert.equal(item.atk, exp.atk);
    assert.equal(item.acc, exp.acc);
    assert.equal(item.effect, exp.effect);
    assert.equal(item.owned, false);
    assert.equal(item.notes ?? null, null, `${exp.name} must not store description in notes`);
  }

  // Migrate a saved v3 state missing 15 of the weapons and having a custom-ID Gimlet marked owned
  const expectedNames = new Set(expected.map((e) => e.name));
  const v3State = {
    ...seed,
    version: 3,
    gear: [
      ...seed.gear.filter(
        (g) => !(g.source === 'Tatsumi Police Station' && expectedNames.has(g.name))
      ),
      {
        id: 'custom-gimlet',
        name: 'Gimlet',
        slot: 'Weapon' as const,
        source: 'Tatsumi Police Station' as const,
        memberIds: ['mc' as const],
        atk: 300,
        acc: 90,
        priceYen: 46500,
        effect: null,
        owned: true,
      },
    ],
  };

  const migrated = applyCatalogUpdates(v3State);
  assert.equal(migrated.version, 7);

  // Deduplicates Gimlet by source+name, updates stats, and preserves owned: true
  const gimlets = migrated.gear.filter(
    (g) => g.source === 'Tatsumi Police Station' && g.name === 'Gimlet'
  );
  assert.equal(gimlets.length, 1);
  assert.equal(gimlets[0].id, 'custom-gimlet');
  assert.equal(gimlets[0].atk, 313);
  assert.equal(gimlets[0].acc, 95);
  assert.equal(gimlets[0].owned, true);

  // All 16 items exist after migration
  for (const exp of expected) {
    assert.equal(
      migrated.gear.some((g) => g.source === 'Tatsumi Police Station' && g.name === exp.name),
      true,
      `expected migrated gear to include ${exp.name}`
    );
  }

  // Idempotent on second call
  const afterDelete = {
    ...migrated,
    gear: migrated.gear.filter((g) => g.name !== 'Full Moon Kunai'),
  };
  assert.equal(
    applyCatalogUpdates(afterDelete).gear.some((g) => g.name === 'Full Moon Kunai'),
    false
  );
});

test('All 12 new Tatsumi Police Station armor, footwear, and accessories follow existing schema rules and migrate cleanly from v4 saves', () => {
  const seed = createSeedState();
  const expected: Array<{
    name: string;
    slot: 'Armor' | 'Footwear' | 'Accessory';
    restriction?: 'All Humans' | 'Aigis Only' | 'Koromaru Only';
    def?: number;
    ev?: number;
    priceYen: number;
    effect: string | null;
  }> = [
    { name: 'Aigis Legs v.100', slot: 'Footwear', restriction: 'Aigis Only', ev: 101, priceYen: 41700, effect: null },
    { name: 'Aigis Legs v.0', slot: 'Footwear', restriction: 'Aigis Only', ev: 96, priceYen: 36900, effect: 'Strength+3' },
    { name: "War God's Boots", slot: 'Footwear', restriction: 'All Humans', ev: 105, priceYen: 39400, effect: null },
    { name: "Idaten's Sandals", slot: 'Footwear', restriction: 'All Humans', ev: 100, priceYen: 35300, effect: '+Magic evasion (low)' },
    { name: 'Dark Dog Suit', slot: 'Armor', restriction: 'Koromaru Only', def: 325, priceYen: 55000, effect: null },
    { name: 'Lunar Dog Suit', slot: 'Armor', restriction: 'Koromaru Only', def: 297, priceYen: 49400, effect: 'Magic+3' },
    { name: 'Ergo Alloy', slot: 'Armor', restriction: 'Aigis Only', def: 330, priceYen: 61500, effect: null },
    { name: 'Ergo Compound', slot: 'Armor', restriction: 'Aigis Only', def: 300, priceYen: 55100, effect: '+Reduce Elec dmg (med)' },
    { name: 'Silver Plate', slot: 'Armor', restriction: 'All Humans', def: 320, priceYen: 57500, effect: null },
    { name: "Demon's Mail", slot: 'Armor', restriction: 'All Humans', def: 296, priceYen: 51500, effect: '+Reduce Dark dmg (med)' },
    { name: 'Physical Ward', slot: 'Accessory', priceYen: 50000, effect: '+Physical evasion (low)' },
    { name: 'Mystic Charm', slot: 'Accessory', priceYen: 50000, effect: '+Magic evasion (low)' },
  ];

  const policeGear = seed.gear.filter((g) => g.source === 'Tatsumi Police Station');
  const byName = new Map(policeGear.map((g) => [g.name, g]));

  for (const exp of expected) {
    const item = byName.get(exp.name);
    assert.ok(item, `missing ${exp.name}`);
    assert.equal(item.slot, exp.slot);
    assert.equal(item.priceYen, exp.priceYen);
    assert.equal(item.effect, exp.effect);
    assert.equal(item.owned, false);
    assert.equal(item.notes ?? null, null, `${exp.name} must not store description`);
    assert.equal('is_new' in item, false, `${exp.name} must not have is_new`);
    assert.equal('stat_type' in item, false, `${exp.name} must not have stat_type`);
    assert.equal('stat_value' in item, false, `${exp.name} must not have stat_value`);

    if (exp.slot === 'Accessory') {
      assert.equal(item.restriction, undefined);
      assert.equal(item.atk ?? null, null);
      assert.equal(item.acc ?? null, null);
      assert.equal(item.def ?? null, null);
      assert.equal(item.ev ?? null, null);
      assert.equal(getEligibleMembers(seed.members, item).length, 9);
    } else if (exp.slot === 'Armor') {
      assert.equal(item.restriction, exp.restriction);
      assert.equal(item.def, exp.def);
    } else {
      assert.equal(item.restriction, exp.restriction);
      assert.equal(item.ev, exp.ev);
      assert.equal(
        getEligibleMembers(seed.members, item).some((m) => m.id === 'koromaru'),
        false
      );
    }
  }

  // Migrate a saved v4 state missing 11 items and having a custom-ID Silver Plate marked owned
  const expectedNames = new Set(expected.map((e) => e.name));
  const v4State = {
    ...seed,
    version: 4,
    yen: 142500,
    gear: [
      ...seed.gear.filter(
        (g) => !(g.source === 'Tatsumi Police Station' && expectedNames.has(g.name))
      ),
      {
        id: 'custom-silver-plate',
        name: 'Silver Plate',
        slot: 'Armor' as const,
        source: 'Tatsumi Police Station' as const,
        restriction: 'All Humans' as const,
        def: 310,
        priceYen: 57500,
        effect: null,
        owned: true,
      },
    ],
  };

  const migrated = applyCatalogUpdates(v4State);
  assert.equal(migrated.version, 7);
  assert.equal(migrated.yen, 142500);

  const plates = migrated.gear.filter(
    (g) => g.source === 'Tatsumi Police Station' && g.name === 'Silver Plate'
  );
  assert.equal(plates.length, 1);
  assert.equal(plates[0].id, 'custom-silver-plate');
  assert.equal(plates[0].def, 320);
  assert.equal(plates[0].owned, true);

  for (const exp of expected) {
    assert.equal(
      migrated.gear.some((g) => g.source === 'Tatsumi Police Station' && g.name === exp.name),
      true,
      `expected migrated gear to include ${exp.name}`
    );
  }

  // Idempotent on second call
  const afterDelete = {
    ...migrated,
    gear: migrated.gear.filter((g) => g.name !== 'Mystic Charm'),
  };
  assert.equal(
    applyCatalogUpdates(afterDelete).gear.some((g) => g.name === 'Mystic Charm'),
    false
  );
});

test('All 21 Nihil Black Model & Dead Moon\'s Husk Mayoido items are unique, accurate, and migrate cleanly from v5 saves', () => {
  const seed = createSeedState();
  const solver = solveCraftability(seed);

  const nihilBlackItems = filterArmoryGear(seed, solver, {
    activeShop: 'Mayoido Antiques',
    slotFilter: 'all',
    memberFilter: 'all',
    restrictionFilter: 'all',
    baseModelFilter: 'bm-nihil-black',
    craftableOnly: false,
    affordableOnly: false,
    searchQuery: '',
  });
  assert.equal(nihilBlackItems.length, 11);

  const deadMoonItems = filterArmoryGear(seed, solver, {
    activeShop: 'Mayoido Antiques',
    slotFilter: 'all',
    memberFilter: 'all',
    restrictionFilter: 'all',
    baseModelFilter: 'hv-dead-moon',
    craftableOnly: false,
    affordableOnly: false,
    searchQuery: '',
  });
  assert.equal(deadMoonItems.length, 10);

  // Dead Moon's Husk is categorized as Base Models
  const deadMoonRes = seed.resources.find((r) => r.id === 'hv-dead-moon');
  assert.equal(deadMoonRes?.category, 'Base Models');

  // Verify no duplicate Mayoido item names
  const mayoidoNames = seed.gear
    .filter((g) => g.source === 'Mayoido Antiques')
    .map((g) => g.name.toLowerCase());
  assert.equal(mayoidoNames.length, new Set(mayoidoNames).size);

  // Verify key updated & new entries
  const byName = new Map([...nihilBlackItems, ...deadMoonItems].map((g) => [g.name, g]));
  assert.equal(byName.get('Deus Xiphos')?.atk, 360);
  assert.deepEqual(byName.get('Deus Xiphos')?.memberIds, ['mc']);
  assert.equal(byName.get('Quintessence Bow')?.atk, 400);
  assert.equal(byName.get('Quintessence Bow')?.effect, '+Auto Concentrate');
  assert.equal(byName.get('Sarnga')?.atk, 370);
  assert.equal(byName.get('Balmung')?.atk, 395);
  assert.deepEqual(byName.get('Balmung')?.memberIds, ['junpei']);
  assert.equal(byName.get('Eternal Plate')?.def, 375);
  assert.equal(byName.get('Eternal Plate')?.restriction, 'Female');
  assert.equal(byName.get('Eternal Shoes')?.ev, 120);
  assert.equal(byName.get('Aura Dog Suit')?.def, 380);
  assert.equal(byName.get('Aura Dog Suit')?.restriction, 'Koromaru Only');
  assert.equal(byName.get("Lucifer's Blade")?.atk, 425);
  assert.equal(byName.get("Lucifer's Blade")?.acc, 95);
  assert.equal(byName.get("Masakado's Katana")?.atk, 440);
  assert.equal(byName.get('Kokuseki Senjin')?.atk, 425);
  assert.deepEqual(byName.get('Kokuseki Senjin')?.memberIds, ['mitsuru']);
  assert.equal(byName.get('Metatronius')?.atk, 450);
  assert.equal(byName.get('Vajra')?.atk, 410);
  assert.deepEqual(byName.get('Vajra')?.memberIds, ['koromaru']);
  assert.equal(byName.get('Armor of Light')?.def, 400);
  assert.equal(byName.get('Armor of Light')?.restriction, 'Male');
  assert.equal(byName.get('Shoes of Light')?.ev, 135);
  assert.equal(byName.get('Shoes of Light')?.restriction, 'Male');
  assert.equal(byName.get('Rudra Ring')?.restriction, undefined);
  assert.equal(byName.get('Chakra Ring')?.restriction, undefined);
  assert.equal(byName.get('Barbaric Bracers')?.effect, '+Ali Dance');
  assert.equal(byName.get('Barbaric Bracers')?.restriction, undefined);

  // Simulate v5 save where Dead Moon's Husk is still Hearts & Valuables with owned: 4, and Balmung is owned
  const v5State = {
    ...seed,
    version: 5,
    resources: seed.resources
      .filter((r) => !r.id.startsWith('hv-') || r.id === 'hv-dead-moon')
      .map((r) =>
        r.id === 'hv-dead-moon'
          ? { ...r, category: 'Hearts & Valuables' as const, owned: 4 }
          : r
      )
      .filter((r) => r.id !== 'bm-nihil-black'),
    gear: seed.gear
      .filter((g) => g.baseModelId !== 'bm-nihil-black' || g.id === 'may-balmung')
      .map((g) => (g.id === 'may-balmung' ? { ...g, atk: 315, owned: true } : g)),
  };

  const migrated = applyCatalogUpdates(v5State);
  assert.equal(migrated.version, 7);

  // Promotes Dead Moon's Husk to Base Models and syncs v7 inventory count
  const migratedDeadMoon = migrated.resources.find((r) => r.name === "Dead Moon's Husk");
  assert.equal(migratedDeadMoon?.category, 'Base Models');
  assert.equal(migratedDeadMoon?.owned, 3);

  // Preserves Balmung owned flag while updating its real stats
  const balmung = migrated.gear.find((g) => g.id === 'may-balmung')!;
  assert.equal(balmung.owned, true);
  assert.equal(balmung.atk, 395);
  assert.deepEqual(balmung.memberIds, ['junpei']);

  // Idempotent on second pass
  const afterDelete = {
    ...migrated,
    gear: migrated.gear.filter((g) => g.name !== 'Chakra Ring'),
  };
  assert.equal(
    applyCatalogUpdates(afterDelete).gear.some((g) => g.name === 'Chakra Ring'),
    false
  );
});

test('All 49 pasted Gems, Base Models, and Heart Items exist with exact counts and migrate idempotently from v6 saves', () => {
  const expected: Array<{
    name: string;
    category: 'Gems & Materials' | 'Base Models' | 'Hearts & Valuables';
    owned: number;
  }> = [
    // Gems (13)
    { name: 'Malachite', category: 'Gems & Materials', owned: 52 },
    { name: 'Turquoise', category: 'Gems & Materials', owned: 76 },
    { name: 'Amethyst', category: 'Gems & Materials', owned: 33 },
    { name: 'Onyx', category: 'Gems & Materials', owned: 43 },
    { name: 'Topaz', category: 'Gems & Materials', owned: 99 },
    { name: 'Emerald', category: 'Gems & Materials', owned: 96 },
    { name: 'Opal', category: 'Gems & Materials', owned: 54 },
    { name: 'Garnet', category: 'Gems & Materials', owned: 99 },
    { name: 'Diamond', category: 'Gems & Materials', owned: 25 },
    { name: 'Ruby', category: 'Gems & Materials', owned: 15 },
    { name: 'Black Quartz', category: 'Gems & Materials', owned: 3 },
    { name: 'Silver Quartz', category: 'Gems & Materials', owned: 40 },
    { name: 'Gold Quartz', category: 'Gems & Materials', owned: 13 },
    // Base Models (17)
    { name: 'Black Sword', category: 'Base Models', owned: 1 },
    { name: 'Nihil Blade', category: 'Base Models', owned: 2 },
    { name: 'Quality Nihil Blade', category: 'Base Models', owned: 8 },
    { name: 'Prime Nihil Blade', category: 'Base Models', owned: 20 },
    { name: 'Nihil Cloth', category: 'Base Models', owned: 1 },
    { name: 'Quality Nihil Cloth', category: 'Base Models', owned: 6 },
    { name: 'Prime Nihil Cloth', category: 'Base Models', owned: 27 },
    { name: 'Nihil Ore', category: 'Base Models', owned: 3 },
    { name: 'Quality Nihil Ore', category: 'Base Models', owned: 5 },
    { name: 'Prime Nihil Ore', category: 'Base Models', owned: 31 },
    { name: 'AS Generic Material', category: 'Base Models', owned: 5 },
    { name: 'Ergotite Shard', category: 'Base Models', owned: 6 },
    { name: 'AS Refined Material', category: 'Base Models', owned: 8 },
    { name: 'Ergotite Chunk', category: 'Base Models', owned: 25 },
    { name: 'Nihil Black Model', category: 'Base Models', owned: 7 },
    { name: 'Nihil White Model', category: 'Base Models', owned: 3 },
    { name: "Dead Moon's Husk", category: 'Base Models', owned: 3 },
    // Heart Items (19)
    { name: 'Soul Sea Driblet', category: 'Hearts & Valuables', owned: 4 },
    { name: 'Soul Sea Droplet', category: 'Hearts & Valuables', owned: 2 },
    { name: 'Soul Sea Drop', category: 'Hearts & Valuables', owned: 1 },
    { name: 'Jacktite', category: 'Hearts & Valuables', owned: 1 },
    { name: 'Black Frostite', category: 'Hearts & Valuables', owned: 1 },
    { name: 'Unholy Wooden Doll', category: 'Hearts & Valuables', owned: 1 },
    { name: 'Nibelung Ore', category: 'Hearts & Valuables', owned: 1 },
    { name: "Hell's Muffler", category: 'Hearts & Valuables', owned: 1 },
    { name: 'Immortal Angel Core', category: 'Hearts & Valuables', owned: 1 },
    { name: 'Earth Goddess Ring', category: 'Hearts & Valuables', owned: 1 },
    { name: 'Eye of Wadjet', category: 'Hearts & Valuables', owned: 1 },
    { name: 'Clay God Fragment', category: 'Hearts & Valuables', owned: 1 },
    { name: 'Shadow Lipstick', category: 'Hearts & Valuables', owned: 1 },
    { name: 'Sacrifice God Wrap', category: 'Hearts & Valuables', owned: 1 },
    { name: 'Black Sun Candle', category: 'Hearts & Valuables', owned: 1 },
    { name: 'Abyssal King Tooth', category: 'Hearts & Valuables', owned: 1 },
    { name: "Susano-o's Cloth", category: 'Hearts & Valuables', owned: 1 },
    { name: 'Jaw of Death', category: 'Hearts & Valuables', owned: 1 },
    { name: "Destroyer's Drums", category: 'Hearts & Valuables', owned: 1 },
  ];

  const seed = createSeedState();
  assert.equal(seed.version, 7);

  // Verify no duplicate resource names
  const names = seed.resources.map((r) => r.name.toLowerCase());
  assert.equal(names.length, new Set(names).size);

  for (const exp of expected) {
    const res = seed.resources.find((r) => r.name === exp.name);
    assert.ok(res, `missing ${exp.name}`);
    assert.equal(res.category, exp.category, `${exp.name} category mismatch`);
    assert.equal(res.owned, exp.owned, `${exp.name} owned count mismatch`);
  }

  // Simulate a saved v6 state with stale counts, missing new materials, and custom Sapphire stock
  const newNames = new Set([
    'Black Quartz',
    'Black Sword',
    'Quality Nihil Blade',
    'Quality Nihil Cloth',
    'Quality Nihil Ore',
    'Prime Nihil Ore',
    'AS Generic Material',
    'Ergotite Shard',
    'Ergotite Chunk',
    'Soul Sea Driblet',
    'Soul Sea Droplet',
    'Jacktite',
    'Black Frostite',
    'Unholy Wooden Doll',
    "Hell's Muffler",
    'Immortal Angel Core',
    'Eye of Wadjet',
    'Clay God Fragment',
    'Jaw of Death',
  ]);

  const v6State = {
    ...seed,
    version: 6,
    resources: seed.resources
      .filter((r) => !newNames.has(r.name))
      .map((r) => {
        if (r.name === 'Sapphire') return { ...r, owned: 12 };
        if (r.name === 'Ruby') return { ...r, owned: 4 };
        if (r.name === 'Gold Quartz') return { ...r, owned: 0 };
        return r;
      }),
  };

  const migrated = applyCatalogUpdates(v6State);
  assert.equal(migrated.version, 7);

  // Unlisted resource (Sapphire) is untouched
  assert.equal(migrated.resources.find((r) => r.name === 'Sapphire')?.owned, 12);

  // Listed resources receive exact v7 counts
  for (const exp of expected) {
    const res = migrated.resources.find((r) => r.name === exp.name);
    assert.ok(res, `migrated missing ${exp.name}`);
    assert.equal(res.owned, exp.owned, `migrated ${exp.name} owned count mismatch`);
    assert.equal(res.category, exp.category, `migrated ${exp.name} category mismatch`);
  }

  // Idempotent on already-v7 saves: subsequent manual edits are preserved!
  const afterManualEdit = {
    ...migrated,
    resources: migrated.resources.map((r) =>
      r.name === 'Ruby' ? { ...r, owned: 99 } : r
    ),
  };
  assert.equal(
    applyCatalogUpdates(afterManualEdit).resources.find((r) => r.name === 'Ruby')?.owned,
    99
  );
});




