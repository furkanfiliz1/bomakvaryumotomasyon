const { test } = require('node:test');
const assert = require('node:assert/strict');
const store = require('./helpers/store.cjs');
function fixture() {
  const { load, state } = store();
  const utils = load('src/utils/layout.ts'),
    sections = load('src/utils/partitions.ts');
  const service = load('src/services/layoutService.ts'),
    moves = load('src/services/stockMovementService.ts');
  const save = load('src/services/inventoryDocumentService.ts').saveInventoryDocument;
  const plan = utils.emptyPlan();
  plan.floors.push({ name: 'Alt', id: 'floor', outline: utils.rectangle(1200, 900) });
  const room = {
    name: 'Çift',
    id: 'room',
    floorId: 'floor',
    outline: utils.rectangle(500, 400),
    kind: 'room',
    angle: 0,
    h: 270,
    x: 0,
    z: 0,
    doors: [
      { edge: 0, start: 10, width: 90, id: 'd1' },
      { edge: 0, start: 155, width: 80, id: 'd2' },
    ],
  };
  plan.rooms.push(room);
  const rack = {
    name: 'E',
    id: 'rack',
    roomId: 'room',
    x: 120,
    z: 45,
    angle: 0,
    w: 200,
    d: 60,
    prefix: 'E',
    shelfHeights: [45, 110, 175],
  };
  plan.racks.push(rack);
  utils.rackGrid(plan, rack, 1, 200, 50, 50, service.newId);
  const init = () => service.publishPlan(plan, 0, 'tester', 'start', 0);
  const id = plan.tanks[0].id;
  const tank = () => ({ id, ...state['tanks/' + id] });
  const stock = (s) => ({ id: s, ...state['tankStocks/' + s] });
  const add = (quantity, op, options = {}) =>
    moves.receive({ tankId: id, sectionId: 'main', fishTypeId: 'f', grade: 'Satış', quantity, ...options }, op);
  return { load, state, utils, sections, plan, room, rack, service, moves, save, init, id, tank, stock, add };
}
test('two doors, outward corners, 3x1, continued numbering, geometry import ignores sample fish', () => {
  const { utils, plan, room, rack, service } = fixture();
  room.outline.splice(2, 0, { x: 590, z: 180 });
  utils.validatePlan(plan);
  assert.equal(utils.wallSegments(room).filter((x) => x.door).length, 2);
  room.doors[1].start = 20;
  assert.throws(() => utils.validatePlan(plan), /çakışıyor/);
  room.doors[1].start = 155;
  const copy = { ...rack, id: 'copy' };
  plan.racks.push(copy);
  utils.rackGrid(plan, copy, 1, 200, 50, 50, service.newId);
  assert.equal(plan.tanks.map((x) => x.code).join(), 'E1,E2,E3,E4,E5,E6');
  assert.throws(() => utils.rackGrid(plan, copy, 3, 200, 50, 50, service.newId), /sığmıyor/);
  const output = utils.importGeometry(JSON.stringify({ ...plan, fish: [{ id: 'f' }] }), service.newId, { E: 6 });
  assert.equal(output.tanks[0].code, 'E7');
  assert.notEqual(output.tanks[0].id, plan.tanks[0].id);
  assert.equal(output.rooms[0].doors.length, 2);
  assert.equal(output.fish, undefined);
});
test('draft has no stock effect, activation archives old IDs, stale versions and repeat operations are safe', async () => {
  const { state, load, service, plan, save, id } = fixture();
  const old = JSON.stringify(state['tankStocks/s']);
  const d = { plan, base: 0, version: 0 };
  await service.saveDraft('tester', d);
  assert.equal(state['tanks/' + id], undefined);
  await assert.rejects(service.saveDraft('tester', d));
  await service.publishPlan(plan, 0, 'tester', 'go', 1);
  await service.publishPlan(plan, 0, 'tester', 'go', 1);
  await assert.rejects(service.publishPlan(plan, 0, 'tester', 'other', 1));
  const tanks = load('src/services/tankService.ts').tankService;
  assert.equal((await tanks.getActiveTanks()).length, 3);
  assert.equal((await tanks.getAllTankStocks()).length, 0);
  await assert.rejects(
    save('sales', 'old', { items: [{ stockId: 's', tankId: 't', fishId: 'f', quantity: 1 }] }, true),
    /Arşiv/,
  );
  assert.equal(JSON.stringify(state['tankStocks/s']), old);
  const p = structuredClone(plan);
  p.tanks.shift();
  await service.publishPlan(p, 1, 'tester', 'remove', 0);
  assert.equal(state['tanks/' + id].isActive, true);
  await service.publishPlan(plan, 2, 'tester', 'putback', 0);
  assert.equal((await tanks.getActiveTanks()).length, 3);
});
test('split to right, move into the new left side, re-open, sale and reversal preserve source references', async () => {
  const { state, init, add, service, sections, moves, save, tank, stock, id } = fixture();
  await init();
  const s = await add(100, 'add', { estimated: true });
  const before = tank();
  await service.changeDivider(
    before,
    { type: 'split', id: 'main', newId: 'left', leftPercent: 40, keep: 'right' },
    'split',
    'author',
  );
  await assert.rejects(service.changeDivider(before, { type: 'join', id: 'left' }, 'stale', 'author'));
  assert.equal(sections.sectionName(tank(), 'main'), 'B');
  assert.equal(tank().partitions[0].share, 4000);
  const out = { tankId: id, sectionId: 'left', grade: 'Satış', estimated: true, quantity: 40 };
  await moves.distribute([stock(s)], [out], 0, 'mv', true);
  const moved = state['tankMovements/mv'].outputs[0].stockId;
  const item = { stockId: s, tankId: id, sectionId: 'main', fishId: 'f', quantity: 10, gift: 2, unitPrice: 25 };
  assert.equal(sections.saleAmounts(10, 2, 25, 10).profit, 130);
  assert.equal(sections.saleAmounts(10, 2, 25, 10).total, 250);
  await save('sales', 'one', { items: [item] }, true);
  assert.equal(stock(s).quantity, 48);
  assert.equal(stock(s).estimated, true);
  assert.equal(stock(moved).quantity, 40);
  await service.changeDivider(tank(), { type: 'join', id: 'left' }, 'open', 'tester');
  assert.equal(tank().partitions.length, 1);
  assert.equal(sections.resolveSection(tank(), 'main').id, 'left');
  await save('sales', 'one', null);
  assert.equal(stock(s).quantity + stock(moved).quantity, 100);
  assert.equal(stock(moved).quantity, 40);
  await service.changeDivider(
    tank(),
    { type: 'split', id: 'left', newId: 'third', leftPercent: 50, keep: 'left' },
    'again',
    'tester',
  );
  assert.equal(sections.sectionName(tank(), 'main'), 'A');
});
test('grading combines 4 sources with existing 60 and leaves L144 unchanged, with no partial writes', async () => {
  const { state, init, add, moves, stock, id, plan, service } = fixture();
  const extra = { ...plan.racks[0], id: 'rack2' };
  plan.racks.push(extra);
  const util = fixture().utils;
  util.rackGrid(plan, extra, 1, 200, 50, 50, service.newId);
  await init();
  state['fishes/L'] = { name: 'L144' };
  const src = [];
  for (const t of plan.tanks.slice(0, 4))
    src.push(stock(await add(100, 'a' + t.id, { tankId: t.id, grade: 'Karışık boy' })));
  const target = plan.tanks[4].id,
    existing = await add(60, 'old', { tankId: target }),
    other = await add(9, 'catfish', { fishTypeId: 'L', tankId: target });
  const lines = [90, 150, 120, 40].map((quantity, i) => ({
    tankId: i === 1 ? target : id,
    sectionId: 'main',
    quantity,
    grade: ['Satış üstü', 'Satış', 'Satış altı', 'Piç'][i],
    estimated: false,
  }));
  await assert.rejects(moves.distribute(src, lines, 1, 'bad'), /tamamen/);
  assert.equal(stock(src[0].id).quantity, 100);
  await moves.distribute(src, lines, 0, 'ok');
  await moves.distribute(src, lines, 0, 'ok');
  assert.equal(stock(existing).quantity, 210);
  assert.equal(stock(other).quantity, 9);
  assert.ok(src.every((x) => stock(x.id).quantity === 0));
  assert.equal(state['tankMovements/ok'].variance, 0);
});
test('unknown requires count, changed precision accepts future receipts, stale count blocked', async () => {
  const { init, add, moves, stock, save, id } = fixture();
  await init();
  const unknown = await add(0, 'x', { unknown: true });
  await assert.rejects(
    save('sales', 'one', { items: [{ tankId: id, fishId: 'f', stockId: unknown, quantity: 1 }] }, true),
    /sayım/,
  );
  const old = stock(unknown);
  await moves.recount(old, 10, 1, false, 25, 'first');
  await assert.rejects(moves.recount(old, 100, 0, false, 25, 'second'), /değişti/);
  const s = await add(0, 'y', { unknown: true });
  assert.notEqual(s, unknown);
  const a = await add(30, 'a', { estimated: true });
  await moves.recount(stock(a), 25, 0, false, 20, 'exact');
  const b = await add(8, 'b', { estimated: true });
  assert.equal(stock(a).quantity, 25);
  assert.equal(stock(b).quantity, 8);
  assert.equal(stock(b).estimated, true);
  assert.equal(stock(a).estimated, false);
});
test('purchases in a compartment cannot affect the same species in another compartment', async () => {
  const { init, id, service, tank, save, stock, state } = fixture();
  await init();
  await service.changeDivider(
    tank(),
    { type: 'split', id: 'main', newId: 'b', leftPercent: 50, keep: 'left' },
    'split',
    'tester',
  );
  for (const sectionId of ['main', 'b'])
    await save(
      'purchases',
      sectionId,
      { items: [{ tankId: id, fishTypeId: 'f', sectionId, qty: 10, unitPrice: 5 }] },
      true,
    );
  const a = state['purchases/main'].items[0].stockId,
    b = state['purchases/b'].items[0].stockId;
  assert.notEqual(a, b);
  await save('purchases', 'b', null);
  assert.equal(stock(a).quantity, 10);
  assert.equal(stock(b).quantity, 0);
});

