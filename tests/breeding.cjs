const { test } = require('node:test');
const assert = require('node:assert/strict');
const isolatedStore = require('./helpers/store.cjs');
function harness() {
  const { load, state } = isolatedStore();
  const service = load('src/services/breedingService.ts').breedingService;
  const today = load('src/utils/reportPeriod.ts').calendarDay(new Date());
  const input = {
    pairId: 'p',
    fishTypeId: 'f',
    eggCollectedOn: today,
    tankId: 't',
    quantity: 300,
    countKind: 'estimated',
    notes: '',
  };
  const move = (id, op, kind, more = {}) => service.move(id, op, { type: kind, date: today, note: '', ...more });
  async function growing(id = 'batch') {
    await service.startBatch(id, input);
    await move(id, id + 'swim', 'swim');
    await move(id, id + 'count', 'count', { quantity: 100, countKind: 'exact' });
  }
  return {
    state,
    service,
    today,
    input,
    move,
    growing,
    tanks: load('src/services/tankService.ts').tankService,
    utils: load('src/utils/breeding.ts'),
  };
}
test('egg count stays separate from fry, new event creation is atomic and retryable', async () => {
  const { service, state, input } = harness();
  await service.startBatch('batch', input);
  await service.startBatch('batch', input);
  assert.equal(state['fryBatches/batch'].quantity, null);
  assert.equal(state['fryBatches/batch'].eggQuantity, 300);
  assert.equal(state['spawnEvents/batch'].fryBatchId, 'batch');
  assert.equal(state['spawnEvents/old'].unknownLegacyField, 'leave alone');
});
test('unknown numbers are not zero, no loss before count and free swim', async () => {
  const { service, move, input, state } = harness();
  await service.startBatch('batch', { ...input, countKind: 'unknown', quantity: null });
  await assert.rejects(move('batch', 'count', 'count', { quantity: 10, countKind: 'exact' }), /serbest/);
  await assert.rejects(move('batch', 'loss', 'loss', { quantity: 1 }), /sayım/);
  assert.equal(state['fryBatches/batch'].quantity, null);
});
test('split, merge and stock release preserve total quantity and retries do not duplicate', async () => {
  const { state, growing, move } = harness();
  await growing();
  await move('batch', 'split', 'split', { quantity: 40, tankId: 'u' });
  assert.equal(state['fryBatches/batch'].quantity, 60);
  assert.equal(state['fryBatches/split'].quantity, 40);
  await move('split', 'transfer', 'transfer', { tankId: 't' });
  await move('split', 'merge', 'merge', { targetBatchId: 'batch' });
  assert.equal(state['fryBatches/batch'].quantity, 100);
  assert.equal(state['fryBatches/split'].stage, 'closed');
  await move('batch', 'ready', 'ready');
  await move('batch', 'release', 'stock', { quantity: 70, stockId: 's' });
  await move('batch', 'release', 'stock', { quantity: 70, stockId: 's' });
  assert.equal(state['fryBatches/batch'].quantity, 30);
  assert.equal(state['tankStocks/s'].quantity, 110);
});
test('overselling, incompatible stock and negative counts leave both records intact', async () => {
  const { state, growing, move } = harness();
  await growing();
  await move('batch', 'ready', 'ready');
  await assert.rejects(move('batch', 'release', 'stock', { quantity: 101, stockId: 's' }), /yeterli/);
  state['tankStocks/s'].unitCost = 20;
  await assert.rejects(move('batch', 'release', 'stock', { quantity: 10, stockId: 's' }), /üretim/);
  await assert.rejects(move('batch', 'count', 'count', { quantity: -2, countKind: 'exact' }), /tam adet/);
  assert.equal(state['fryBatches/batch'].quantity, 100);
  assert.equal(state['tankStocks/s'].quantity, 40);
});
test('merge keeps lineage and uncertainty, never invents a precise age for mixed batches', async () => {
  const { state, growing, move } = harness();
  await growing('a');
  await growing('b');
  state['fryBatches/b'].pairId = 'another';
  state['fryBatches/b'].pairCode = '19';
  state['fryBatches/b'].countKind = 'estimated';
  state['fryBatches/b'].eggCollectedOn = '2026-01-01';
  await move('b', 'merge', 'merge', { targetBatchId: 'a' });
  const a = state['fryBatches/a'];
  assert.equal(a.quantity, 200);
  assert.equal(a.countKind, 'estimated');
  assert.equal(a.pairId, null);
  assert.equal(a.mixedAges, true);
  assert.deepEqual(Array.from(a.sourceBatchIds).sort(), ['a', 'b']);
});
test('count validation and Turkish day based ages', () => {
  const { utils } = harness();
  assert.equal(utils.daysSince('2026-12-20', '2026-12-24'), 4);
  assert.equal(utils.validDay('2026-02-30'), false);
  assert.throws(() => utils.wholeQuantity(''));
  assert.throws(() => utils.wholeQuantity(1.5));
});

test('stock read retains cumulative deaths and loss when editing a selected tank', async () => {
  const { state, tanks } = harness();
  state['tankStocks/s'].deathCount = 7;
  state['tankStocks/s'].totalDeathLoss = 140;
  const [byTank] = await tanks.getTankStocks('t');
  const [all] = await tanks.getAllTankStocks();
  assert.equal(byTank.deathCount, 7);
  assert.equal(byTank.totalDeathLoss, 140);
  assert.equal(byTank.deathCount, all.deathCount);
});
test('pair fields retain prior data and rejects duplicate codes', async () => {
  const { state, service } = harness();
  state['breedingPairs/p'].notes = 'Eski not';
  state['breedingPairs/p'].custom = 'koru';
  await service.savePair('p', {
    pairCode: '18',
    maleFishId: 'f',
    femaleFishId: 'f',
    tankId: 't',
    isActive: false,
    notes: 'Yeni not',
  });
  assert.equal(state['breedingPairs/p'].custom, 'koru');
  assert.equal(state['breedingPairs/p'].isActive, false);
  await assert.rejects(
    service.savePair(
      'other',
      { pairCode: '18', maleFishId: 'f', femaleFishId: 'f', tankId: 't', isActive: true, notes: '' },
      true,
    ),
    /kullanılıyor/,
  );
});
