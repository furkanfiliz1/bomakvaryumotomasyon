const { test } = require('node:test');
const assert = require('node:assert/strict');
const store = require('./helpers/store.cjs');
const json = (x) => JSON.parse(JSON.stringify(x));
test('grouping auto separates FF/FY despite physical FF prefix, custom YT, preserves every referenced document and slot', async () => {
  const { load, state } = store(),
    svc = load('src/services/layoutService.ts'),
    util = load('src/utils/tankGrouping.ts');
  const plan = {
    rooms: [{ id: 'r' }],
    racks: [
      { id: 'a', name: 'FF1', prefix: 'FF', roomId: 'r' },
      { id: 'b', name: 'FY8', prefix: 'FF', roomId: 'r' },
      { id: 'c', name: 'FY9', prefix: 'FF', roomId: 'r' },
      { id: 'd', name: 'FY10', prefix: 'FF', roomId: 'r' },
      { id: 'e', name: 'D1', prefix: 'D', roomId: 'r' },
      { id: 'f', name: 'FY1', prefix: 'FF', roomId: 'r' },
    ],
    tanks: [
      ['t', 'a', 'FF1'],
      ['u', 'b', 'FF97'],
      ['v', 'c', 'FF104'],
      ['w', 'd', 'FF110'],
      ['d', 'e', 'D1'],
      ['y', 'f', 'FF4'],
    ].map(([id, rackId, code]) => ({ id, rackId, code, level: 0, x: 0 })),
  };
  state['aquariumLayouts/current'] = {
    inventoryId: 'inv',
    revision: 1,
    plan,
    sectionNaming: { r: { prefix: 'D', next: 5 } },
  };
  for (const p of plan.tanks)
    state['tanks/' + p.id] = {
      name: p.code,
      code: p.code,
      isActive: true,
      inventoryId: 'inv',
      partitionVersion: 0,
      partitions: [
        { id: 'main', slots: ['main'], share: 5000 },
        { id: 'p2', slots: ['p2', 'retired-slot'], share: 5000 },
      ],
    };
  state['tankStocks/s'] = { tankId: 'u', sectionId: 'retired-slot', quantity: 50, estimated: true };
  state['breedingPairs/p'] = { tankId: 'u', sectionId: 'p2' };
  state['fryBatches/b'] = { tankId: 'v', sectionId: 'p2', quantity: 100 };
  state['sales/s'] = { items: [{ tankId: 'u', sectionId: 'retired-slot', stockId: 's', tankName: 'FF97' }] };
  const keys = ['tankStocks/s', 'breedingPairs/p', 'fryBatches/b', 'sales/s', 'spawnEvents/old'];
  const before = keys.map((k) => JSON.stringify(state[k]));
  const tanks = () => plan.tanks.map((p) => ({ id: p.id, ...state['tanks/' + p.id] }));
  const live = () => state['aquariumLayouts/current'];
  const auto = util.groupPreview(live(), tanks());
  assert.equal(auto.rows.find((r) => r.tankId === 'y').name, 'FY1');
  const selection = { rackIds: ['b', 'c', 'd'], prefix: 'YT', name: 'Yavru tankları' };
  const preview = util.groupPreview(live(), tanks(), selection);
  assert.deepEqual(json(preview.rows.filter((r) => ['u', 'v', 'w'].includes(r.tankId)).map((r) => r.name)), [
    'YT1',
    'YT2',
    'YT3',
    'YT4',
    'YT5',
    'YT6',
  ]);
  await svc.applyTankGrouping(1, 0, selection, preview, 'tester');
  assert.deepEqual(
    keys.map((k) => JSON.stringify(state[k])),
    before,
  );
  assert.equal(state['tanks/u'].code, 'FF97');
  assert.deepEqual(json(state['tanks/u'].partitions[1].slots), ['p2', 'retired-slot']);
  assert.ok(Object.values(state).some((v) => v.type === 'section-naming' && v.beforePartitions.length === 6));
  await assert.rejects(svc.applyTankGrouping(1, 0, selection, preview, 'tester'), /değişti/);
  const beforeOthers = JSON.stringify(state['tanks/y']);
  await svc.changeDivider(
    tanks().find((x) => x.id === 'u'),
    { type: 'split-many', id: 'p2', keepIndex: 0, newIds: ['new'] },
    'split',
    'tester',
  );
  assert.equal(state['tanks/u'].partitions.find((x) => x.id === 'new').label, 'YT7');
  assert.equal(JSON.stringify(state['tanks/y']), beforeOthers);
  assert.deepEqual(
    keys.map((k) => JSON.stringify(state[k])),
    before,
  );
  const second = util.groupPreview(live(), tanks(), { rackIds: ['a'], prefix: 'Ö', name: 'Özel' });
  assert.deepEqual(json(second.rows.filter((r) => r.tankId === 'u').map((r) => r.name)), ['YT1', 'YT2', 'YT7']);
  assert.equal(second.rows.find((r) => r.tankId === 'y').name, 'FY1');
});
test('grouping avoids current unplaced names and refuses stale or conflicting previews', async () => {
  const { load, state } = store(),
    svc = load('src/services/layoutService.ts'),
    util = load('src/utils/tankGrouping.ts');
  state['aquariumLayouts/current'] = {
    revision: 1,
    inventoryId: 'inv',
    plan: { racks: [{ id: 'a', name: 'FF1', prefix: 'FF' }], tanks: [{ id: 't', rackId: 'a', code: 'FF1' }] },
  };
  state['tanks/t'] = { inventoryId: 'inv', name: 'FF1', code: 'FF1', isActive: true };
  state['tanks/u'] = { inventoryId: 'inv', name: 'FF1', code: 'FF1', isActive: true };
  const tanks = ['t', 'u'].map((id) => ({ id, ...state['tanks/' + id] }));
  const preview = util.groupPreview(state['aquariumLayouts/current'], tanks);
  assert.equal(preview.rows[0].name, 'FF2');
  state['tanks/t'].partitionVersion = 1;
  await assert.rejects(svc.applyTankGrouping(1, 0, undefined, preview, 'tester'), /değişti/);
  assert.equal(state['tanks/t'].partitions, undefined);
});
test('status conditions, priorities, unknown ages and compact shelf labels', () => {
  const { load } = store(),
    { tankIndicators } = load('src/utils/tankIndicators.ts');
  const tank = {
    id: 't',
    partitions: [
      { id: 'main', slots: ['main', 'old'], share: 5000 },
      { id: 'b', slots: ['b'], share: 5000 },
    ],
  };
  const rows = [
    {
      id: 's',
      tankId: 't',
      sectionId: 'old',
      grade: 'Satış altı',
      estimated: true,
      quantity: 20,
      fishTypeName: 'Silver',
    },
    { id: 'b', tankId: 't', sectionId: 'b', grade: 'Piç', estimated: true, quantity: 30, fishTypeName: 'Yunus' },
  ];
  const pairs = [{ tankId: 't', isActive: true, trialStartedOn: '2026-01-01' }];
  const batches = [
    { tankId: 't', stage: 'eggs', eggCollectedOn: '2026-02-01' },
    { tankId: 't', sectionId: 'b', stage: 'growing', freeSwimmingOn: null },
  ];
  const marks = tankIndicators([tank], rows, pairs, batches, (id) => (id === 's' ? 4 : 0), '2026-02-10');
  assert.deepEqual(json(marks['t|main'].map((x) => x.text)), [
    'Deneme · 40. gün',
    'Sayım gerekli',
    'Yumurta · 9 gün',
    'Sepette 4',
  ]);
  assert.equal(marks['t|b'], undefined);
  assert.equal(
    tankIndicators([tank], [{ ...rows[0], estimated: false }], [], [], () => 0, '2026-02-10')['t|main'],
    undefined,
  );
  const compact = load('src/utils/layoutOccupancy.ts').compactStockLabel(rows);
  assert.equal(compact.summary, 'Karışık grup');
  assert.match(compact.lines[1].name, /Yeni yavru/);
});