test('corner edits preserve door wall indices and reject deleting a door wall', () => {
  const { utils, room, plan } = fixture();
  room.doors = [{ id: 'door', edge: 3, start: 30, width: 80 }];
  utils.editOutlineCorner(room, 1, { x: 630, z: 200 });
  assert.equal(room.doors[0].edge, 4);
  utils.validatePlan(plan);
  utils.editOutlineCorner(room, 2);
  assert.equal(room.doors[0].edge, 3);
  assert.throws(() => utils.editOutlineCorner(room, 0), /kapı var/);
  assert.throws(() => utils.editOutlineCorner(room, 3, { x: 0, z: 200 }), /kapı var/);
  utils.validatePlan(plan);
});
test('room and floor removal cascade geometry only, keeping unrelated rooms and tank counters', async () => {
  const { utils, plan, init, state, id, add } = fixture();
  plan.rooms.push({ ...plan.rooms[0], id: 'neighbor', doors: [] });
  await init();
  const stock = await add(12, 'stock');
  const copy = utils.removeGeometry(plan, 'room', 'room');
  assert.equal(copy.rooms.map((x) => x.id).join(','), 'neighbor');
  assert.equal(copy.racks.length, 0);
  assert.equal(copy.tanks.length, 0);
  assert.equal(copy.counters.E, 3);
  assert.equal(plan.tanks.length, 3);
  assert.equal(state['tankStocks/' + stock].quantity, 12);
  assert.equal(state['tanks/' + id].isActive, true);
  const empty = utils.removeGeometry(copy, 'floor', 'floor');
  assert.equal(empty.floors.length, 0);
  assert.equal(empty.rooms.length, 0);
  utils.validatePlan(empty);
});

