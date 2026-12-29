const { test } = require('node:test');
const assert = require('node:assert/strict');
const store = require('./helpers/store.cjs');

test('room aliases follow natural physical order, preserve references, and allocate new sections without shifting existing ones', async () => {
  const { load, state } = store();
  const service = load('src/services/layoutService.ts');
  const util = load('src/utils/sectionNaming.ts');
  const { locationName } = load('src/utils/partitions.ts');
  const plan = {
    rooms: [{ id: 'r', name: 'Çift' }],
    racks: [{ id: 'rack', roomId: 'r' }],
    tanks: [
      { id: 't', rackId: 'rack', code: 'D1' },
      { id: 'u', rackId: 'rack', code: 'D2' },
    ],
  };
  state['aquariumLayouts/current'] = { inventoryId: 'inv', revision: 1, plan };
  const parts = () => [
    { id: 'main', slots: ['main'], share: 5000 },
    { id: 'b', slots: ['b'], share: 5000 },
  ];
  state['tanks/t'] = {
    inventoryId: 'inv',
    name: 'D1',
    code: 'D1',
    isActive: true,
    partitions: parts(),
    partitionVersion: 0,
  };
  state['tanks/u'] = {
    inventoryId: 'inv',
    name: 'D2',
    code: 'D2',
    isActive: true,
    partitions: parts(),
    partitionVersion: 0,
  };
  state['breedingPairs/p'] = { ...state['breedingPairs/p'], tankId: 'u', sectionId: 'b' };
  const pairBefore = JSON.stringify(state['breedingPairs/p']);
  const stockBefore = JSON.stringify(state['tankStocks/s']);
  const tanks = () => ['t', 'u'].map((id) => ({ id, ...state['tanks/' + id] }));
  const preview = util.sectionRenamePreview(state['aquariumLayouts/current'], tanks(), 'r', 'D');
  assert.equal(preview.rows.map((r) => r.name).join(), 'D1,D2,D3,D4');
  await service.nameRoomSections('r', 'D', 1, preview.rows, 'tester');
  assert.equal(locationName(tanks()[1], 'b'), 'D4');
  assert.equal(JSON.stringify(state['breedingPairs/p']), pairBefore);
  assert.equal(JSON.stringify(state['tankStocks/s']), stockBefore);
  await assert.rejects(service.nameRoomSections('r', 'D', 1, preview.rows, 'tester'), /değişti/);
  await service.changeDivider(
    tanks()[1],
    { type: 'split-many', id: 'b', newIds: ['fresh'], keepIndex: 1 },
    'split',
    'tester',
  );
  assert.equal(locationName(tanks()[1], 'b'), 'D4');
  assert.equal(locationName(tanks()[1], 'fresh'), 'D5');
  assert.equal(locationName(tanks()[0], 'main'), 'D1');
  assert.equal(state['aquariumLayouts/current'].sectionNaming.r.next, 6);
});

test('trial day 20, 30, 40 milestones, final decision cannot be hidden, production measures exclude trial eggs', async () => {
  const { load, state } = store();
  const util = load('src/utils/breeding.ts');
  const svc = load('src/services/breedingService.ts').breedingService;
  await svc.setPairTrial('p', 'start', '2025-01-01', 'New pairing');
  const pair = () => ({ id: 'p', ...state['breedingPairs/p'] });
  assert.equal(util.productionTasks([], [pair()], '2025-01-20').length, 0);
  const day20 = util.productionTasks([], [pair()], '2025-01-21')[0];
  assert.equal(day20.trialDay, 20);
  assert.equal(util.visibleProductionTasks([day20], [{ taskId: day20.id, status: 'done' }]).length, 0);
  assert.equal(util.productionTasks([], [pair()], '2025-01-31')[0].trialDay, 30);
  const day40 = util.productionTasks([], [pair()], '2025-02-10')[0];
  assert.equal(day40.trialDay, 40);
  assert.equal(util.visibleProductionTasks([day40], [{ taskId: day40.id, status: 'done' }]).length, 1);
  await assert.rejects(
    load('src/services/productionTaskService.ts').productionTaskService.update(day40, 'done', null, 'done', 'op'),
    /kararı/,
  );
  const batches = [
    { id: 'a', pairId: 'p', trackingVersion: 1, eggCollectedOn: '2025-01-15' },
    { id: 'b', pairId: 'p', trackingVersion: 1, eggCollectedOn: '2025-02-11' },
  ];
  await svc.setPairTrial('p', 'confirm', '2025-02-10', 'Confirmed');
  assert.equal(util.productionTasks([], [pair()], '2025-02-11').length, 0);
  assert.equal(util.pairPerformance('p', batches, '', pair()).total, 1);
  assert.equal(pair().trialStartedOn, '2025-01-01');
  assert.equal(pair().trialConfirmedOn, '2025-02-10');
});
