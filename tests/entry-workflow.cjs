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
  assert.equal(displayFishCount({ quantity: 5000 }), 48);
  assert.equal(displayFishCount({ quantity: 12 }), 12);
  assert.equal(displayFishCount({ quantity: 350 }), 48);
  assert.equal(displayFishCount({ quantity: 350 }, 1, 16), 16);
  assert.match(displayGroup({ fishTypeName: 'Silver', quantity: 300, estimated: true, grade: 'Piç' }), /≈ 300.*Piç/);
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
