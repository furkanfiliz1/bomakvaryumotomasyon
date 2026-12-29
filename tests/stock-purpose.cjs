const { test } = require('node:test');
const assert = require('node:assert/strict');
const store = require('./helpers/store.cjs');
function fixture() {
  const { load, state } = store();
  const moves = load('src/services/stockMovementService.ts');
  const utils = load('src/utils/stockPurpose.ts');
  const stock = (id) => ({ ...state['tankStocks/' + id], id });
  const input = {
    tankId: 't',
    sectionId: 'main',
    fishTypeId: 'f',
    grade: 'Damızlık',
    quantity: 10,
    estimated: false,
    unitCost: 2,
    estimatedPrice: 25,
  };
  return { load, state, moves, utils, stock, input };
}
test('production broodstock is excluded by purpose, not fish name or broodstock size', () => {
  const { utils, load } = fixture();
  const base = { tankId: 't', fishTypeId: 'f', quantity: 10, unitCost: 5, estimatedPrice: 25, grade: 'Damızlık' };
  assert.equal(utils.estimatedSaleValue({ ...base, purpose: 'breeding' }), 0);
  assert.equal(utils.estimatedSaleValue({ ...base, purpose: 'sale' }), 250);
  assert.equal(utils.estimatedSaleValue(base), 250); // Legacy is not silently reclassified.
  const report = load('src/pages/Reports/utils/reportCalculations.ts').calculateStockReport([
    { ...base, purpose: 'breeding' },
    { ...base, purpose: 'sale' },
  ]);
  assert.equal(report[0].totalCost, 50);
  assert.equal(report[0].estimatedValue, 0);
  assert.equal(report[0].potentialProfit, 0);
  assert.equal(report[1].estimatedValue, 250);
  assert.equal(report[1].potentialProfit, 200);
});
test('same species and size with different purpose remain separate groups', async () => {
  const { moves, input, stock } = fixture();
  const sale = await moves.receive({ ...input, purpose: 'sale' }, 'sale-add');
  const breeders = await moves.receive({ ...input, purpose: 'breeding' }, 'breeders-add');
  assert.notEqual(sale, breeders);
  assert.equal(stock(sale).quantity, 10);
  assert.equal(stock(breeders).quantity, 10);
  assert.equal(stock(breeders).purpose, 'breeding');
});
test('changing purpose preserves immutable stock references, quantity, money and count precision', async () => {
  const { moves, input, stock, state } = fixture();
  const id = await moves.receive(input, 'add');
  const before = stock(id);
  await moves.setStockPurpose(before, 'breeding', 'purpose');
  await moves.setStockPurpose(before, 'breeding', 'purpose');
  const after = stock(id);
  assert.equal(after.quantity, before.quantity);
  assert.equal(after.unitCost, before.unitCost);
  assert.equal(after.totalCost, before.totalCost);
  assert.equal(after.estimatedPrice, before.estimatedPrice);
  assert.equal(after.estimated, before.estimated);
  assert.equal(after.version, before.version + 1);
  assert.equal(state['tankMovements/purpose'].beforePurpose, 'sale');
  const next = await moves.receive(input, 'new-sale-intake');
  assert.notEqual(id, next);
  assert.equal(stock(id).quantity, 10);
  assert.equal(stock(next).purpose, 'sale');
  await assert.rejects(moves.setStockPurpose(before, 'sale', 'stale'), /Stok değişti/);
});
test('purpose update preserves unknown counts and rejects invalid or reused operations', async () => {
  const { moves, input, stock } = fixture();
  const id = await moves.receive({ ...input, unknown: true, quantity: 0 }, 'add-unknown');
  const before = stock(id);
  await moves.setStockPurpose(before, 'breeding', 'role');
  assert.equal(stock(id).unknown, true);
  assert.equal(stock(id).quantity, 0);
  await assert.rejects(moves.setStockPurpose(stock(id), 'invalid', 'invalid'), /kullanım amacı/);
  await assert.rejects(moves.setStockPurpose(before, 'sale', 'role'), /başka bir işleme/);
});
test('transfers keep broodstock purpose and do not merge with sale groups', async () => {
  const { moves, input, stock, state } = fixture();
  const breeder = await moves.receive({ ...input, purpose: 'breeding' }, 'add-breeders');
  const sale = await moves.receive({ ...input, tankId: 'u', purpose: 'sale' }, 'add-sale');
  await moves.distribute(
    [stock(breeder)],
    [{ tankId: 'u', sectionId: 'main', grade: 'Damızlık', quantity: 3, estimated: false }],
    0,
    'move',
    true,
  );
  assert.equal(stock(breeder).quantity, 7);
  assert.equal(stock(sale).quantity, 10);
  const transferred = Object.entries(state).filter(
    ([key, row]) => key.startsWith('tankStocks/') && row.tankId === 'u' && row.purpose === 'breeding',
  );
  assert.equal(transferred.length, 1);
  assert.equal(transferred[0][1].quantity, 3);
});
test('grading cannot silently mix production broodstock and sale stocks', async () => {
  const { moves, input, stock } = fixture();
  const breeder = await moves.receive({ ...input, purpose: 'breeding' }, 'a');
  const sale = await moves.receive({ ...input, purpose: 'sale' }, 'b');
  await assert.rejects(
    moves.distribute(
      [stock(breeder), stock(sale)],
      [{ tankId: 'u', sectionId: 'main', grade: 'Damızlık', quantity: 20, estimated: false }],
      0,
      'grade',
    ),
    /kullanım amacından/,
  );
  assert.equal(stock(breeder).quantity, 10);
  assert.equal(stock(sale).quantity, 10);
});
test('production broodstock cannot receive a fry batch as a sale stock target', async () => {
  const { load, state } = fixture();
  const service = load('src/services/breedingService.ts').breedingService;
  const today = load('src/utils/reportPeriod.ts').calendarDay(new Date());
  await service.startBatch('batch', {
    pairId: 'p',
    fishTypeId: 'f',
    eggCollectedOn: today,
    tankId: 't',
    quantity: null,
    countKind: 'unknown',
    notes: '',
  });
  const move = (op, type, more = {}) => service.move('batch', op, { type, date: today, note: '', ...more });
  await move('swim', 'swim');
  await move('count', 'count', { quantity: 10, countKind: 'exact' });
  await move('ready', 'ready');
  state['tankStocks/s'].purpose = 'breeding';
  await assert.rejects(move('release', 'stock', { quantity: 3, stockId: 's' }), /üretim stoku/);
  assert.equal(state['fryBatches/batch'].quantity, 10);
  assert.equal(state['tankStocks/s'].quantity, 40);
});

