const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { JSDOM } = require('jsdom');

// Component events in a DOM simulation; this does not replace real browser/device acceptance.
test('fish mode allows tank selection and double click while dragging only pans and shelf add stays hidden', () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.navigator = dom.window.navigator;
  global.HTMLElement = dom.window.HTMLElement;
  global.IS_REACT_ACT_ENVIRONMENT = true;
  class Point {
    constructor(x, y) {
      this.x = x;
      this.y = y;
    }
    matrixTransform() {
      return this;
    }
  }
  global.DOMPoint = Point;
  window.SVGElement.prototype.getScreenCTM = () => ({ inverse: () => ({}) });
  window.SVGElement.prototype.setPointerCapture = () => {};
  window.PointerEvent = class extends window.MouseEvent {
    constructor(type, init) {
      super(type, init);
      this.pointerId = init.pointerId || 1;
      this.pointerType = init.pointerType || 'mouse';
    }
  };
  const React = require('react');
  const { render, fireEvent, cleanup } = require('@testing-library/react');
  const cache = {};
  function load(file) {
    file = path.resolve(file);
    if (cache[file]) return cache[file].exports;
    const module = { exports: {} };
    cache[file] = module;
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText;
    const req = (name) => (name.startsWith('.') ? load(path.resolve(path.dirname(file), name) + '.ts') : require(name));
    new Function('require', 'module', 'exports', code)(req, module, module.exports);
    return module.exports;
  }
  const PlanCanvas = load('src/pages/Tanks/layout/PlanCanvas.tsx').default;
  const outline = [
    { x: 0, z: 0 },
    { x: 400, z: 0 },
    { x: 400, z: 400 },
    { x: 0, z: 400 },
  ];
  const floor = { id: 'floor', name: 'Alt', outline };
  const room = { id: 'room', floorId: 'floor', name: 'Oda', outline, doors: [], x: 0, z: 0, angle: 0, kind: 'room' };
  const rack = {
    id: 'rack',
    roomId: 'room',
    name: 'E',
    w: 150,
    d: 50,
    x: 100,
    z: 100,
    angle: 0,
    shelfHeights: [0, 70, 140],
  };
  const tank = { id: 'tank', rackId: 'rack', code: 'E1', x: 0, w: 100, d: 50, h: 50, level: 0 };
  const other = { ...room, id: 'neighbor', name: 'Çift', x: 850, angle: 90 };
  const otherRack = { ...rack, id: 'neighbor-rack', roomId: other.id, name: 'FF5' };
  const otherTank = { ...tank, id: 'neighbor-tank', rackId: otherRack.id, code: 'FF5' };
  const plan = {
    floors: [floor],
    rooms: [room, other],
    racks: [rack, otherRack],
    tanks: [tank, otherTank],
    counters: {},
  };
  const selected = [];
  let writes = 0;
  const props = {
    plan,
    floor,
    room,
    rack,
    tank,
    view: 'front',
    readOnly: true,
    live: [
      {
        id: 'tank',
        isActive: true,
        partitions: Array.from({ length: 4 }, (_, i) => ({ id: 'p' + i, slots: ['p' + i], share: 2500 })),
      },
      { id: 'neighbor-tank', isActive: true },
    ],
    stocks: [
      {
        id: 'stock',
        tankId: 'tank',
        sectionId: 'p0',
        fishTypeId: 'f',
        fishTypeName: 'Silver',
        grade: 'Satış',
        quantity: 2,
      },
    ],
    indicators: { 'tank|p0': [{ text: 'Sayım gerekli', short: 'Sayım', color: 'amber', priority: 80 }] },
    selectedPoint: 0,
    onCornerSelect() {},
    onSelect: (...args) => selected.push(args),
    onAddTank: () => {
      writes++;
    },
    change: () => {
      writes++;
    },
    draft: () => {
      writes++;
    },
    rotate: () => {
      writes++;
    },
    insert: () => {
      writes++;
    },
  };
  const { container, rerender, getByRole } = render(React.createElement(PlanCanvas, props));
  try {
    const node = container.querySelector('[data-object="tank"]');
    assert.ok(node);
    assert.match(node.querySelector('title').textContent, /Sayım gerekli/);
    assert.ok(Array.from(node.querySelectorAll('text')).some((t) => t.textContent === 'Sayım'));
    assert.ok(Array.from(node.querySelectorAll('text')).some((t) => t.textContent === 'Silver'));
    for (let i = 0; i < 2; i++) {
      fireEvent.pointerDown(node, { button: 0, clientX: 10, clientY: 10 });
      fireEvent.pointerUp(node, { button: 0, clientX: 10, clientY: 10 });
    }
    assert.equal(selected.length, 2);
    assert.equal(selected[0][0], 'tank');
    assert.equal(selected[1][1], true);
    fireEvent.pointerDown(node, { button: 0, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(node, { buttons: 1, clientX: 60, clientY: 30 });
    fireEvent.pointerUp(node, { button: 0, clientX: 60, clientY: 30 });
    assert.equal(selected.length, 2);
    assert.equal(writes, 0);
    assert.equal(container.querySelector('[data-add-shelf]'), null);
    assert.equal(plan.tanks[0].x, 0);
    const surface = getByRole('application', { name: 'Yerleşim çizimi' });
    const box = () => surface.getAttribute('viewBox').split(' ').map(Number);
    fireEvent.click(getByRole('button', { name: 'Yakınlaştır' }));
    const afterPlus = box();
    const touch = (pointerId, clientX, clientY) => ({ pointerId, clientX, clientY, pointerType: 'touch', button: 0 });
    fireEvent.pointerDown(surface, touch(1, 20, 40));
    fireEvent.pointerMove(surface, touch(1, 70, 70));
    fireEvent.pointerUp(surface, touch(1, 70, 70));
    assert.notEqual(box()[0], afterPlus[0]);
    const beforePinch = box();
    fireEvent.pointerDown(surface, touch(1, 20, 40));
    fireEvent.pointerDown(surface, touch(2, 80, 40));
    fireEvent.pointerMove(surface, touch(2, 120, 40));
    assert.ok(box()[2] < beforePinch[2]);
    fireEvent.pointerUp(surface, touch(2, 120, 40));
    fireEvent.pointerUp(surface, touch(1, 20, 40));
    assert.equal(selected.length, 2);
    assert.equal(writes, 0);

    const swimmers = container.querySelectorAll('.aq-front-fish');
    assert.equal(swimmers.length, 2);
    assert.ok(parseFloat(swimmers[0].style.animationDuration) >= 20);
    assert.ok(swimmers[0].querySelector('.aq-front-fish-turn'));
    const swimmingArea = swimmers[0].closest('[data-swim-area]');
    assert.ok(swimmingArea);
    const clipId = swimmingArea.getAttribute('clip-path').slice(5, -1);
    const clip = container.querySelector('[id="' + clipId + '"]');
    assert.ok(clip);
    assert.equal(clip.tagName.toLowerCase(), 'clippath');
    assert.ok(Number(clip.querySelector('rect').getAttribute('width')) < tank.w / 4);
    assert.equal(swimmers[0].querySelector('.aq-front-fish-turn').style.animationPlayState, 'running');

    assert.equal(swimmers[0].style.animationPlayState, 'running');
    fireEvent.click(getByRole('button', { name: 'Hareketi durdur' }));
    assert.equal(swimmers[0].style.animationPlayState, 'paused');
    assert.equal(swimmers[0].querySelector('.aq-front-fish-turn').style.animationPlayState, 'paused');
    rerender(
      React.createElement(PlanCanvas, {
        ...props,
        stocks: [{ ...props.stocks[0], fishTypeName: 'Gold', categoryName: 'Melek' }],
      }),
    );
    assert.ok(container.querySelector('image[href$="/gold.webp"]'));
    rerender(
      React.createElement(PlanCanvas, {
        ...props,
        stocks: [
          props.stocks[0],
          { ...props.stocks[0], id: 'other-pair', sectionId: 'p1' },
          { ...props.stocks[0], id: 'vatoz', sectionId: 'p2', fishTypeName: 'L144', categoryName: 'Vatoz' },
          {
            ...props.stocks[0],
            id: 'snail',
            sectionId: 'p3',
            fishTypeName: 'Nerite Salyangoz',
            categoryName: 'Omurgasızlar',
          },
        ],
      }),
    );
    const pairA = container.querySelector('[data-swim-area="p0"] .aq-front-fish');
    const pairB = container.querySelector('[data-swim-area="p1"] .aq-front-fish');
    assert.ok(pairA && pairB);
    assert.notEqual(pairA.style.animationDelay, pairB.style.animationDelay);
    assert.notEqual(pairA.style.animationDuration, pairB.style.animationDuration);
    for (const [section, atlas] of [
      ['p2', 'l144'],
      ['p3', 'snail'],
    ]) {
      const animal = container.querySelector('[data-swim-area="' + section + '"] .aq-front-fish');
      assert.ok(animal);
      assert.match(animal.getAttribute('data-motion'), /^(glass|bottom)$/);
      assert.ok(parseFloat(animal.style.animationDuration) >= 75);
      assert.ok(animal.querySelector('image[href$="/' + atlas + '.webp"]'));
    }
    rerender(
      React.createElement(PlanCanvas, {
        ...props,
        stocks: [
          { ...props.stocks[0], fishTypeName: 'Karışık Lepistes', categoryName: 'Canlı Doğuran' },
          {
            ...props.stocks[0],
            id: 'swordtail',
            sectionId: 'p1',
            fishTypeName: 'Kılıç(Marble)',
            categoryName: 'Canlı Doğuran',
          },
          { ...props.stocks[0], id: 'cory', sectionId: 'p2', fishTypeName: 'Çöpçü', categoryName: 'Vatoz' },
          {
            ...props.stocks[0],
            id: 'apple-snail',
            sectionId: 'p3',
            fishTypeName: 'Elma Salyongoz',
            categoryName: 'Omurgasızlar',
          },
        ],
      }),
    );
    const mixedGuppies = Array.from(container.querySelectorAll('[data-swim-area="p0"] .aq-front-fish image'));
    assert.equal(new Set(mixedGuppies.map((image) => image.getAttribute('href'))).size, 2);
    assert.ok(mixedGuppies.every((image) => image.getAttribute('href').includes('/guppy-')));
    assert.ok(container.querySelector('[data-swim-area="p1"] image[href$="/swordtail-marble.webp"]'));
    assert.ok(container.querySelector('[data-swim-area="p2"] [data-motion="bottom"] image[href$="/cory.webp"]'));
    assert.ok(container.querySelector('[data-swim-area="p3"] image[href$="/apple-snail.webp"]'));
    rerender(
      React.createElement(PlanCanvas, {
        ...props,
        view: 'plan',
        rackLabels: { rack: 'YT1–5', 'neighbor-rack': 'YT6–26' },
      }),
    );
    assert.equal(container.querySelectorAll('[data-occupancy-segment="full"]').length, 1);
    assert.equal(container.querySelectorAll('[data-occupancy-segment="empty"]').length, 4);
    const neighborRack = container.querySelector('[data-object="neighbor-rack"]');
    assert.ok(neighborRack);
    assert.ok(Array.from(neighborRack.querySelectorAll('text')).some((t) => t.textContent === 'YT6–26'));
    assert.ok(
      Array.from(neighborRack.children).some(
        (node) => node.tagName === 'title' && node.textContent.includes('Fiziksel set: FF5'),
      ),
    );
    assert.match(neighborRack.getAttribute('transform'), /translate\(850 0\) rotate\(90\)/);
    assert.ok(neighborRack.querySelector('[data-occupancy="0/1"]'));
    fireEvent.pointerDown(neighborRack, { button: 0, clientX: 5, clientY: 5 });
    fireEvent.pointerUp(neighborRack, { button: 0, clientX: 5, clientY: 5 });
    assert.equal(selected.at(-1)[0], 'neighbor-rack');
    const neighbor = container.querySelector('[data-object="neighbor"]');
    assert.ok(neighbor);
    fireEvent.pointerDown(neighbor, { button: 0, clientX: 5, clientY: 5 });
    fireEvent.pointerUp(neighbor, { button: 0, clientX: 5, clientY: 5 });
    assert.equal(selected.at(-1)[0], 'neighbor');
    fireEvent.click(getByRole('button', { name: 'Komşular' }));
    assert.equal(container.querySelector('[data-object="neighbor-rack"]'), null);
    fireEvent.click(getByRole('button', { name: 'Komşular' }));
    rerender(
      React.createElement(PlanCanvas, { ...props, view: 'plan', room: other, rack: otherRack, tank: otherTank }),
    );
    assert.ok(container.querySelector('[data-object="rack"]'));
    assert.ok(container.querySelector('[data-object="neighbor-rack"]'));
    rerender(React.createElement(PlanCanvas, { ...props, view: 'plan', readOnly: false }));
    assert.equal(container.querySelector('[data-object="neighbor-rack"]'), null);
    assert.equal(writes, 0);

    // The real page changes the canvas key on room/front transitions. Each scope retains its own camera.
    const memory = new Map();
    function canvas(key, extra = {}) {
      return React.createElement(PlanCanvas, {
        ...props,
        view: 'plan',
        ...extra,
        key,
        initialViewport: memory.get(key),
        rememberViewport: (value) => memory.set(key, value),
      });
    }
    const viewBox = () => container.querySelector('svg').getAttribute('viewBox');
    rerender(canvas('room'));
    const fit = viewBox();
    fireEvent.click(getByRole('button', { name: 'Yakınlaştır' }));
    fireEvent.pointerDown(container.querySelector('svg'), { button: 0, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(container.querySelector('svg'), { buttons: 1, clientX: 150, clientY: 120 });
    fireEvent.pointerUp(container.querySelector('svg'), { button: 0, clientX: 150, clientY: 120 });
    const zoomed = viewBox();
    assert.notEqual(zoomed, fit);
    rerender(canvas('front', { view: 'front' }));
    rerender(canvas('room'));
    assert.equal(viewBox(), zoomed);
    rerender(canvas('neighbor', { room: other, rack: otherRack }));
    assert.notEqual(viewBox(), zoomed);
    rerender(canvas('room'));
    assert.equal(viewBox(), zoomed);
    fireEvent.click(getByRole('button', { name: 'Ortala' }));
    assert.equal(viewBox(), fit);
    rerender(canvas('front', { view: 'front' }));
    rerender(canvas('room'));
    assert.equal(viewBox(), fit);
    fireEvent.click(getByRole('button', { name: 'Komşular' }));
    rerender(canvas('front', { view: 'front' }));
    rerender(canvas('room'));
    assert.equal(container.querySelector('[data-object="neighbor-rack"]'), null);
  } finally {
    cleanup();
    dom.window.close();
  }
});
