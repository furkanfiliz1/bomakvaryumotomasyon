const { test } = require('node:test');
const assert = require('node:assert/strict');
const isolatedStore = require('./helpers/store.cjs');

function harness(seed = {}) {
  const { load, state } = isolatedStore();
  Object.assign(state, seed);
  return { state, ...load('src/services/deleteService.ts') };
}

test('only empty, unused stock rows are deleted', async () => {
  const { state, deleteRecords } = harness({
    'tankStocks/empty': { tankId: 't', fishTypeId: 'f', quantity: 0 },
    'tankStocks/unknown': { tankId: 't', fishTypeId: 'f', quantity: 0, unknown: true },
    'tankStocks/dead': { tankId: 't', fishTypeId: 'f', quantity: 0, deathCount: 2 },
    'tankStocks/sold': { tankId: 't', fishTypeId: 'f', quantity: 0 },
    'sales/one': { items: [], inventoryEffects: { sold: -5 } },
  });
  const failed = await deleteRecords('stock', ['s', 'empty', 'unknown', 'dead', 'sold']);
  assert.deepEqual([...failed.keys()], ['s', 'unknown', 'dead', 'sold']);
  assert.equal(state['tankStocks/empty'], undefined);
  assert.ok(state['tankStocks/s']);
});

test('a tank in the plan, holding fish or named in a purchase stays', async () => {
  const { state, deleteRecords } = harness({
    'tanks/planned': { name: 'C' },
    'tanks/bought': { name: 'D' },
    'aquariumLayouts/current': { plan: { tanks: [{ id: 'planned' }] } },
    'purchases/one': { items: [{ tankId: 'bought' }] },
    'breedingPairs/p': { isActive: false },
  });
  const failed = await deleteRecords('tank', ['t', 'planned', 'bought', 'u']);
  assert.deepEqual([...failed.keys()], ['t', 'planned', 'bought']);
  assert.equal(state['tanks/u'], undefined);
});

test('records in use stay and unused ones are deleted', async () => {
  const { state, deleteRecords } = harness({
    'customers/used': {},
    'customers/free': {},
    'sales/one': { customerId: 'used', items: [] },
    'expenseCategories/feed': { name: 'Yem' },
    'expenseCategories/other': { name: 'Kargo' },
    'expenses/one': { category: 'yem' },
  });
  assert.deepEqual([...(await deleteRecords('customer', ['used', 'free'])).keys()], ['used']);
  assert.deepEqual([...(await deleteRecords('expenseCategory', ['feed', 'other'])).keys()], ['feed']);
  assert.deepEqual([...(await deleteRecords('fish', ['f'])).keys()], ['f']);
  assert.equal(state['customers/free'], undefined);
  assert.equal(state['expenseCategories/other'], undefined);
});

test('an untouched egg batch is removed with its records; a processed one stays', async () => {
  const { state, deleteRecords } = harness({
    'breedingPairs/p': { pairCode: '18', lastEggCollectedOn: '2026-02-01' },
    'fryBatches/a': { pairId: 'p', stage: 'eggs', spawnEventId: 'a' },
    'fryBatches/b': { pairId: 'p', stage: 'growing' },
    'spawnEvents/a': { pairId: 'p', eggCollectedOn: '2026-02-01' },
    'spawnEvents/b': { pairId: 'p', eggCollectedOn: '2026-01-01' },
    'fryMovements/a': { batchId: 'a', type: 'start' },
  });
  const failed = await deleteRecords('batch', ['a', 'b']);
  assert.deepEqual([...failed.keys()], ['b']);
  assert.equal(state['fryBatches/a'], undefined);
  assert.equal(state['spawnEvents/a'], undefined);
  assert.equal(state['fryMovements/a'], undefined);
  assert.equal(state['breedingPairs/p'].lastEggCollectedOn, '2026-01-01');
});

