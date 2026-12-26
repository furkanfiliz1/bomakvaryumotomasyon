const { test } = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const vm = require('node:vm');
const fs = require('node:fs');
const api = {};
const period = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/utils/reportPeriod.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,{exports:period});
vm.runInNewContext(
  ts.transpileModule(fs.readFileSync('src/pages/Dashboard/dashboard-analytics.utils.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText,
  { exports: api, require: () => period },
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
test('tahsilat satışa bağlanır, sonraki ayın ödemesi dahil, gelecekteki ve ilgisiz ödemeler hariç',()=>{
 const sale={id:'s',customerId:'c',total:200};
 const payment={customerId:'c',saleId:'s',date:'2026-03-01',collectedAmount:50};
 const [customer]=api.calculateCustomerCollections([sale],[payment,{...payment,saleId:'other'},{...payment,date:'2026-03-03'}],new Date('2026-03-02'));
 assert.equal(customer.totalCollected,50);
 assert.equal(customer.collectionRate,25);
 assert.equal(customer.remaining,150);
});
