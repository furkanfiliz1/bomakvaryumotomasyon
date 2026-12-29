const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { stripTypeScriptTypes } = require('node:module');
const source = fs.readFileSync('src/utils/stockListPresentation.ts', 'utf8');
const model = import('data:text/javascript;base64,' + Buffer.from(stripTypeScriptTypes(source)).toString('base64'));

test('reconciliation hides closed/removed empty tanks without losing unresolved records', async () => {
  const { pendingLegacyTanks } = await model;
  const tanks = [
    { id: 'open' },
    { id: 'closed', legacyClosed: true },
    { id: 'removed', legacyRemoved: true },
    { id: 'hidden-stock', legacyClosed: true, legacyRemoved: true },
    { id: 'unknown', legacyClosed: true },
    { id: 'empty', legacyClosed: true },
  ];
  const stocks = [
    { tankId: 'hidden-stock', quantity: 4 },
    { tankId: 'unknown', quantity: 0, unknown: true },
    { tankId: 'empty', quantity: 0 },
  ];
  assert.deepEqual(
    pendingLegacyTanks(tanks, stocks).map((t) => t.id),
    ['open', 'hidden-stock', 'unknown'],
  );
  assert.equal(pendingLegacyTanks(tanks.slice(1), []).length, 0);
});
test('stock state distinguishes unknown quantities from genuine empty history', async () => {
  const { stockListState } = await model;
  assert.equal(stockListState({ quantity: 0, unknown: true }), 'present');
  assert.equal(stockListState({ quantity: 4 }), 'present');
  assert.equal(stockListState({ quantity: 0 }), 'zero');
  assert.equal(stockListState({ quantity: -4 }), 'invalid');
});
test('stock list keeps sale and purpose actions, count filter and conditional legacy entry', () => {
  const page = fs.readFileSync('src/pages/Tanks/TankStocksPage.tsx', 'utf8');
  assert.match(page, /pendingLegacyCount > 0/);
  assert.match(page, /RowActionMenu items=\{items\}/);
  assert.match(page, /cart\.openStock\(x\.id!\)/);
  assert.match(page, /needsCount\.has\(x\)/);
  assert.doesNotMatch(page, /Tanklara göre (?:net|tahmini) adet/);
});

test('inventory is not filtered by the shared finance period', () => {
  const stock = fs.readFileSync('src/pages/Tanks/TankStocksPage.tsx', 'utf8');
  const tank = fs.readFileSync('src/pages/Tanks/index.tsx', 'utf8');
  assert.match(stock, /label="Güncel envanter"\s+showPeriod=\{false\}/);
  assert.doesNotMatch(stock, /inPeriod\(/);
  assert.match(tank, /showPeriod=\{false\}/);
});
test('shared searchable filter uses RHF controller without changing backend operations', () => {
  const filter = fs.readFileSync('src/components/shared/FormFilterSelect.tsx', 'utf8');
  assert.match(filter, /<Controller/);
  assert.match(filter, /onChange=\{field.onChange\}/);
});
