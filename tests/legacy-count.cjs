const { test } = require('node:test');
const assert = require('node:assert/strict');
const store = require('./helpers/store.cjs');
function setup() {
  const { load, state } = store();
  state['aquariumLayouts/current'] = {
    inventoryId: 'new',
    plan: { tanks: [] },
  };
  state['tankStocks/s'] = {
    tankId: 't',
    fishTypeId: 'f',
    quantity: 945,
    unitCost: 2,
    version: 1,
  };
  return {
    state,
    recount: load('src/services/stockMovementService.ts').recount,
    before: { id: 's', ...state['tankStocks/s'] },
  };
}
test('legacy recount sets final remaining, tracks death once, and does not create a sale', async () => {
  const { state, recount, before } = setup();
  await recount(before, 120, 20, false, 25, 'count', true);
  await recount(before, 120, 20, false, 25, 'count', true);
  assert.equal(state['tankStocks/s'].quantity, 100);
  assert.equal(state['tankStocks/s'].deathCount, 20);
  assert.equal(state['tankStocks/s'].totalDeathLoss, 40);
  assert.equal(state['tankStocks/s'].totalCost, 200);
  assert.equal(state['tankStocks/s'].estimatedPrice, 25);
  assert.equal(state['tankMovements/count'].type, 'legacy-count');
  assert.equal(
    Object.keys(state).some((k) => k.startsWith('sales/')),
    false,
  );
  await assert.rejects(recount(before, 60, 0, false, 25, 'stale', true), /Stok değişti/);
});
test('legacy recount blocks closed, current, planned and previous-inventory tanks', async () => {
  for (const change of [
    (s) => {
      s['tanks/t'].legacyClosed = true;
    },
    (s) => {
      s['tanks/t'].legacyRemoved = true;
    },
    (s) => {
      s['tanks/t'].inventoryId = 'new';
    },
    (s) => {
      s['tanks/t'].inventoryId = 'old';
    },
    (s) => {
      s['tankStocks/s'].inventoryId = 'old';
    },
    (s) => {
      s['aquariumLayouts/current'].plan.tanks = [{ id: 't' }];
    },
  ]) {
    const { state, recount, before } = setup();
    change(state);
    await assert.rejects(recount(before, 0, 0, false, 25, 'blocked', true), /eski manuel/);
    assert.equal(state['tankStocks/s'].quantity, 945);
  }
});
test('test stock correction is limited to an unplaced current tank and does not record deaths', async () => {
  const { state, load } = store();
  state['aquariumLayouts/current'] = { inventoryId: 'new', plan: { tanks: [] } };
  state['tanks/t'].inventoryId = 'new';
  state['tankStocks/s'].inventoryId = 'new';
  const moves = load('src/services/stockMovementService.ts');
  const before = { id: 's', ...state['tankStocks/s'] };
  state['aquariumLayouts/current'].plan.tanks = [{ id: 't' }];
  await assert.rejects(moves.removeStockQuantity(before, 40, 'blocked', 'test', true), /Plandaki tank/);
  state['aquariumLayouts/current'].plan.tanks = [];
  await moves.removeStockQuantity(before, 40, 'correct', 'test', true);
  assert.equal(state['tankStocks/s'].quantity, 0);
  assert.equal(state['tankStocks/s'].deathCount, undefined);
  assert.equal(state['tankMovements/correct'].type, 'correction');
});
test('only empty unplaced current tanks can be retired, preserving stock and tank records', async () => {
  const { state, load } = store();
  state['aquariumLayouts/current'] = { inventoryId: 'new', plan: { tanks: [] } };
  state['tanks/t'].inventoryId = 'new';
  state['tankStocks/s'].inventoryId = 'new';
  const svc = load('src/services/tankService.ts').tankService;
  await assert.rejects(svc.setLegacyTankRemoved('t', true, true), /Önce stok/);
  state['tankStocks/s'].quantity = 0;
  state['aquariumLayouts/current'].plan.tanks = [{ id: 't' }];
  await assert.rejects(svc.setLegacyTankRemoved('t', true, true), /yerleşim dışındaki/);
  state['aquariumLayouts/current'].plan.tanks = [];
  await svc.setLegacyTankRemoved('t', true, true);
  assert.equal(state['tanks/t'].isActive, false);
  assert.equal(state['tanks/t'].legacyRemoved, true);
  assert.ok(state['tankStocks/s']);
  const archived = (await svc.getAllTanks()).find((t) => t.id === 't');
  assert.equal(archived.archived, true);
});
