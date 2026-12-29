const { test } = require('node:test');
const assert = require('node:assert/strict');
const store = require('./helpers/store.cjs');

test('three-way physical split retains the original immutable stock and breeding slots in the selected compartment', () => {
  const { load } = store();
  const { divide } = load('src/utils/partitions.ts');
  const before = [{ id: 'main', slots: ['main', 'old'], share: 10000 }];
  const after = divide(before, { type: 'split-many', id: 'main', newIds: ['a', 'c'], keepIndex: 1 });
  assert.equal(after.length, 3);
  assert.equal(after[1].id, 'main');
  assert.deepEqual([...after[1].slots], ['main', 'old']);
  assert.equal(
    after.reduce((n, p) => n + p.share, 0),
    10000,
  );
  assert.throws(() => divide(before, { type: 'split-many', id: 'main', newIds: ['a', 'a'], keepIndex: 0 }), /Geçerli/);
});
test('a remembered price uses fish and grade, preserves other prices and does not count twice on retry', async () => {
  const { load, state } = store();
  const { receive } = load('src/services/stockMovementService.ts');
  const { gradePrice, suggestedSalePrice } = load('src/utils/saleSuggestions.ts');
  state['fishes/f'].gradePrices = { 'Satış altı': 10 };
  const input = { tankId: 't', sectionId: 'main', fishTypeId: 'f', grade: 'Satış', quantity: 25, estimatedPrice: 25 };
  const id = await receive(input, 'entry', true);
  await receive(input, 'entry', true);
  assert.equal(state['tankStocks/' + id].quantity, 25);
  assert.equal(gradePrice(state['fishes/f'], 'Satış'), 25);
  assert.equal(gradePrice(state['fishes/f'], 'Satış altı'), 10);
  assert.equal(suggestedSalePrice({ grade: 'Satış', estimatedPrice: 15 }, state['fishes/f']), 25);
  assert.equal(suggestedSalePrice({ grade: 'Satış', estimatedPrice: 15 }, { gradePrices: { Satış: 0 } }), 0);
  assert.equal(Object.keys(state).filter((k) => k.startsWith('spawnEvents/')).length, 1);
});
test('a production colony remains separate from ordinary broodstock and moves with colony identity', async () => {
  const { load, state } = store();
  const { receive, distribute } = load('src/services/stockMovementService.ts');
  const input = {
    tankId: 't',
    sectionId: 'main',
    fishTypeId: 'f',
    grade: 'Damızlık',
    quantity: 12,
    purpose: 'breeding',
  };
  const colony = await receive({ ...input, colony: true }, 'colony');
  const normal = await receive(input, 'normal');
  assert.notEqual(colony, normal);
  const row = { ...state['tankStocks/' + colony], id: colony };
  await distribute(
    [row],
    [{ tankId: 'u', sectionId: 'main', quantity: 5, grade: 'Damızlık', estimated: false }],
    0,
    'move',
    true,
  );
  assert.equal(state['tankStocks/' + colony].quantity, 7);
  assert.ok(Object.values(state).some((s) => s.tankId === 'u' && s.colony && s.quantity === 5));
});
test('visual occupancy includes actual active pairs, estimated counts and relative density without duplicating a pair', () => {
  const { load } = store();
  const { pairOccupancy, rackOccupancy, displayFishCount, displayGroup } = load('src/utils/layoutOccupancy.ts');
  const pairs = pairOccupancy([
    {
      id: 'p',
      pairCode: 'FF1',
      tankId: 't',
      sectionId: 'main',
      isActive: true,
      maleFishId: 'f',
      maleFishName: 'Silver',
      femaleFishName: 'Silver',
    },
    { id: 'x', tankId: 't', isActive: false },
  ]);
  assert.equal(pairs.length, 1);
  assert.equal(pairs[0].quantity, 2);
  assert.equal(rackOccupancy([{ id: 't' }], pairs).pairs, 1);
  assert.equal(rackOccupancy([{ id: 't' }], pairs).occupied, 1);
  assert.ok(displayFishCount({ quantity: 300 }) > displayFishCount({ quantity: 2 }));
  assert.equal(displayFishCount({ quantity: 5000 }), 30);
  assert.equal(displayFishCount({ quantity: 12 }), 12);
  assert.equal(displayFishCount({ quantity: 350 }), 30);
  assert.equal(displayFishCount({ quantity: 350 }, 1, 16), 16);
  assert.match(
    displayGroup({ fishTypeName: 'Silver', quantity: 300, estimated: true, grade: 'Piç' }),
    /≈ 300.*Yeni yavru/,
  );
});