test('set clipboard preserves mixed geometry and creates independent ids across rooms and repeated pastes', () => {
  const { utils, plan, room, rack, service } = fixture();
  plan.tanks[0].w = 140;
  plan.tanks[0].h = 45;
  rack.material = 'wood';
  rack.sump = true;
  const other = { ...room, id: 'other', doors: [] };
  plan.rooms.push(other);
  const clip = utils.captureRack(plan, rack);
  plan.tanks[0].w = 130;
  const id1 = utils.pasteRack(plan, clip, other, service.newId);
  const id2 = utils.pasteRack(
    plan,
    clip,
    other,
    service.newId,
    plan.racks.find((r) => r.id === id1),
  );
  const a = plan.tanks.filter((t) => t.rackId === id1),
    b = plan.tanks.filter((t) => t.rackId === id2);
  assert.equal(a.map((t) => t.code).join(','), 'E4,E5,E6');
  assert.equal(b.map((t) => t.code).join(','), 'E7,E8,E9');
  assert.equal(a[0].w, 140);
  assert.equal(a[0].h, 45);
  assert.notEqual(a[0].id, plan.tanks[0].id);
  assert.equal(plan.racks.find((r) => r.id === id1).roomId, 'other');
  assert.equal(plan.racks.find((r) => r.id === id1).material, 'wood');
  assert.equal(plan.racks.find((r) => r.id === id1).sump, true);
  utils.validatePlan(plan);
});
test('140 cm racks reject oversized or overfilled shelves but accept exact remaining space', () => {
  const { utils, plan, rack, service } = fixture();
  rack.w = 140;
  plan.tanks.forEach((t) => {
    t.w = 60;
  });
  assert.equal(utils.rackRemainingWidth(plan, rack, 0), 80);
  assert.equal(utils.rackRemainingWidth(plan, rack, 0, plan.tanks[0].id), 140);
  const before = structuredClone(plan);
  const t = { ...plan.tanks[0], id: service.newId(), code: utils.nextCode(plan, rack.prefix), x: 60, w: 80 };
  plan.tanks.push(t);
  utils.checkChangedRackCapacities(before, plan);
  t.w = 81;
  assert.throws(() => utils.checkRackCapacity(plan, rack), /toplam tank eni/);
  t.w = 141;
  assert.throws(() => utils.checkRackCapacity(plan, rack), /en fazla 140/);
  t.w = 80;
  t.d = 61;
  assert.throws(() => utils.checkRackCapacity(plan, rack), /derinliği en fazla 60/);
});

