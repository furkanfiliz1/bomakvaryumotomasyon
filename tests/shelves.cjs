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

test('copy floor and append shelf keep source geometry, divisions and unique tank codes', () => {
  const { duplicateFloor, appendShelf, checkRackCapacity, validatePlan } = load('src/utils/layout.ts');
  let counter = 0;
  const id = () => 'item-' + ++counter;
  const outline = rectangle(400, 400);
  const plan = importGeometry(
    JSON.stringify({
      floors: [{ id: 'floor', name: 'Alt', outline }],
      rooms: [
        {
          id: 'room',
          name: 'FF ve FY',
          floorId: 'floor',
          x: 0,
          z: 0,
          h: 300,
          outline,
          doors: [{ id: 'door', edge: 0, start: 10, width: 80 }],
        },
      ],
      racks: [
        {
          id: 'rack',
          roomId: 'room',
          name: 'FY9',
          prefix: 'FY',
          x: 100,
          z: 100,
          w: 200,
          d: 40,
          angle: 270,
          shelfHeights: [15],
          shelfRule: defaultShelfRule,
        },
      ],
      tanks: [{ id: 'tank', rackId: 'rack', level: 0, x: 0, z: 0, w: 200, h: 40, d: 40, initialCompartments: 7 }],
    }),
    id,
    {},
  );
  const floorId = duplicateFloor(plan, plan.floors[0].id, id);
  assert.equal(plan.rooms[1].floorId, floorId);
  assert.notEqual(plan.rooms[0].doors[0].id, plan.rooms[1].doors[0].id);
  const rack = plan.racks[1];
  assert.equal(rack.angle, 270);
  appendShelf(plan, rack.id, id, 0);
  appendShelf(plan, rack.id, id);
  validatePlan(plan);
  assert.deepEqual([...rack.shelfHeights], [15, 85, 155]);
  assert.deepEqual([...plan.racks[0].shelfHeights], [15]);
  assert.equal(new Set(plan.tanks.map((t) => t.code)).size, 3);
  assert.ok(plan.tanks.every((t) => t.initialCompartments === 7));
  rack.shelfHeights[1] = 50;
  assert.throws(() => checkRackCapacity(plan, rack), /taşıyor/);
});