test('3D stock labels sit in front of shelf boards even for recessed tanks and divided sections', () => {
  const { load } = store();
  const { rackLabelPlacement } = load('src/utils/layoutOccupancy.ts');
  const rack = { w: 200, d: 65, shelfHeights: [20, 150] };
  const tank = { x: 20, z: 0, w: 160, d: 40, h: 35, angle: 0, level: 1 };
  const left = rackLabelPlacement(rack, tank, -40, 80, 0.4);
  const right = rackLabelPlacement(rack, tank, 40, 80, 0.4);
  assert.ok(left.z > rack.d / 2 + 1.5);
  assert.equal(left.y - left.height / 2, rack.shelfHeights[1] + 2);
  assert.equal(right.x - left.x, 80);
  assert.equal(left.z, right.z);
  assert.ok(left.width < 80);
  assert.ok(Math.abs(left.height / left.width - 0.4) < 1e-9);
  const { displayGroup } = load('src/utils/layoutOccupancy.ts');
  assert.equal(
    displayGroup({ fishTypeName: 'Mavi Prenses', quantity: 2, grade: 'Damızlık', purpose: 'breeding' }),
    'Mavi Prenses · 2 · Damızlık',
  );
  const rotated = rackLabelPlacement(rack, { ...tank, angle: 90 }, 0, 80, 0.4);
  assert.ok(rotated.z > rack.d / 2 + 1.5);
});

test('bulk intake commits multiple groups, duplicate identities, prices and one pair in a single idempotent transaction', async () => {
  const { load, state } = store();
  const { receiveMany } = load('src/services/stockMovementService.ts');
  state['fishes/g'] = { name: 'Mavi Prenses', gradePrices: { Damızlık: 200 } };
  const base = {
    tankId: 't',
    sectionId: 'main',
    fishTypeId: 'f',
    grade: 'Satış',
    quantity: 2,
    estimatedPrice: 25,
    origin: 'purchase',
    unitCost: 10,
  };
  const groups = [
    { input: base, rememberGradePrice: true },
    { input: { ...base, quantity: 3, unitCost: 20 }, rememberGradePrice: true },
    {
      input: {
        ...base,
        fishTypeId: 'g',
        grade: 'Damızlık',
        purpose: 'breeding',
        colony: true,
        quantity: 12,
        estimatedPrice: 0,
      },
    },
    { input: { ...base, quantity: 0, unknown: true, estimatedPrice: 25 } },
  ];
  const pair = {
    tankId: 't',
    sectionId: 'main',
    pairCode: 'T1',
    maleFishId: 'f',
    femaleFishId: 'g',
    isActive: true,
    notes: '',
  };
  const result = await receiveMany(groups, 'multi', pair);
  const repeated = await receiveMany(groups, 'multi', pair);
  assert.equal(result.stockIds.join(','), repeated.stockIds.join(','));
  assert.equal(result.stockIds[0], result.stockIds[1]);
  const merged = state['tankStocks/' + result.stockIds[0]];
  assert.equal(merged.quantity, 5);
  assert.equal(merged.unitCost, 16);
  assert.equal(merged.totalCost, 80);
  assert.equal(state['tankStocks/' + result.stockIds[2]].quantity, 12);
  assert.equal(state['tankStocks/' + result.stockIds[3]].unknown, true);
  assert.equal(state['breedingPairs/multi'].femaleFishName, 'Mavi Prenses');
  assert.equal(state['breedingPairCodes/t1'].pairId, 'multi');
  assert.equal(state['fishes/f'].gradePrices['Satış'], 25);
  assert.equal(state['fishes/g'].gradePrices.Damızlık, 200);
  assert.equal(state['tankMovements/multi'].type, 'add-many');
});

