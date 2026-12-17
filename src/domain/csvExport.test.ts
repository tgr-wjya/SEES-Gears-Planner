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
  // Compact total data rows should stay well under 50
  assert.ok(result.rowCount < 50, `expected compact CSV (<50 rows), got ${result.rowCount}`);

  // Includes summary Yen budget
  assert.ok(result.csv.includes('# SUMMARY'));
  assert.ok(result.csv.includes('142500,6,3,0,'));

  // Includes compressed recipe & stat deltas on a single line for Armor of Light (MC + Yukari)
  const armorLine = result.csv
    .split('\r\n')
    .find((line) => line.startsWith('Armor of Light,'));
  assert.ok(armorLine, 'Armor of Light row should exist');
  assert.ok(armorLine.includes('1x Nihil Cloth; 2x Diamond; 2x Ruby; 2x Sapphire'));
  assert.ok(armorLine.includes('MC (Lv68): DEF +132 vs Tactical Haori'));
  assert.ok(armorLine.includes('Yukari (Lv66): DEF +136 vs Aegis Silk Jacket'));

  // Includes material sourceNote ("Where to Get") and Used By mapping
  const rubyLine = result.csv.split('\r\n').find((line) => line.startsWith('Ruby,'));
  assert.ok(rubyLine, 'Ruby row should exist');
  assert.ok(rubyLine.includes('Harabah Rare Chests / Club Escapade'));
  assert.ok(rubyLine.includes('Balmung (Craft x2)'));
  assert.ok(rubyLine.includes("Lucifer's Blade (Maybe x3)"));

  // Chi You's Heart is 0-owned, YET needed by Shoes of Bane (Craft), so it MUST be included!
  const chiYouLine = result.csv
    .split('\r\n')
    .find((line) => line.startsWith("Chi You's Heart,"));
  assert.ok(chiYouLine, '0-owned material needed by Craft plan must be included');
  assert.ok(chiYouLine.includes('Chi You Heart Item'));

  // Unused 0-owned material (e.g. Gold Quartz) is omitted when includeUnusedZeroStock=false
  const goldQuartzOmitted = result.csv
    .split('\r\n')
    .find((line) => line.startsWith('Gold Quartz,'));
  assert.equal(goldQuartzOmitted, undefined);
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

test('full-catalog CSV includes Party Loadouts and unowned Police & Mayoido shop gear while skipping Skip items', () => {
  let state = createSeedState();
  // Reserve Balmung and mark Kanesada as Skip for MC
  state = toggleReserveGear(state, 'may-balmung').state;
  state = setMemberPlanStatus(state, 'pol-kane-sada', 'mc', 'Skip');

  const full = buildPlannerCsvExport(
    state,
    { mode: 'full-catalog', includeUnusedZeroStock: false },
    undefined,
    '2026-12-17'
  );

  assert.equal(full.filename, 'sees-full-catalog-2026-12-17.csv');
  assert.ok(full.csv.includes('# PARTY LOADOUTS'));
  assert.ok(full.csv.includes('MC,68,Blessed Blade,Tactical Haori,Strider Boots,Omega Drive,228,178,88'));
  assert.ok(full.csv.includes('Koromaru,65,Shadow Kunai,Cerberus Coat,N/A,Agni Charm,218,182,'));
  assert.ok(full.csv.includes('Fuuka,66,N/A (Navigator),Aegis Silk Jacket,Feather Pumps,Invigorate Ring,,174,92'));

  // Reserved Balmung is marked Craft (Reserved)
  const balmungLine = full.csv.split('\r\n').find((line) => line.startsWith('Balmung,'));
  assert.ok(balmungLine?.includes('Craft (Reserved),Reserved (Ready)'));

  // Unowned Police Station gear (Apollo Bow) is included with Yen affordability
  const apolloLine = full.csv.split('\r\n').find((line) => line.startsWith('Apollo Bow,'));
  assert.ok(apolloLine?.includes('Unplanned Shop,Affordable now,Weapon,Tatsumi Police Station,"84,000 Yen"'));

  // Kanesada was marked Skip for its only eligible member (MC) so it is omitted
  const kanesadaLine = full.csv.split('\r\n').find((line) => line.startsWith('Kanesada,'));
  assert.equal(kanesadaLine, undefined);
});