test('standalone legacy spawn may be explicitly removed but linked and new events stay', async () => {
  const { state, deleteRecords } = harness({
    'breedingPairs/p': { pairCode: '18', lastEggCollectedOn: '2026-02-01' },
    'spawnEvents/legacy': { pairId: 'p', date: '2026-01-01' },
    'spawnEvents/linked': { pairId: 'p', eggCollectedOn: '2026-02-01' },
    'spawnEvents/new': { pairId: 'p', schemaVersion: 1, fryBatchId: 'batch' },
    'fryBatches/batch': { pairId: 'p', spawnEventId: 'linked' },
  });
  const result = await deleteRecords('spawn', ['legacy', 'linked', 'new']);
  assert.deepEqual([...result.keys()], ['linked', 'new']);
  assert.equal(state['spawnEvents/legacy'], undefined);
  assert.ok(state['spawnEvents/linked']);
  assert.ok(state['spawnEvents/new']);
  assert.equal(state['breedingPairs/p'].lastEggCollectedOn, '2026-02-01');
});

test('bulk legacy cleanup removes only standalone history, preserves stock, new event and linked pair', async () => {
  const { state, deleteRecords } = harness({
    'breedingPairs/p': { pairCode: '18', lastEggCollectedOn: '2026-06-01' },
    'spawnEvents/oldA': { pairId: 'p', date: '2026-01-01' },
    'spawnEvents/oldB': { pairId: 'p', date: '2026-02-01' },
    'spawnEvents/stock': { pairId: 'p', date: '2026-03-01' },
    'spawnEvents/new': { pairId: 'p', schemaVersion: 1, eggCollectedOn: '2026-06-01', fryBatchId: 'new' },
    'fryBatches/new': { pairId: 'p', spawnEventId: 'new', stage: 'eggs' },
    'tankStocks/s': { quantity: 40, frySourceIds: ['stock'] },
  });
  const failed = await deleteRecords('spawn', ['oldA', 'oldB', 'stock', 'new']);
  assert.deepEqual([...failed.keys()], ['stock', 'new']);
  assert.equal(state['spawnEvents/oldA'], undefined);
  assert.equal(state['spawnEvents/oldB'], undefined);
  assert.ok(state['spawnEvents/stock']);
  assert.ok(state['spawnEvents/new']);
  assert.ok(state['fryBatches/new']);
  assert.equal(state['tankStocks/s'].quantity, 40);
  assert.equal(state['breedingPairs/p'].lastEggCollectedOn, '2026-06-01');
});


test('tank with inactive production, zero stock or prior movement is preserved during cleanup', async () => {
  const { state, deleteRecords } = harness({
    'tanks/zero': {},
    'tanks/past-pair': {},
    'tanks/past-fry': {},
    'tanks/moved': {},
    'tankStocks/zero': { tankId: 'zero', quantity: 0 },
    'breedingPairs/past': { tankId: 'past-pair', isActive: false },
    'fryBatches/past': { tankId: 'past-fry', stage: 'closed' },
    'tankMovements/m': { outputs: [{ tankId: 'moved' }] },
  });
  const ids = ['zero', 'past-pair', 'past-fry', 'moved'];
  const result = await deleteRecords('tank', ids);
  assert.deepEqual([...result.keys()], ids);
  assert.ok(ids.every(id => state['tanks/' + id]));
});

test('empty old tank can be removed from display without deleting stock or sale history; occupied and placed tanks stay', async () => {
  const { load, state } = isolatedStore();
  Object.assign(state, {
    'aquariumLayouts/current': { inventoryId: 'live', plan: { tanks: [{ id: 'placed' }] } },
    'tanks/beta': { name:'Beta', code:'B1', legacyClosed:true },
    'tanks/occupied': { name:'Occupied' },
    'tanks/placed': { name:'Placed' },
    'tankStocks/beta': { tankId:'beta', quantity:0 },
    'tankStocks/occupied': { tankId:'occupied', quantity:0, unknown:true },
    'sales/beta': { items:[{ tankId:'beta', tankName:'Beta', stockId:'beta', quantity:10, total:100 }], total:100 },
  });
  const { tankService } = load('src/services/tankService.ts');
  await tankService.setLegacyTankRemoved('beta', true);
  assert.equal(state['tanks/beta'].legacyRemoved,true);
  assert.equal(state['tankStocks/beta'].quantity,0);
  assert.equal(state['sales/beta'].items[0].tankId,'beta');
  assert.equal(state['sales/beta'].total,100);
  await assert.rejects(tankService.setLegacyTankRemoved('occupied', true), /Önce stok/);
  await assert.rejects(tankService.setLegacyTankRemoved('placed', true), /yerleşim dışındaki/);
  await tankService.setLegacyTankRemoved('beta', false);
  assert.equal(state['tanks/beta'].legacyRemoved,false);
});