test('different tank sizes fit the same shelf without changing lower shelves', () => {
  const { utils, plan, rack, service } = fixture();
  rack.w = 175;
  plan.tanks = plan.tanks.filter((t) => t.level < 2);
  plan.tanks.forEach((t) => {
    t.w = 175;
    t.x = 0;
  });
  const lower = JSON.stringify(plan.tanks);
  for (const [w, d, h] of [
    [60, 40, 30],
    [65, 50, 45],
    [50, 60, 50],
  ]) {
    const t = {
      id: service.newId(),
      code: utils.nextCode(plan, rack.prefix),
      rackId: rack.id,
      level: 2,
      w,
      d,
      h,
      x: 0,
      z: 0,
      angle: 0,
    };
    utils.autoPlaceTank(plan, rack, t);
    plan.tanks.push(t);
  }
  assert.equal(JSON.stringify(plan.tanks.filter((t) => t.level < 2)), lower);
  assert.equal(
    plan.tanks
      .filter((t) => t.level === 2)
      .map((t) => t.x)
      .join(','),
    '0,60,125',
  );
  assert.equal(utils.rackRemainingWidth(plan, rack, 2), 0);
  utils.checkRackCapacity(plan, rack);
});
test('auto-place fills existing gaps or compacts only a fragmented shelf', () => {
  const { utils, plan, rack, service } = fixture();
  rack.w = 140;
  plan.tanks.forEach((t) => {
    t.w = 40;
    t.x = 50;
  });
  const before = JSON.stringify(plan.tanks.filter((t) => t.level !== 2));
  const t = { ...plan.tanks[2], id: service.newId(), code: utils.nextCode(plan, rack.prefix), w: 100 };
  utils.autoPlaceTank(plan, rack, t);
  plan.tanks.push(t);
  assert.equal(plan.tanks[2].x, 0);
  assert.equal(t.x, 40);
  assert.equal(JSON.stringify(plan.tanks.filter((t) => t.level !== 2)), before);
  utils.checkRackCapacity(plan, rack);
});

