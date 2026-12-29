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
    assert.equal(f.atlas, i === 2 ? 'marble' : i === 3 ? 'marble-veil' : i < 8 ? 'angelfish' : 'cichlids');
    assert.equal(f.cell, i === 2 || i === 3 ? 0 : i % 8);
    assert.ok(f.uv.every((v) => v >= 0 && v <= 1) && f.aspect > 0);
  });
  assert.equal(fishSprite('L144', 'Vatoz').atlas, 'l144');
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
  assert.equal(fishSprite('Goldfish', 'Japon').atlas, 'goldfish');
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

test('adult fish in a narrow section are larger than sale fish in a wide tank at the same scale', () => {
  const { displaySizeFactor, displayFishDimensions } = load('src/utils/layoutOccupancy.ts');
  const adult = displayFishDimensions(displaySizeFactor({ grade: 'Damızlık', purpose: 'breeding' }), 1.7, 30, 40, 50);
  const sale = displayFishDimensions(displaySizeFactor({ grade: 'Satış' }), 1.7, 140, 40, 50);
  const fry = displayFishDimensions(displaySizeFactor({ grade: 'Piç üstü' }), 1.7, 30, 40, 50);
  assert.ok(adult.width > sale.width);
  assert.ok(sale.width > fry.width);
  assert.equal(sale.width, displayFishDimensions(displaySizeFactor({ grade: 'Satış' }), 1.7, 40, 40, 50).width);
  assert.ok(Math.abs(adult.width / adult.height - 1.7) < 1e-9);
  assert.ok(displayFishDimensions(1.5, 1.7, 8, 40, 50).width <= 8 * 0.55);
});

test('blue zebra and dark marble variants use distinct transparent standalone images', () => {
  const fs = require('node:fs');
  for (const [fish, category, atlas] of [
    ['Mavi Zebra', 'Ciklet', 'blue-zebra'],
    ['Marble', 'Melek', 'marble'],
    ['Marble Tül', 'Melek', 'marble-veil'],
  ]) {
    const sprite = fishSprite(fish, category);
    assert.equal(sprite.atlas, atlas);
    assert.equal(Array.from(sprite.uv).join(','), '0,0,1,1');
    assert.ok(fs.statSync('public/assets/fish/' + atlas + '.webp').size > 1000);
  }
  assert.equal(fishSprite('Zebra', 'Ciklet').atlas, 'cichlids');
});

test('surface animals have distinct sprites and the catalog distinguishes generic and missing visuals', () => {
  const { fishVisualStatus, isSurfaceAnimal } = load('src/pages/Tanks/layout/fishSprites.ts');
  const fs = require('node:fs');
  for (const [name, category, atlas] of [
    ['Cüce Vatoz', 'Vatoz', 'pleco'],
    ['L144', 'Vatoz', 'l144'],
    ['Nerite Salyangoz', 'Omurgasızlar', 'snail'],
  ]) {
    const sprite = fishSprite(name, category);
    assert.equal(sprite.atlas, atlas);
    assert.ok(isSurfaceAnimal(sprite));
    assert.equal(fishVisualStatus(name, category), 'specific');
    assert.ok(fs.statSync('public/assets/fish/' + atlas + '.webp').size > 1000);
  }
  assert.equal(fishVisualStatus('Helena', 'Omurgasızlar'), 'generic');
  assert.equal(fishVisualStatus('Albino Melek', 'Melek'), 'specific');
  assert.equal(fishVisualStatus('Lepistes', 'Canlı Doğuran'), 'generic');
  assert.equal(isSurfaceAnimal(fishSprite('Silver', 'Melek')), false);
});

test('individual fish in different tanks have stable independent timing and slow crawling routes', () => {
  const { fishMotionVariation } = load('src/utils/layoutOccupancy.ts');
  const first = fishMotionVariation('tank1|p0|pair', 0);
  assert.deepEqual(first, fishMotionVariation('tank1|p0|pair', 0));
  assert.notEqual(first.phase, fishMotionVariation('tank1|p0|pair', 1).phase);
  assert.notEqual(first.duration, fishMotionVariation('tank2|p0|pair', 0).duration);
  assert.notEqual(first.phase, fishMotionVariation('tank1|p1|pair', 0).phase);
  assert.equal(first.mode, 'swim');
  assert.ok(first.duration >= 22 && first.duration <= 43);
  const surface = Array.from({ length: 30 }, (_, i) => fishMotionVariation('tank|surface', i, true));
  assert.equal(new Set(surface.map((v) => v.mode)).size, 2);
  assert.ok(surface.every((v) => v.duration >= 75 && v.duration <= 170));
  assert.ok(new Set(surface.map((v) => v.phase)).size === surface.length);
});

