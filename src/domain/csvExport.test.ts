import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedState } from './seedData';
import { buildPlannerCsvExport, escapeCsvCell } from './csvExport';
import { setMemberPlanStatus, toggleReserveGear } from './plannerLogic';

test('escapeCsvCell properly quotes commas, quotes, and normalizes newlines', () => {
  assert.equal(escapeCsvCell('Ruby'), 'Ruby');
  assert.equal(escapeCsvCell('Auto-Tarukaja, +5 Str'), '"Auto-Tarukaja, +5 Str"');
  assert.equal(escapeCsvCell('Said "hi"'), '"Said ""hi"""');
  assert.equal(escapeCsvCell('Line 1\nLine 2'), 'Line 1 Line 2');
  assert.equal(escapeCsvCell(null), '');
  assert.equal(escapeCsvCell(45000), '45000');
});

test('priority-brief CSV stays compact by compressing recipes, merging targets, and omitting unused 0-stock materials', () => {
  const state = createSeedState();
  const result = buildPlannerCsvExport(
    state,
    { mode: 'priority-brief', includeUnusedZeroStock: false },
    undefined,
    '2026-12-17'
  );

  assert.equal(result.filename, 'sees-priority-brief-2026-12-17.csv');
  // Seed state has 9 planned items (6 Craft + 3 Maybe)
  assert.equal(result.gearCount, 9);
  // Seed state has 35 resources total, but many are 0-owned and unused by Craft/Maybe
  assert.ok(result.omittedZeroStockCount > 0, 'should omit unused 0-stock resources by default');
  assert.equal(result.materialCount + result.omittedZeroStockCount, state.resources.length);
  // Compact total data rows omit unused 0-stock resources relative to the full inventory
  assert.ok(
    result.rowCount < 1 + 9 + 9 + state.resources.length,
    `expected compact CSV (<${1 + 9 + 9 + state.resources.length} rows), got ${result.rowCount}`
  );

  // Includes summary Yen budget and SEES Current Roster Detail section
  assert.ok(result.csv.includes('# SUMMARY'));
  assert.ok(result.csv.includes('142500,6,3,0,'));
  assert.ok(result.csv.includes('# SEES CURRENT ROSTER DETAIL'));
  assert.ok(result.csv.includes('MC,Makoto Yuki,Fool,68,1H Sword,Blessed Blade,Tactical Haori,Strider Boots,Omega Drive,228,94,178,88'));

  // Includes compressed recipe & stat deltas on a single line for Armor of Light (MC + Junpei)
  const armorLine = result.csv
    .split('\r\n')
    .find((line) => line.startsWith('Armor of Light,'));
  assert.ok(armorLine, 'Armor of Light row should exist');
  assert.ok(armorLine.includes("1x Dead Moon's Husk; 1x Savior's Augite; 10x Diamond; 5x Ruby"));
  assert.ok(armorLine.includes('MC (Lv68): DEF +222 vs Tactical Haori'));
  assert.ok(armorLine.includes('Junpei (Lv65): DEF +214 vs Kevlar Vest'));

  // Includes material sourceNote ("Where to Get") and Used By mapping
  const rubyLine = result.csv.split('\r\n').find((line) => line.startsWith('Ruby,'));
  assert.ok(rubyLine, 'Ruby row should exist');
  assert.ok(rubyLine.includes('Harabah Rare Chests / Club Escapade'));
  assert.ok(rubyLine.includes('Balmung (Craft x3)'));
  assert.ok(rubyLine.includes("Lucifer's Blade (Maybe x10)"));

  // Chi You's Heart is 0-owned, YET needed by Shoes of Bane (Craft), so it MUST be included!
  const chiYouLine = result.csv
    .split('\r\n')
    .find((line) => line.startsWith("Chi You's Heart,"));
  assert.ok(chiYouLine, '0-owned material needed by Craft plan must be included');
  assert.ok(chiYouLine.includes('Chi You Heart Item'));

  // Unused 0-owned material (e.g. Archangel Wings) is omitted when includeUnusedZeroStock=false
  const archangelOmitted = result.csv
    .split('\r\n')
    .find((line) => line.startsWith('Archangel Wings,'));
  assert.equal(archangelOmitted, undefined);
});