test('sale valuation groups keep known counts apart and exclude production, unpriced and unknown stocks', () => {
  const { utils } = fixture();
  const stocks = [
    { id: 'silver', fishTypeName: 'Silver', quantity: 10, estimatedPrice: 25 },
    { id: 'silver-large', fishTypeName: 'Silver', quantity: 2, estimatedPrice: 50 },
    { id: 'estimated', fishTypeName: 'Silver', estimated: true, quantity: 20, estimatedPrice: 10 },
    { id: 'breeder', purpose: 'breeding', quantity: 2, estimatedPrice: 500 },
    { id: 'unknown', unknown: true, estimated: true, quantity: 100, estimatedPrice: 25 },
    { id: 'unpriced', quantity: 100 },
    { id: 'sale-adult', purpose: 'sale', grade: 'Damızlık', quantity: 2, estimatedPrice: 100 },
  ];
  const { exact, estimated } = utils.saleValueRowsByCount(stocks);
  assert.deepEqual(
    Array.from(exact, (x) => x.id),
    ['silver', 'silver-large', 'sale-adult'],
  );
  assert.deepEqual(
    Array.from(estimated, (x) => x.id),
    ['estimated'],
  );
  assert.equal(
    exact.reduce((n, x) => n + utils.estimatedSaleValue(x), 0),
    550,
  );
  assert.equal(
    estimated.reduce((n, x) => n + utils.estimatedSaleValue(x), 0),
    200,
  );
});
