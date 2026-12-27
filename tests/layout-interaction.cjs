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
  const other = { ...room, id: 'neighbor', name: 'Çift', x: 500 };
  const plan = { floors: [floor], rooms: [room, other], racks: [rack], tanks: [tank], counters: {} };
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
    const swimmers = container.querySelectorAll('.aq-front-fish');
    assert.equal(swimmers.length, 2);
    assert.equal(swimmers[0].style.animationPlayState, 'running');
    fireEvent.click(getByRole('button', { name: 'Hareketi durdur' }));
    assert.equal(swimmers[0].style.animationPlayState, 'paused');
    rerender(React.createElement(PlanCanvas, { ...props, view: 'plan' }));
    assert.equal(container.querySelectorAll('[data-occupancy-segment="full"]').length, 1);
    assert.equal(container.querySelectorAll('[data-occupancy-segment="empty"]').length, 3);
    const neighbor = container.querySelector('[data-object="neighbor"]');
    assert.ok(neighbor);
    fireEvent.pointerDown(neighbor, { button: 0, clientX: 5, clientY: 5 });
    fireEvent.pointerUp(neighbor, { button: 0, clientX: 5, clientY: 5 });
    assert.equal(selected.at(-1)[0], 'neighbor');
    assert.equal(writes, 0);
  } finally {
    cleanup();
    dom.window.close();
  }
});