test('roster-detail CSV exports a strict 9-member flat table with full stats, passives, and planned gear', () => {
  let state = createSeedState();
  state = toggleReserveGear(state, 'may-swan-legs').state;

  const result = buildPlannerCsvExport(
    state,
    { mode: 'roster-detail', includeUnusedZeroStock: false },
    undefined,
    '2026-12-18'
  );

  assert.equal(result.filename, 'sees-roster-detail-2026-12-18.csv');
  assert.equal(result.memberCount, 9);
  assert.equal(result.rowCount, 9);
  assert.equal(result.materialCount, 0);
  assert.equal(result.csv.includes('# '), false);

  const lines = result.csv.split('\r\n');
  assert.equal(lines.length, 10);
  assert.equal(
    lines[0],
    'Member,Full Name,Arcana,Level,Weapon Type,Weapon,Armor,Footwear,Accessory,ATK,ACC,DEF,EV,Active Passives,Planned Gear (Craft / Maybe)'
  );

  const mcLine = lines.find((l) => l.startsWith('MC,'));
  assert.ok(mcLine);
  assert.ok(mcLine.includes('Makoto Yuki,Fool,68,1H Sword,Blessed Blade,Tactical Haori,Strider Boots,Omega Drive,228,94,178,88'));
  assert.ok(mcLine.includes('Weapon: +2 Mag; Armor: +20 Max HP; Accessory: Apt Pupil (Double Crit Rate)'));
  assert.ok(mcLine.includes("Lucifer's Blade (Maybe)"));

  const junpeiLine = lines.find((l) => l.startsWith('Junpei,'));
  assert.ok(junpeiLine?.includes('Balmung (Craft)'));

  const yukariLine = lines.find((l) => l.startsWith('Yukari,'));
  assert.ok(yukariLine?.includes('Swan Legs (Craft - Reserved)'));

  const koroLine = lines.find((l) => l.startsWith('Koromaru,'));
  assert.ok(koroLine?.includes('Koromaru,Koromaru,Strength,65,Knife,Shadow Kunai,Cerberus Coat,N/A,Agni Charm,218,97,182,,'));

  const fuukaLine = lines.find((l) => l.startsWith('Fuuka,'));
  assert.ok(fuukaLine?.includes('Fuuka,Fuuka Yamagishi,Priestess,66,Navigator,N/A (Navigator),Aegis Silk Jacket,Feather Pumps,Invigorate Ring,,,174,92,'));
});

test('stock-ledger CSV produces a strict single-header flat table and respects zero-stock toggle', () => {
  const state = createSeedState();
  const compact = buildPlannerCsvExport(
    state,
    { mode: 'stock-ledger', includeUnusedZeroStock: false },
    undefined,
    '2026-12-17'
  );
  const full = buildPlannerCsvExport(
    state,
    { mode: 'stock-ledger', includeUnusedZeroStock: true },
    undefined,
    '2026-12-17'
  );

  assert.equal(compact.filename, 'sees-stock-ledger-2026-12-17.csv');
  const compactLines = compact.csv.split('\r\n');
  assert.equal(
    compactLines[0],
    'Material,Category,Owned,Plan Need,Reserved,Free,Short,Unit Buy Cost (Yen),Shortage Cost (Yen),Where to Get,Used By (Craft / Maybe)'
  );
  // Header + data rows, no section comments
  assert.equal(compactLines.length, compact.materialCount + 1);
  assert.equal(compact.csv.includes('# '), false);

  // Full stock includes all resources
  assert.equal(full.materialCount, state.resources.length);
  assert.equal(full.omittedZeroStockCount, 0);
  assert.ok(full.csv.includes('Gold Quartz,'));

  // Shortages appear at the very top of the stock ledger
  const firstDataRow = compactLines[1];
  const firstCols = firstDataRow.split(',');
  const shortVal = Number(firstCols[6]);
  assert.ok(shortVal > 0, 'first row in stock ledger should be a shortage material');
});