test('bulk intake rejects invalid group or reused pair code without partial stock or price writes', async () => {
  const { load, state } = store();
  const { receiveMany } = load('src/services/stockMovementService.ts');
  const base = { tankId: 't', sectionId: 'main', fishTypeId: 'f', grade: 'Satış', quantity: 8, estimatedPrice: 25 };
  const before = JSON.stringify(state);
  await assert.rejects(
    receiveMany([{ input: base, rememberGradePrice: true }, { input: { ...base, fishTypeId: 'missing' } }], 'bad'),
    /bulunamadı/,
  );
  assert.equal(JSON.stringify(state), before);
  await assert.rejects(
    receiveMany([{ input: base }], 'bad-pair', {
      tankId: 't',
      sectionId: 'main',
      pairCode: '18',
      maleFishId: 'f',
      femaleFishId: 'f',
      isActive: true,
      notes: '',
    }),
    /kodu/,
  );
  assert.equal(JSON.stringify(state), before);
  await assert.rejects(
    receiveMany(
      [
        { input: base, rememberGradePrice: true },
        { input: { ...base, estimatedPrice: 35 }, rememberGradePrice: true },
      ],
      'conflict',
    ),
    /varsayılan fiyat/,
  );
  assert.equal(JSON.stringify(state), before);
});

test('wrong stock correction removes only selected quantity or unknown group, preserving history and idempotency', async () => {
  const { load, state } = store();
  const { removeStockQuantity, receive } = load('src/services/stockMovementService.ts');
  Object.assign(state['tankStocks/s'], { unitCost: 5, totalCost: 200, deathCount: 2, totalDeathLoss: 10 });
  state['sales/a'] = { items: [{ stockId: 's', quantity: 3 }] };
  const before = { ...state['tankStocks/s'], id: 's' };
  await removeStockQuantity(before, 12, 'correction', 'Yanlış giriş');
  await removeStockQuantity(before, 12, 'correction', 'Yanlış giriş');
  assert.equal(state['tankStocks/s'].quantity, 28);
  assert.equal(state['tankStocks/s'].totalCost, 140);
  assert.equal(state['tankStocks/s'].deathCount, 2);
  assert.equal(state['tankStocks/s'].totalDeathLoss, 10);
  assert.equal(state['sales/a'].items[0].quantity, 3);
  assert.equal(state['tankMovements/correction'].type, 'correction');
  await assert.rejects(removeStockQuantity(before, 12, 'stale'), /Stok değişti/);
  await removeStockQuantity({ ...state['tankStocks/s'], id: 's' }, 28, 'whole');
  assert.equal(state['tankStocks/s'].quantity, 0);
  assert.equal(state['tankStocks/s'].totalCost, 0);
  const id = await receive({ tankId: 't', sectionId: 'main', fishTypeId: 'f', quantity: 0, unknown: true }, 'unknown');
  await removeStockQuantity({ ...state['tankStocks/' + id], id }, 0, 'unknown-remove');
  assert.equal(state['tankStocks/' + id].unknown, false);
  assert.equal(state['tankStocks/' + id].quantity, 0);
});

test('renamed fry grades preserve price and stock keys; Sırtlanmış is an independent size', async () => {
  const { load, state } = store();
  const { grades, gradeLabel, stockLabel } = load('src/utils/partitions.ts');
  const { gradePrice } = load('src/utils/saleSuggestions.ts');
  const { displaySizeFactor } = load('src/utils/layoutOccupancy.ts');
  const { receive } = load('src/services/stockMovementService.ts');
  assert.equal(gradeLabel('Piç'), 'Yeni yavru');
  assert.equal(gradeLabel('Piç üstü'), 'Yavru');
  assert.equal(grades.map(gradeLabel).slice(-4).join(','), 'Sırtlanmış,Yavru,Yeni yavru,Karışık boy');
  assert.match(stockLabel({ grade: 'Piç üstü' }), /Yavru/);
  state['fishes/f'].gradePrices = { Piç: 3, 'Piç üstü': 5 };
  assert.equal(gradePrice(state['fishes/f'], 'Piç'), 3);
  assert.equal(gradePrice(state['fishes/f'], 'Piç üstü'), 5);
  assert.ok(displaySizeFactor({ grade: 'Piç üstü' }) < displaySizeFactor({ grade: 'Sırtlanmış' }));
  assert.ok(displaySizeFactor({ grade: 'Sırtlanmış' }) < displaySizeFactor({ grade: 'Satış altının altı' }));
  const row = { tankId: 't', sectionId: 'main', fishTypeId: 'f', grade: 'Piç', quantity: 150, estimatedPrice: 3 };
  const source = await receive(row, 'original');
  const copy = await receive({ ...row, tankId: 'u' }, 'new-entry');
  assert.notEqual(source, copy);
  assert.equal(state['tankStocks/' + source].quantity, 150);
  assert.equal(state['tankStocks/' + copy].quantity, 150);
  const newStage = await receive({ ...row, grade: 'Sırtlanmış', estimatedPrice: 8 }, 'new-stage', true);
  assert.notEqual(newStage, source);
  assert.equal(state['fishes/f'].gradePrices['Sırtlanmış'], 8);
  assert.equal(state['fishes/f'].gradePrices['Piç'], 3);
});

