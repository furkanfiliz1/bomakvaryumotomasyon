const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { stripTypeScriptTypes } = require('node:module');
const source = fs.readFileSync('src/utils/dashboardAlerts.ts', 'utf8');
const modulePromise = import('data:text/javascript;base64,' + Buffer.from(stripTypeScriptTypes(source)).toString('base64'));
const stock = (id, extra = {}) => ({ id, tankId: 'a', fishTypeId: 'silver', grade: 'Satış', estimated: true, quantity: 12, ...extra });

test('count alert counts physical sections, not duplicate groups', async () => {
  const { countAlerts } = await modulePromise;
  const result = countAlerts([stock('1'), stock('2'), stock('3', { sectionId: 'B' }), stock('4', { tankId: 'b', unknown: true, estimated: false, quantity: 0 })]);
  assert.equal(result.locations, 3);
  assert.equal(result.rows.length, 4);
});

test('exact counts, breeding stock, empty estimates and young fish do not trigger count alerts', async () => {
  const { countAlerts } = await modulePromise;
  const result = countAlerts([stock('1', { estimated: false }), stock('2', { purpose: 'breeding' }), stock('3', { quantity: 0 }), stock('4', { grade: 'Yavru' })]);
  assert.equal(result.locations, 0);
  assert.equal(result.rows.length, 0);
});

test('production categories do not double-count trial checks and ordinary pair reviews', async () => {
  const { splitProductionAlerts } = await modulePromise;
  const result = splitProductionAlerts([{ kind: 'check' }, { kind: 'review', trialDay: 40 }, { kind: 'review' }]);
  assert.equal(result.fry.length, 1);
  assert.equal(result.trial.length, 1);
  assert.equal(result.pair.length, 1);
  const empty = splitProductionAlerts([]);
  assert.equal(empty.fry.length + empty.trial.length + empty.pair.length, 0);
});

test('dashboard routes count and grade detail actions to current stock, not a historical filtered list', () => {
  const dashboard = fs.readFileSync('src/pages/Dashboard/DashboardPage.tsx', 'utf8');
  const insights = fs.readFileSync('src/pages/Dashboard/components/ProductionInsights.tsx', 'utf8');
  const chips = fs.readFileSync('src/pages/Dashboard/components/TaskChip.tsx', 'utf8');
  const stocks = fs.readFileSync('src/pages/Tanks/TankStocksPage.tsx', 'utf8');
  assert.match(dashboard, /stocks=\{allStocks\}/);
  assert.match(dashboard, /detailed=\{section === 'production'\}/);
  assert.match(chips, /if \(count === 0\) return null/);
  assert.match(insights, /'&:empty': \{ display: 'none' \}/);
  assert.match(insights, /stockAlert: \{ id, kind \}/);
  assert.match(stocks, /tankStocks\.find\(\(s\) => s\.id === request\.id\)/);
});
