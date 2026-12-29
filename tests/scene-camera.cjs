const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const { JSDOM } = require('jsdom');
const realThree = require('three');
const store = require('./helpers/store.cjs');

test('3D engine initializes, switches cameras, flies and walks, restores pose, and releases listeners', () => {
  const dom = new JSDOM('<!doctype html><canvas></canvas>', { pretendToBeVisual: true, url: 'http://localhost' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.devicePixelRatio = 2;
  global.ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
  const pending = new Map();
  let frameId = 0;
  global.requestAnimationFrame = (fn) => {
    pending.set(++frameId, fn);
    return frameId;
  };
  global.cancelAnimationFrame = (id) => pending.delete(id);
  const ctx = {
    fillRect() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    stroke() {},
    fillText() {},
    measureText(text) {
      return { width: String(text).length * 8 };
    },
  };
  dom.window.HTMLCanvasElement.prototype.getContext = () => ctx;
  const canvas = document.querySelector('canvas');
  Object.defineProperties(canvas, { clientWidth: { value: 800 }, clientHeight: { value: 450 } });
  let rendered,
    ratio,
    disposed = false;
  class Renderer {
    setPixelRatio(v) {
      ratio = v;
    }
    setSize() {}
    render(scene, camera) {
      rendered = { scene, camera };
    }
    dispose() {
      disposed = true;
    }
  }
  class Orbit extends realThree.EventDispatcher {
    constructor(camera) {
      super();
      this.camera = camera;
      this.target = new realThree.Vector3();
    }
    update() {
      this.camera.lookAt(this.target);
      this.dispatchEvent({ type: 'change' });
    }
    dispose() {}
  }
  const { load } = store();
  const mod = { exports: {} };
  const code = ts.transpileModule(
    fs
      .readFileSync('src/pages/Tanks/layout/aquariumScene.js', 'utf8')
      .replaceAll('import.meta.env.MODE', '"test"')
      .replaceAll('import.meta.env.BASE_URL', '"/"'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } },
  ).outputText;
  const req = (name) =>
    name === 'three'
      ? { ...realThree, WebGLRenderer: Renderer }
      : name.includes('OrbitControls')
        ? { OrbitControls: Orbit }
        : name === './fishSprites'
          ? load('src/pages/Tanks/layout/fishSprites.ts')
          : name.startsWith('../../../utils/')
            ? load('src/utils/' + name.split('/').pop() + '.ts')
            : require(name);
  new Function('require', 'module', 'exports', code)(req, mod, mod.exports);
  const room = {
    id: 'r',
    name: 'Oda',
    h: 260,
    outline: [
      { x: 0, z: 0 },
      { x: 500, z: 0 },
      { x: 500, z: 500 },
      { x: 0, z: 500 },
    ],
    doors: [],
  };
  const rack = {
    id: 'rack',
    roomId: 'r',
    w: 160,
    d: 50,
    x: 250,
    z: 100,
    angle: 0,
    shelfHeights: [0, 80, 160],
    material: 'metal',
  };
  const tank = { id: 't', rackId: 'rack', code: 'YT1', x: 0, z: 0, w: 100, d: 50, h: 45, level: 0, angle: 0 };
  const live = [{ id: 't', name: 'YT1', code: 'YT1', isActive: true }],
    plan = { rooms: [room], racks: [rack], tanks: [tank] };
  let view;
  const props = {
    plan,
    room,
    live,
    stocks: [],
    indicators: {},
    cameraChanged: (c) => (view = c),
    select() {},
    selected: 't|main',
  };
  const engine = mod.exports.mountScene(canvas, () => props);
  let now = 1000;
  function tick(n) {
    for (let i = 0; i < n; i++) {
      const next = [...pending.entries()];
      pending.clear();
      now += 50;
      for (const [, fn] of next) fn(now);
    }
  }
  try {
    assert.equal(view.mode, 'overview');
    const tileCount = () => {
      let count = 0;
      rendered.scene.traverse((mesh) => {
        if (mesh.material?.color?.getHex() === 0xe1a676) count++;
      });
      return count;
    };
    for (const count of [2, 1, 0]) {
      engine.refresh(live, [], count ? { 't|main': [{ short: 'Yumurta', color: 'green', eggTileCount: count }] } : {});
      tick(1);
      assert.equal(tileCount(), count);
    }
    engine.setFilter(['t|main'], true);
    engine.setSelected('t|main');
    assert.equal(engine.enterWalk(), true);
    assert.equal(view.mode, 'walk');
    const walk = { ...view };
    assert.equal(engine.enterFly(), true);
    assert.equal(view.mode, 'fly');
    engine.moveKey('e', true);
    tick(8);
    engine.moveKey('e', false);
    assert.ok(rendered.camera.position.y > walk.height);
    const prev = rendered.camera.position.clone();
    engine.moveAnalog(0, -1);
    tick(6);
    engine.moveAnalog(0, 0);
    assert.ok(prev.distanceTo(rendered.camera.position) > 0);
    engine.setQuality('low');
    assert.equal(ratio, 0.8);
    engine.setWalls(false);
    tick(1);
    assert.ok(rendered.scene.children.some((mesh) => mesh.isInstancedMesh && !mesh.visible));
    assert.equal(engine.restore(walk), true);
    assert.equal(view.mode, 'walk');
    assert.equal(engine.goToTank('t', 'main'), true);
    assert.equal(view.mode, 'walk');
    const selectedPose = { ...view };
    assert.equal(engine.restore(selectedPose), true);
    assert.ok(Math.abs(view.x - selectedPose.x) < 1e-6);
    engine.block(true);
    assert.equal(engine.enterFly(), false);
  } finally {
    engine.dispose();
    dom.window.close();
  }
  assert.equal(disposed, true);
  assert.equal(pending.size, 0);
});
