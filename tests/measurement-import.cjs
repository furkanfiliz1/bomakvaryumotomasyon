const { test } = require('node:test');
const assert = require('node:assert/strict');
const store = require('./helpers/store.cjs');
function source() {
  return {
    unit: 'cm',
    floors: [
      {
        id: 'lower',
        name: 'Alt kat',
        rooms: [
          {
            name: 'Oda',
            zones: [
              {
                id: 'D',
                racks: [
                  {
                    id: 'D-01',
                    location: 'Sol',
                    levels: [
                      {
                        level: 1,
                        tanks: [
                          {
                            id: 'D-01-K1-01',
                            widthCm: 150,
                            depthCm: 50,
                            heightCm: 50,
                            compartments: 3,
                            sizeSource: 'confirmed',
                          },
                        ],
                      },
                      {
                        level: 2,
                        tanks: [
                          {
                            id: 'D-01-K2-01',
                            widthCm: null,
                            depthCm: 40,
                            heightCm: null,
                            compartments: 1,
                            sizeSource: 'unknown',
                          },
                        ],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      { id: 'upper', name: 'Üst kat', rooms: [{ name: 'Boş oda', zones: [] }] },
    ],
  };
}
function fixture() {
  const { load, state } = store();
  let n = 0;
  const utils = load('src/utils/layout.ts');
  return { load, state, utils, parse: (s) => utils.importGeometry(JSON.stringify(s), () => 'id-' + ++n, { E: 6 }) };
}
test('nested measurements become a temporary plan preserving physical tanks, dimensions, source labels and missing axes', () => {
  const { parse, state, load } = fixture(),
    original = JSON.stringify(state);
  const plan = parse(source());
  assert.equal(plan.floors.length, 2);
  assert.equal(plan.rooms.length, 2);
  assert.equal(plan.racks.length, 1);
  assert.equal(plan.tanks.length, 2);
  assert.equal(plan.tanks[0].w, 150);
  assert.equal(plan.tanks[0].h, 50);
  assert.equal(plan.tanks[0].d, 50);
  assert.equal(plan.tanks[0].sourceCode, 'D-01-K1-01');
  assert.equal(plan.tanks[0].initialCompartments, 3);
  assert.equal(plan.tanks[1].w, 60);
  assert.equal(plan.tanks[1].d, 40);
  assert.equal(plan.tanks[1].h, 30);
  assert.deepEqual(Array.from(plan.tanks[1].provisionalDimensions), ['w', 'h']);
  const risk = load('src/utils/tankRisk.ts').tankRisk(plan.tanks[1], []);
  assert.equal(risk.grossLitres, null);
  assert.equal(risk.waterLitres, null);
  assert.ok(risk.notices.some((n) => n.code === 'provisional'));
  assert.equal(JSON.stringify(state), original);
  assert.ok(plan.importNotes.some((n) => /Geçici yerleşim/.test(n)));
});
test('temporary measurement flags survive export/import, regular plan numbering continues', () => {
  const { parse } = fixture(),
    first = parse(source()),
    second = parse(first);
  assert.deepEqual(Array.from(second.tanks[1].provisionalDimensions), ['w', 'h']);
  assert.equal(second.tanks[0].sourceCode, 'D-01-K1-01');
  assert.equal(second.tanks[0].initialCompartments, 3);
  assert.equal(second.tanks[0].code, 'D1');
  assert.notEqual(second.tanks[0].id, first.tanks[0].id);
});
test('unreadable and incompatible JSON has a clear error, invalid measured sizes never silently become defaults', () => {
  const { utils, parse } = fixture();
  assert.throws(() => utils.importGeometry('{', () => 'id', {}), /geçerli JSON/);
  assert.throws(() => parse({ floors: [] }), /rooms.*eksik/);
  const bad = source();
  bad.floors[0].rooms[0].zones[0].racks[0].levels[0].tanks[0].widthCm = -10;
  assert.throws(() => parse(bad), /widthCm.*pozitif/);
});
test('initial compartment proportions total 10000 and new publishing keeps existing tank partitions intact', async () => {
  const { parse, load, state } = fixture(),
    plan = parse(source());
  const parts = load('src/utils/partitions.ts').initialPartitions(7);
  assert.equal(
    parts.reduce((n, p) => n + p.share, 0),
    10000,
  );
  const service = load('src/services/layoutService.ts');
  await service.publishPlan(plan, 0, 'qa', 'first', 0);
  const id = plan.tanks[0].id;
  assert.equal(state['tanks/' + id].partitions.length, 3);
  state['tanks/' + id].partitions[0].share = 2500;
  plan.tanks[0].initialCompartments = 2;
  await service.publishPlan(plan, 1, 'qa', 'second', 0);
  assert.equal(state['tanks/' + id].partitions.length, 3);
  assert.equal(state['tanks/' + id].partitions[0].share, 2500);
});