test('205 physical tanks and 29 YT portions receive unique labels with stock and sales untouched', async () => {
  const { load, state } = store(),
    svc = load('src/services/layoutService.ts'),
    util = load('src/utils/tankGrouping.ts');
  const racks = [
    { id: 'a', name: 'FY8', prefix: 'FF' },
    { id: 'b', name: 'FY9', prefix: 'FF' },
    { id: 'c', name: 'FY10', prefix: 'FF' },
    ...Array.from({ length: 36 }, (_, i) => ({ id: 'r' + i, name: 'FF' + (i + 1), prefix: 'FF' })),
  ];
  const tanks = Array.from({ length: 205 }, (_, i) => {
    const id = 'test' + i,
      rackId = i < 5 ? 'a' : i < 26 ? 'b' : i < 29 ? 'c' : 'r' + ((i - 29) % 36);
    const code = 'FF' + (i + 1);
    state['tanks/' + id] = { name: code, code, isActive: true, inventoryId: 'inv', partitionVersion: 0 };
    state['tankStocks/test' + i] = {
      tankId: id,
      sectionId: 'main',
      quantity: i + 10,
      estimated: i % 2 === 0,
      estimatedPrice: 20,
    };
    return { id, rackId, code, level: Math.floor(i / 7), x: i % 7 };
  });
  state['aquariumLayouts/current'] = { inventoryId: 'inv', revision: 1, plan: { racks, tanks } };
  const raw = tanks.map((p) => ({ id: p.id, ...state['tanks/' + p.id] }));
  const snapshot = JSON.stringify(Object.entries(state).filter(([k]) => k.startsWith('tankStocks/')));
  const selection = { rackIds: ['a', 'b', 'c'], prefix: 'YT', name: 'Yavru tankları' };
  const preview = util.groupPreview(state['aquariumLayouts/current'], raw, selection);
  assert.equal(new Set(preview.rows.map((r) => r.name)).size, 205);
  assert.equal(preview.rows.filter((r) => r.name.startsWith('YT')).length, 29);
  await svc.applyTankGrouping(1, 0, selection, preview, 'tester');
  assert.equal(JSON.stringify(Object.entries(state).filter(([k]) => k.startsWith('tankStocks/'))), snapshot);
  const after = tanks.map((p) => ({ id: p.id, ...state['tanks/' + p.id] }));
  const grouping = state['aquariumLayouts/current'].tankGrouping;
  const names = util.groupedRackLabels({ racks, tanks }, after, grouping);
  assert.deepEqual(json(names), { a: 'YT1–5', b: 'YT6–26', c: 'YT27–29' });
  // New division out of sequence does not claim the intervening tanks.
  after[0].partitions.push({ id: 'fresh', slots: ['fresh'], share: 1000, label: 'YT30' });
  assert.equal(util.groupedRackLabels({ racks, tanks }, after, grouping).a, 'YT1–5 +1');
  assert.equal(racks[0].name, 'FY8');
});