test('partial grade change in the same tank and during transfer preserves cost, lineage and estimates', async () => {
  const { load, state } = store();
  const { receive, distribute } = load('src/services/stockMovementService.ts');
  state['fishes/f'].gradePrices = { 'Piç üstü': 5, Sırtlanmış: 12, 'Satış altı': 20 };
  const input = {
    tankId: 't',
    sectionId: 'main',
    fishTypeId: 'f',
    grade: 'Piç üstü',
    estimated: true,
    quantity: 150,
    estimatedPrice: 5,
    unitCost: 2,
    origin: 'purchase',
    purpose: 'sale',
    frySourceIds: ['batch-a'],
    fryAgeFrom: '2026-11-01',
    fryAgeThrough: '2026-11-01',
  };
  const id = await receive(input, 'grow-add');
  const existing = await receive(
    { ...input, grade: 'Sırtlanmış', quantity: 20, unitCost: 3, estimatedPrice: 12 },
    'grow-existing',
  );
  const stock = (id) => ({ ...state['tankStocks/' + id], id });
  const source = stock(id);
  const out = { tankId: 't', sectionId: 'main', grade: 'Sırtlanmış', quantity: 100, estimated: true };
  await assert.rejects(distribute([source], [{ ...out, grade: 'Piç üstü' }], 0, 'unchanged', true), /Farklı/);
  await assert.rejects(distribute([source], [{ ...out, grade: 'Wrong' }], 0, 'invalid', true), /geçersiz/);
  await assert.rejects(distribute([source], [{ ...out, quantity: 151 }], 0, 'overflow', true), /geçersiz/);
  await assert.rejects(distribute([source], [{ ...out, estimated: false }], 0, 'precision', true), /geçersiz/);
  await distribute([source], [out], 0, 'grow-same', true);
  await distribute([source], [out], 0, 'grow-same', true);
  assert.equal(stock(id).quantity, 50);
  assert.equal(stock(id).grade, 'Piç üstü');
  assert.equal(stock(id).estimatedPrice, 5);
  assert.equal(stock(existing).quantity, 120);
  assert.equal(stock(existing).totalCost + stock(id).totalCost, 360);
  assert.equal(stock(existing).estimatedPrice, 12);
  assert.equal(stock(existing).estimated, true);
  assert.equal(stock(existing).frySourceIds.join(','), 'batch-a');
  assert.equal(state['tankMovements/grow-same'].type, 'grade');
  assert.equal(state['tankMovements/grow-same'].sources[0].grade, 'Piç üstü');
  await assert.rejects(distribute([source], [out], 0, 'stale-grow', true), /değişti/);
  await distribute(
    [stock(existing)],
    [{ ...out, tankId: 'u', grade: 'Satış altı', quantity: 40 }],
    0,
    'grow-move',
    true,
  );
  const moved = stock(state['tankMovements/grow-move'].outputs[0].stockId);
  assert.equal(moved.quantity, 40);
  assert.equal(moved.grade, 'Satış altı');
  assert.equal(moved.estimatedPrice, 20);
  assert.equal(moved.estimated, true);
  assert.equal(moved.frySourceIds.join(','), 'batch-a');
  assert.equal(stock(existing).quantity, 80);
  assert.ok(Math.abs(stock(existing).totalCost + moved.totalCost + stock(id).totalCost - 360) < 1e-8);
  assert.equal(state['tankMovements/grow-move'].type, 'transfer');
  assert.equal(state['tankMovements/grow-move'].loss, 0);
});
