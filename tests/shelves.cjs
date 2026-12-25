const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./helpers/store.cjs')();
const { defaultShelfRule, refreshShelves, shelfRows, rackTop } = load('src/utils/shelves.ts');
const { importGeometry, rectangle } = load('src/utils/layout.ts');
test('tank bases use tallest tank, gap and next board, never sum side-by-side tanks', () => {
  const rows = shelfRows(defaultShelfRule, 3, [
    { level: 0, h: 50 },
    { level: 0, h: 40 },
    { level: 1, h: 30 },
  ]);
  assert.deepEqual(
    Array.from(rows, (x) => x.base),
    [15, 95, 155],
  );
  assert.equal(rows[2].empty, true);
});
test('shelf heights follow edits, moving and removing tanks without changing manual levels', () => {
  const r = { id: 'a', shelfHeights: [0, 1, 2], shelfRule: { ...defaultShelfRule, empty: 45 } };
  const y = { id: 'y', shelfHeights: [10, 50, 90] };
  const plan = { racks: [r, y], tanks: [{ rackId: 'a', level: 0, h: 30 }] };
  refreshShelves(plan);
  assert.deepEqual([...r.shelfHeights], [15, 75, 150]);
  plan.tanks[0].h = 50;
  refreshShelves(plan);
  assert.deepEqual([...r.shelfHeights], [15, 95, 170]);
  plan.tanks[0].level = 1;
  refreshShelves(plan);
  assert.deepEqual([...r.shelfHeights], [15, 90, 170]);
  plan.tanks = [];
  refreshShelves(plan);
  assert.equal(rackTop(r, []), 230);
  assert.deepEqual(y.shelfHeights, [10, 50, 90]);
});
test('import reflows only opted-in sets and rejects invalid rules', () => {
  const room = { id: 'r', name: 'Oda', floorId: 'f', h: 300, x: 0, z: 0, outline: rectangle(400, 400) };
  const rack = {
    id: 'a',
    name: 'FF9',
    roomId: 'r',
    x: 50,
    z: 25,
    w: 100,
    d: 50,
    shelfHeights: [10, 60, 110],
    shelfRule: defaultShelfRule,
  };
  const src = {
    floors: [{ id: 'f', name: 'Alt', outline: room.outline }],
    rooms: [room],
    racks: [rack],
    tanks: [{ id: 't', rackId: 'a', x: 0, z: 0, w: 100, d: 50, h: 30, level: 0 }],
  };
  let i = 0;
  const read = () => importGeometry(JSON.stringify(src), () => 'new' + ++i, {}).racks[0];
  assert.deepEqual([...read().shelfHeights], [15, 75, 155]);
  rack.shelfRule = { ...defaultShelfRule, gap: -1 };
  assert.throws(read, /ölçülerini/);
  delete rack.shelfRule;
  assert.deepEqual([...read().shelfHeights], [10, 60, 110]);
});
