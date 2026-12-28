const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { stripTypeScriptTypes } = require('node:module');
const source = fs.readFileSync('src/utils/tankList.ts', 'utf8');
const model = import('data:text/javascript;base64,' + Buffer.from(stripTypeScriptTypes(source)).toString('base64'));
const published = { inventoryId: 'live', plan: { tanks: [{ id: 'physical', rackId: 'rack' }], racks: [{ id: 'rack', roomId: 'room' }], rooms: [{ id: 'room', name: 'Çift odası' }] } };
const tanks = [
  { id: 'physical', code: 'E52', name: 'E52', inventoryId: 'live', isActive: true, partitions: [
    { id: 'a', label: 'D3', slots: ['a', 'older-a'], share: 5000 },
    { id: 'b', label: 'D4', slots: ['b'], share: 5000 },
  ] },
  { id: 'orphan', code: 'D3', name: 'D3', inventoryId: 'live', isActive: true },
  { id: 'old', code: 'E53', name: 'E53', archived: true, isActive: false },
];
test('canonical plan compartment labels replace physical E codes; orphan and archive never count in the current list', async () => {
  const { tankListRows } = await model;
  const rows = tankListRows(tanks, [], [], [], published);
  const current = rows.filter(r => r.scope === 'current');
  assert.deepEqual(current.map(r => r.code), ['D3','D4']);
  assert.deepEqual(current.map(r => [r.tankId, r.slot]), [['physical','a'],['physical','b']]);
  assert.ok(current.every(r => r.physicalCode === 'E52' && r.roomName === 'Çift odası'));
  assert.equal(rows.find(r => r.id === 'orphan').scope,'unplaced');
  assert.equal(rows.find(r => r.id === 'old').scope,'archive');
});
test('stock, unknown counts, active pair and open fry occupy only their own compartment including historical slots', async () => {
  const { tankListRows } = await model;
  const stock = [{ tankId: 'physical', sectionId: 'older-a', quantity: 0, unknown: true }];
  const pairs = [{ tankId: 'physical', sectionId: 'b', isActive: true }];
  const current = tankListRows(tanks, stock, pairs, [], published).filter(r => r.scope === 'current');
  assert.deepEqual(current.map(r => r.usage), ['Stoklu','Çift var']);
  const fry = tankListRows(tanks, [], [], [{ tankId: 'physical', sectionId: 'b', stage: 'growing' }], published).filter(r => r.scope === 'current');
  assert.deepEqual(fry.map(r => r.usage), ['Boş','Yavru var']);
});
test('legacy manual inventory stays usable without a published plan', async () => {
  const { tankListRows } = await model;
  const [row] = tankListRows([{id:'manual', code:'B1', name:'Beta', isActive:true}], [], [], []);
  assert.equal(row.id,'manual');
  assert.equal(row.scope,'current');
});
test('plan link passes both exact immutable tank and compartment IDs', () => {
  const list = fs.readFileSync('src/pages/Tanks/index.tsx','utf8');
  const layout = fs.readFileSync('src/pages/Tanks/LayoutPage.tsx','utf8');
  assert.match(list,/state: \{ tank: x\.tankId, slot: x\.slot \}/);
  assert.match(layout,/focus\(model, requested\.tank, undefined, requested\.slot\)/);
  assert.match(list,/rowsForTankScope\(tanks, scope/);
});

test('unresolved historical section does not produce misleading empty compartments', async () => {
  const { tankListRows } = await model;
  const current = tankListRows(tanks, [], [{ tankId: 'physical', isActive: true }], [], published).filter(r => r.scope === 'current');
  assert.deepEqual(current.map(r => r.usage), ['Konum belirsiz','Konum belirsiz']);
});

test('current tank search uses visible numbers only and full codes do not match longer codes', async () => {
  const { tankListRows, matchesTankSearch, rowsForTankScope } = await model;
  const rows = rowsForTankScope(tankListRows(tanks, [], [], [], published), 'current');
  assert.deepEqual(rows.filter(r => matchesTankSearch(r, 'D3')).map(r => r.code), ['D3']);
  assert.equal(rows.filter(r => matchesTankSearch(r, 'E52')).length, 0);
  assert.equal(matchesTankSearch({ ...rows[0], code: 'D30', name: 'D30' }, 'D3'), false);
  assert.equal(rows.filter(r => matchesTankSearch(r, 'D')).length, 2);
});
test('physical and compartment counts are independent of old records and report missing placements', async () => {
  const { tankListRows, tankListSummary } = await model;
  const plan = { ...published, plan: { ...published.plan, tanks: [...published.plan.tanks, { id: 'missing', rackId: 'rack' }] } };
  const rows = tankListRows(tanks, [], [], [], plan);
  assert.deepEqual(tankListSummary(rows, plan), {physical:2,sections:2,missing:1,empty:2,occupied:0,uncertain:0});
});
test('removed empty legacy tank is hidden; restored stock is never hidden and sale references are not mutated', async () => {
  const { tankListRows, rowsForTankScope, saleTankDisplay, canRemoveLegacyTank } = await model;
  const old = { id:'beta', name:'Beta',code:'B1',archived:true,isActive:false,legacyClosed:true,legacyRemoved:true };
  const item = {tankId:'beta', tankName:'Beta', quantity:10, total:100 };
  const rows = tankListRows([old], [], [], [], published);
  assert.equal(rowsForTankScope(rows,'closedArchive').length,0);
  assert.equal(rowsForTankScope(rows,'closedArchive',true).length,1);
  assert.equal(saleTankDisplay(item,[old]),'');
  assert.equal(item.tankId,'beta');
  assert.equal(item.tankName,'Beta');
  assert.equal(item.total,100);
  assert.equal(saleTankDisplay(item,[{...old,legacyRemoved:false}]),'Beta');
  assert.equal(canRemoveLegacyTank({...rows[0],legacyRemoved:false}),true);
  const restored = tankListRows([old], [{tankId:'beta',quantity:1}], [], [], published);
  assert.equal(rowsForTankScope(restored,'closedArchive').length,1);
  assert.equal(canRemoveLegacyTank({...restored[0],legacyRemoved:false}),false);
});
