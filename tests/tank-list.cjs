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
  assert.match(list,/x\.scope === scope/);
});

test('unresolved historical section does not produce misleading empty compartments', async () => {
  const { tankListRows } = await model;
  const current = tankListRows(tanks, [], [{ tankId: 'physical', isActive: true }], [], published).filter(r => r.scope === 'current');
  assert.deepEqual(current.map(r => r.usage), ['Konum belirsiz','Konum belirsiz']);
});