test('stock catalogue labels fall back for purchase records missing category without rewriting history', async () => {
  const { load, state } = store();
  state['fishes/f'] = { name: 'Silver', categoryId: 'c' };
  state['fishCategories/c'] = { name: 'Melek' };
  const before = JSON.stringify(state['tankStocks/s']);
  const stocks = await load('src/services/tankService.ts').tankService.getAllTankStocks();
  const stock = stocks.find((s) => s.id === 's');
  assert.equal(stock.fishTypeName, 'Silver');
  assert.equal(stock.categoryName, 'Melek');
  assert.equal(JSON.stringify(state['tankStocks/s']), before);
});

test('undo-equivalent plans compare clean across Firestore key order but keep real geometry and counter changes', () => {
  const { load } = require('./helpers/store.cjs')();
  const { emptyPlan, samePlan } = load('src/utils/layout.ts');
  const plan = emptyPlan();
  plan.counters.E = 3;
  const reordered = { counters: { E: 3 }, tanks: [], racks: [], rooms: [], floors: [] };
  assert.equal(samePlan(plan, reordered), true);
  const changed = JSON.parse(JSON.stringify(plan));
  changed.counters.E = 6;
  assert.equal(samePlan(plan, changed), false);
  changed.counters.E = 3;
  changed.floors.push({ id: 'new', name: 'Kat', width: 400, depth: 300 });
  assert.equal(samePlan(plan, changed), false);
  assert.equal(samePlan(plan, JSON.parse(JSON.stringify(plan))), true);
});

test('quick removal publishes only geometry, leaves tank, stock, and production references unchanged', async () => {
  const { state, plan, init, add, id, service, utils } = fixture();
  await init();
  const stockId = await add(12, 'brood', { purpose: 'breeding' });
  state['breedingPairs/linked'] = { id: 'linked', tankId: id, isActive: true };
  const before = JSON.stringify([state['tanks/' + id], state['tankStocks/' + stockId], state['breedingPairs/linked']]);
  const next = utils.removeGeometry(plan, 'tank', id);
  await service.publishPlan(next, 1, 'tester', 'quick-remove', 0);
  assert.equal(
    state['aquariumLayouts/current'].plan.tanks.some((t) => t.id === id),
    false,
  );
  assert.equal(
    JSON.stringify([state['tanks/' + id], state['tankStocks/' + stockId], state['breedingPairs/linked']]),
    before,
  );
});
test('rack may extend past the nominal room height but adjacent shelf overlap remains invalid', () => {
  const { utils, plan, room, rack, service } = fixture();
  room.h = 300;
  rack.shelfHeights = [45, 130, 290];
  assert.doesNotThrow(() => utils.checkRackCapacity(plan, rack));
  assert.doesNotThrow(() => utils.appendShelf(plan, rack.id, service.newId));
  rack.shelfHeights[1] = 50;
  assert.throws(() => utils.checkRackCapacity(plan, rack), /üst rafa taşıyor/);
});

test('new tank in grouped rack gets next label and retains all existing tank and stock IDs', async () => {
  const { load, state, service, plan, init, id, add } = fixture();
  await init();
  await add(20, 'group-stock');
  const beforeStock = JSON.stringify(Object.entries(state).filter(([k]) => k.startsWith('tankStocks/')));
  const current = state['aquariumLayouts/current'];
  const liveTanks = plan.tanks.map((p) => ({ id: p.id, ...state['tanks/' + p.id] }));
  const util = load('src/utils/tankGrouping.ts');
  const selection = { rackIds: ['rack'], prefix: 'YT', name: 'Yavru tankları' };
  await service.applyTankGrouping(
    current.revision,
    0,
    selection,
    util.groupPreview(current, liveTanks, selection),
    'tester',
  );
  assert.equal(state['tanks/' + id].partitions[0].label, 'YT1');
  const next = structuredClone(plan);
  next.racks[0].shelfHeights.push(240);
  next.tanks.push({ ...next.tanks[0], id: 'new-tank', code: 'E4', level: 3, h: 25 });
  next.counters.E = 4;
  next.rooms[0].h = 350;
  await service.publishPlan(next, 1, 'tester', 'more', 0);
  assert.equal(state['tanks/new-tank'].partitions[0].label, 'YT4');
  assert.equal(state['tanks/' + id].partitions[0].label, 'YT1');
  assert.equal(JSON.stringify(Object.entries(state).filter(([k]) => k.startsWith('tankStocks/'))), beforeStock);
});
