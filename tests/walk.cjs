const { test } = require('node:test');
const assert = require('node:assert/strict');
const store = require('./helpers/store.cjs');
function space() {
  const { load } = store(),
    nav = load('src/utils/walkNavigation.ts');
  const room = {
    id: 'room',
    outline: [
      { x: 0, z: 0 },
      { x: 500, z: 0 },
      { x: 500, z: 500 },
      { x: 300, z: 500 },
      { x: 300, z: 300 },
      { x: 0, z: 300 },
    ],
    doors: [],
    h: 270,
  };
  const rack = { id: 'r', x: 190, z: 145, w: 150, d: 50, angle: 90 };
  return { nav, room, rack, racks: [rack] };
}
test('walking respects concave room edges and rotated rack footprint', () => {
  const { nav, room, rack, racks } = space(),
    world = { room, racks };
  assert.equal(nav.walkable(world, { x: 50, z: 50 }), true);
  assert.equal(nav.walkable(world, { x: 100, z: 400 }), false);
  assert.equal(nav.walkable(world, { x: 10, z: 100 }), false);
  assert.equal(nav.walkable(world, { x: 190, z: 145 }), false);
  const p = nav.moveWalk(world, { x: 50, z: 145 }, 400, 0);
  assert.ok(p.x < 150 && p.x > 50, p);
  assert.equal(nav.walkable(world, p), true);
  const q = nav.moveWalk(world, { x: 50, z: 50 }, -300, 0);
  assert.ok(q.x >= 17 && q.x < 50);
  assert.equal(nav.walkable(world, q), true);
});
test('walk spawn and rack jump choose safe free positions in a rotated aisle', () => {
  const { nav, room, rack, racks } = space(),
    world = { room, racks };
  const p = nav.walkSpawn(world);
  assert.ok(p && nav.walkable(world, p));
  const front = nav.rackViewpoint(world, rack);
  assert.ok(front && nav.walkable(world, front.position));
  assert.ok(front.position.x < rack.x);
  assert.ok(Math.abs(front.yaw - Math.PI / 2) < 0.001);
  const blocker = { ...rack, id: 'block', x: 100, d: 100, w: 150 };
  assert.equal(nav.rackViewpoint({ room, racks: [rack, blocker] }, rack), undefined);
});

test('free flight stays above racks or outside footprint; cannot descend into racks or leave concave room', () => {
  const { nav, room, rack, racks } = space();
  const world = { room, racks, radius: 8, tops: { r: 180 }, ceiling: 420 };
  const low = { x: 50, z: 145, height: 100 };
  const blocked = nav.moveFlight(world, low, 250, 0, 0);
  assert.ok(blocked.x < rack.x - 25);
  assert.equal(nav.flightable(world, blocked), true);
  const high = nav.moveFlight(world, low, 0, 0, 150);
  const over = nav.moveFlight(world, high, 140, 0, 0);
  assert.equal(Math.round(over.x), 190);
  assert.ok(Math.abs(over.height - 250) < 1e-8);
  const down = nav.moveFlight(world, over, 0, 0, -200);
  assert.ok(down.height >= 188 && down.height <= 192);
  assert.equal(nav.flightable(world, down), true);
  const edge = nav.moveFlight(world, high, -500, 500, 500);
  assert.ok(nav.flightable(world, edge));
  assert.ok(edge.height <= 420);
});
test('analog stick clamps diagonal speed, supports dead zone and tank target faces chosen offset', () => {
  const { nav, room, rack, racks } = space();
  assert.deepEqual(JSON.parse(JSON.stringify(nav.joystickVector(1, 1, 50))), { x: 0, y: 0 });
  const max = nav.joystickVector(100, 100, 50);
  assert.ok(Math.abs(Math.hypot(max.x, max.y) - 1) < 1e-8);
  const half = nav.joystickVector(0, -25, 50);
  assert.equal(half.y, -0.5);
  const target = nav.tankViewpoint({ room, racks }, rack, 30);
  assert.ok(target && nav.walkable({ room, racks }, target.position));
  assert.ok(
    Math.abs(target.yaw - Math.atan2(target.front.x - target.position.x, target.front.z - target.position.z)) < 1e-8,
  );
});
