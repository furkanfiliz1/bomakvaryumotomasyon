const { test } = require('node:test');
const assert = require('node:assert/strict');
const store = require('./helpers/store.cjs');
test('3D control tours use current immutable tank and partition IDs, exact sale/count and production scope', () => {
  const { load } = store(),
    { sceneTargets } = load('src/utils/sceneTour.ts');
  const plan = {
    floors: [
      { id: 'f1', name: 'Alt kat' },
      { id: 'f2', name: 'Üst kat' },
    ],
    rooms: [
      { id: 'r1', floorId: 'f1', name: 'FF' },
      { id: 'r2', floorId: 'f2', name: 'Y' },
    ],
    racks: [
      { id: 's1', roomId: 'r1', name: 'FF1' },
      { id: 's2', roomId: 'r2', name: 'Y1' },
    ],
    tanks: [
      { id: 'a', rackId: 's1', level: 0, x: 0, code: 'FF1' },
      { id: 'b', rackId: 's1', level: 1, x: 0, code: 'FF2' },
      { id: 'c', rackId: 's2', level: 0, x: 0, code: 'Y1' },
      { id: 'old', rackId: 's2', level: 0, x: 0, code: 'Y2' },
    ],
  };
  const tanks = [
    {
      id: 'a',
      isActive: true,
      name: 'FF1',
      partitions: [
        { id: 'left', slots: ['main', 'left'], share: 5000, label: 'YT1' },
        { id: 'right', slots: ['right'], share: 5000, label: 'YT2' },
      ],
    },
    { id: 'b', isActive: true, name: 'FF2' },
    { id: 'c', isActive: true, name: 'Y1' },
    { id: 'old', isActive: false, name: 'Y2', archived: true },
  ];
  const stocks = [
    { tankId: 'a', sectionId: 'main', quantity: 20, grade: 'Satış', estimated: true },
    { tankId: 'b', quantity: 0, unknown: true, grade: 'Satış' },
    { tankId: 'c', quantity: 2, grade: 'Satış', purpose: 'breeding' },
  ];
  const pairs = [{ tankId: 'c', isActive: true, trialStartedOn: '2026-12-01' }];
  const batches = [{ tankId: 'a', sectionId: 'right', stage: 'eggs' }];
  const indicators = { 'a|left': [{ short: 'Sayım' }], 'b|main': [{ short: 'Sayım' }] };
  const before = JSON.stringify({ plan, tanks, stocks, pairs, batches, indicators });
  const result = sceneTargets(plan, tanks, stocks, pairs, batches, indicators);
  const j = (x) => JSON.parse(JSON.stringify(x));
  assert.deepEqual(j(result.map((t) => t.key)), ['a|left', 'a|right', 'b|main', 'c|main']);
  assert.deepEqual(j(result[0].filters), ['all', 'count', 'sale']);
  assert.deepEqual(j(result[1].filters), ['all', 'fry']);
  assert.deepEqual(j(result[2].filters), ['all', 'count']);
  assert.deepEqual(j(result[3].filters), ['all', 'trial']);
  assert.equal(result[0].name, 'YT1');
  assert.equal(result[3].path, 'Üst kat · Y');
  assert.equal(JSON.stringify({ plan, tanks, stocks, pairs, batches, indicators }), before);
  assert.equal(sceneTargets(plan, tanks, [], [], [], {}).filter((t) => t.filters.includes('empty')).length, 4);
});
