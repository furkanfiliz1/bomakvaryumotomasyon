const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./helpers/store.cjs')();
const { fishSprite } = load('src/pages/Tanks/layout/fishSprites.ts');
test('fish atlas selects all 16 known variants and safe fallback', () => {
  const names = [
    'Silver',
    'Silver Tül',
    'Marble',
    'Marble Tül',
    'Tri Color',
    'Pinoy',
    'Blue',
    'Yarasa',
    'Yunus',
    'Sarı Prenses',
    'Beyaz Prenses',
    'Mavi Prenses',
    'Demasoni',
    'Iceman',
    'Tropheus Maswa',
    'Zebra',
  ];
  names.forEach((n, i) => {
    const f = fishSprite(n, i < 8 ? 'Melek' : 'Ciklet');
    assert.equal(f.atlas, i < 8 ? 'angelfish' : 'cichlids');
    assert.equal(f.cell, i % 8);
    assert.ok(f.uv.every((v) => v >= 0 && v <= 1) && f.aspect > 0);
  });
  assert.equal(fishSprite('L144', 'Vatoz'), undefined);
});

test('Fahris mascot is opt-in for test environments', () => {
  assert.equal(fishSprite('Fahris', 'Test'), undefined);
  assert.deepEqual(JSON.parse(JSON.stringify(fishSprite('Fahris', 'Test', true))), {
    atlas: 'fahris',
    cell: 0,
    aspect: 1.5,
    uv: [0, 0, 1, 1],
  });
  assert.equal(fishSprite('Fahris 2', 'Test', true), undefined);
});

test('gold angelfish uses a dedicated white-body yellow-head sprite without matching goldfish or unrelated cichlids', () => {
  for (const [name, category] of [
    ['Gold', 'Melek'],
    ['Gold Melek', undefined],
    ['Gold Tül', 'Melek'],
    ['Altın Melek', undefined],
    ['Golden Angelfish', undefined],
  ]) {
    const f = fishSprite(name, category);
    assert.equal(f.atlas, 'gold');
    assert.deepEqual(Array.from(f.uv), [0, 0, 1, 1]);
    assert.equal(f.aspect, 1);
  }
  assert.equal(fishSprite('Goldfish', 'Japon'), undefined);
  assert.equal(fishSprite('Gold', 'Ciklet'), undefined);
});

test('3D swim waves stay within glass allowing for the whole sprite extent', () => {
  const { swimAxis } = load('src/utils/layoutOccupancy.ts');
  for (const wave of [-1, -0.3, 0, 0.3, 1]) {
    assert.ok(Math.abs(swimAxis(36, 22, wave, 100, 14)) + 14 < 50);
    assert.ok(Math.abs(swimAxis(-36, 22, wave, 100, 14)) + 14 < 50);
    assert.ok(Math.abs(swimAxis(8, 7, wave, 25, 6)) + 6 < 12.5);
  }
  assert.equal(swimAxis(0, 20, 1, 5, 3), 0);
});