test('albino angels, koi, betta and goldfish have distinct artwork; mixed angels vary by individual', () => {
  const { fishVisualStatus } = load('src/pages/Tanks/layout/fishSprites.ts');
  const fs = require('node:fs');
  for (const [name, category, atlas] of [
    ['Albino Melek', 'Melek', 'albino-angel'],
    ['Albino(Melek)', 'Melek', 'albino-angel'],
    ['Albino Koi', 'Melek', 'albino-koi'],
    ['Betta', 'Labirentli Balıklar', 'betta'],
    ['Beta', 'Labirentli Balıklar', 'betta'],
    ['Japon', 'Japon', 'goldfish'],
  ]) {
    const sprite = fishSprite(name, category);
    assert.equal(sprite.atlas, atlas);
    assert.equal(fishVisualStatus(name, category), 'specific');
    assert.ok(fs.statSync('public/assets/fish/' + atlas + '.webp').size > 1000);
  }
  const mixed = Array.from({ length: 5 }, (_, i) => fishSprite('Karışık Melek', 'Melek', false, i));
  assert.equal(new Set(mixed.map((x) => x.atlas + ':' + x.cell)).size, 5);
  assert.equal(fishVisualStatus('Karışık Melek', 'Melek'), 'specific');
  assert.equal(fishVisualStatus('Oranda', 'Japon'), 'specific');
  assert.equal(fishVisualStatus('Mavi Lepistes', 'Canlı Doğuran'), 'generic');
  assert.equal(fishVisualStatus('Albino Koi Lepistes', 'Canlı Doğuran'), 'specific');
});

test('every species from the supplied live catalog has a specific, existing visual', () => {
  const { fishVisualStatus, fishTextureAtlases, surfaceMotionForSprite } = load(
    'src/pages/Tanks/layout/fishSprites.ts',
  );
  const fs = require('node:fs');
  const catalog = {
    Ciklet: [
      'Beyaz Prenses',
      'Yunus',
      'Mavi Zebra',
      'Sarı Prenses',
      'Sürmeli Yunus',
      'Mavi Prenses',
      'Tropheus (Maswa)',
    ],
    Melek: [
      'Yarasa',
      'Karışık Melek',
      'Blue',
      'Tri Color',
      'Gold Melek',
      'Pinoy',
      'Albino Melek',
      'Marble',
      'Silver',
      'Albino(Melek)',
    ],
    'Canlı Doğuran': [
      'Yellow Tuxedo',
      'Red Tail Dumbo',
      'Plati',
      'Moli',
      'Kılıç(Koi)',
      'Karışık Lepistes',
      'Half Black',
      'Kılıç(Marble)',
      'Red Tuxedo Koi',
      'Albino Koi',
      'Full Platinum',
      'Full Red',
      'Blue Glass',
      'Red Rose',
      'Blue Neon',
      'Hp White',
      'Blue Moscow',
      'Red Blonde',
      'Snow White',
    ],
    Japon: ['Oranda'],
    Vatoz: ['Kara Vatoz', 'L144(Mavi Göz)', 'Çöpçü', 'Cüce Vatoz'],
    Omurgasızlar: ['Elma Salyongoz', 'Karides'],
    'Amerikan Tetralar': ['Transgenetik Tetra'],
    'Labirentli Balıklar': ['Beta'],
  };
  for (const [category, names] of Object.entries(catalog)) {
    for (const name of names) {
      assert.equal(fishVisualStatus(name, category), 'specific', name);
      assert.ok(fishTextureAtlases.includes(fishSprite(name, category).atlas), name);
    }
  }
  for (const atlas of fishTextureAtlases)
    assert.ok(fs.statSync('public/assets/fish/' + atlas + '.webp').size > 1000, atlas);
  const mixed = Array.from({ length: 14 }, (_, i) => fishSprite('Karışık Lepistes', 'Canlı Doğuran', false, i).atlas);
  assert.equal(new Set(mixed).size, 14);
  assert.ok(mixed.every((atlas) => atlas.startsWith('guppy-')));
  for (const [name, atlas] of [
    ['Blue Glass', 'guppy-blue-glass'],
    ['Blue Neon', 'guppy-blue-neon'],
    ['Blue Moscow', 'guppy-blue-moscow'],
    ['Albino Koi', 'guppy-albino-koi'],
    ['Kılıç(Marble)', 'swordtail-marble'],
  ]) {
    assert.equal(fishSprite(name, 'Canlı Doğuran').atlas, atlas);
  }
  assert.equal(surfaceMotionForSprite(fishSprite('Çöpçü', 'Vatoz')), 'bottom');
  assert.equal(surfaceMotionForSprite(fishSprite('Elma Salyongoz', 'Omurgasızlar')), true);
  assert.equal(surfaceMotionForSprite(fishSprite('Karides', 'Omurgasızlar')), true);
  assert.equal(surfaceMotionForSprite(fishSprite('Kara Vatoz', 'Vatoz')), true);
});
