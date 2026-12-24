const { test } = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const vm = require('node:vm');
const fs = require('node:fs');
const api = {};
vm.runInNewContext(
  ts.transpileModule(fs.readFileSync('src/pages/Dashboard/dashboard-analytics.utils.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText,
  { exports: api },
);
test('a species sold from two sources keeps both sources after an order discount', () => {
  const item = { fishId: 'silver', fishName: 'Silver', quantity: 10, soldQuantity: 10, total: 100, gift: 2 };
  const products = api.getTopProducts(
    [
      {
        total: 180,
        items: [
          { ...item, unitCost: 0 },
          { ...item, unitCost: 5 },
        ],
      },
    ],
    [],
  );
  assert.equal(products.length, 2);
  assert.equal(products.find((p) => p.saleType === 'resale').totalProfit, 30);
  assert.equal(products.find((p) => p.saleType === 'own-production').revenue, 90);
  assert.equal(
    products.reduce((s, p) => s + p.revenue, 0),
    180,
  );
});
test('monthly trend includes purchases once and leaves receipts separate', () => {
  const date = { toDate: () => new Date(2026, 11, 12) };
  const dec = api.calculateMonthlyRevenue(
    [{ date, total: 100 }],
    [{ date, totalCostWithShipping: 35 }],
    [{ date, amount: 10 }],
    [{ date: '2026-12-14', collectedAmount: 70 }],
    2026,
  )[11];
  assert.equal(dec.profit, 55);
  assert.equal(dec.collections, 70);
});