test('full-catalog CSV includes SEES Current Roster Detail and unowned Police & Mayoido shop gear while skipping Skip items', () => {
  let state = createSeedState();
  // Reserve Swan Legs and mark Kanesada as Skip for MC
  state = toggleReserveGear(state, 'may-swan-legs').state;
  state = setMemberPlanStatus(state, 'pol-kane-sada', 'mc', 'Skip');

  const full = buildPlannerCsvExport(
    state,
    { mode: 'full-catalog', includeUnusedZeroStock: false },
    undefined,
    '2026-12-17'
  );

  assert.equal(full.filename, 'sees-full-catalog-2026-12-17.csv');
  assert.ok(full.csv.includes('# SEES CURRENT ROSTER DETAIL'));
  assert.ok(full.csv.includes('MC,Makoto Yuki,Fool,68,1H Sword,Blessed Blade,Tactical Haori,Strider Boots,Omega Drive,228,94,178,88'));
  assert.ok(full.csv.includes('Koromaru,Koromaru,Strength,65,Knife,Shadow Kunai,Cerberus Coat,N/A,Agni Charm,218,97,182,,'));
  assert.ok(full.csv.includes('Fuuka,Fuuka Yamagishi,Priestess,66,Navigator,N/A (Navigator),Aegis Silk Jacket,Feather Pumps,Invigorate Ring,,,174,92,'));

  // Reserved Swan Legs is marked Craft (Reserved)
  const swanLine = full.csv.split('\r\n').find((line) => line.startsWith('Swan Legs,'));
  assert.ok(swanLine?.includes('Craft (Reserved),Reserved (Ready)'));

  // Unowned Police Station gear (Apollo Bow) is included with Yen affordability
  const apolloLine = full.csv.split('\r\n').find((line) => line.startsWith('Apollo Bow,'));
  assert.ok(apolloLine?.includes('Unplanned Shop,Affordable now,Weapon,Tatsumi Police Station,"84,000 Yen"'));

  // Kanesada was marked Skip for its only eligible member (MC) so it is omitted
  const kanesadaLine = full.csv.split('\r\n').find((line) => line.startsWith('Kanesada,'));
  assert.equal(kanesadaLine, undefined);
});

test('CSV exports reflect live mutations across Yen, roster, stock, plans, gear, and resources immediately', () => {
  let state = createSeedState();
  state = {
    ...state,
    yen: 1968876,
    members: state.members.map((m) => (m.id === 'mc' ? { ...m, level: 74 } : m)),
    resources: [
      ...state.resources.map((r) => (r.name === 'Ruby' ? { ...r, owned: 42 } : r)),
      {
        id: 'res-test-void',
        name: 'Void Pearl',
        category: 'Gems & Materials',
        owned: 3,
        buyCostYen: 5000,
        sourceNote: 'Adamah Chests',
      },
    ],
    gear: [
      ...state.gear,
      {
        id: 'pol-test-edge',
        name: 'Test Edge',
        slot: 'Weapon',
        source: 'Tatsumi Police Station',
        memberIds: ['mc'],
        atk: 350,
        acc: 99,
        priceYen: 90000,
        effect: '+Crit Up',
        owned: false,
      },
    ],
  };
  state = setMemberPlanStatus(state, 'pol-test-edge', 'mc', 'Craft');

  const brief = buildPlannerCsvExport(
    state,
    { mode: 'priority-brief', includeUnusedZeroStock: false },
    undefined,
    '2026-12-23'
  );
  assert.ok(brief.csv.includes('1968876,'));
  assert.ok(brief.csv.includes('MC,Makoto Yuki,Fool,74,'));
  assert.ok(brief.csv.includes('Test Edge,Craft,Affordable now,Weapon,Tatsumi Police Station,"90,000 Yen"'));
  assert.ok(brief.csv.includes('Ruby,Gems & Materials,42,'));
  assert.ok(brief.csv.includes('Void Pearl,Gems & Materials,3,'));

  const roster = buildPlannerCsvExport(
    state,
    { mode: 'roster-detail', includeUnusedZeroStock: false },
    undefined,
    '2026-12-23'
  );
  assert.ok(roster.csv.includes('MC,Makoto Yuki,Fool,74,'));
  assert.ok(roster.csv.includes('Test Edge (Craft)'));

  const ledger = buildPlannerCsvExport(
    state,
    { mode: 'stock-ledger', includeUnusedZeroStock: false },
    undefined,
    '2026-12-23'
  );
  assert.ok(ledger.csv.includes('Ruby,Gems & Materials,42,'));
  assert.ok(ledger.csv.includes('Void Pearl,Gems & Materials,3,0,0,3,0,5000,,Adamah Chests,'));

  const full = buildPlannerCsvExport(
    state,
    { mode: 'full-catalog', includeUnusedZeroStock: false },
    undefined,
    '2026-12-23'
  );
  assert.ok(full.csv.includes('1968876,'));
  assert.ok(full.csv.includes('Void Pearl,Gems & Materials,3,'));
  assert.ok(full.csv.includes('Test Edge,Craft,Affordable now,'));
});

