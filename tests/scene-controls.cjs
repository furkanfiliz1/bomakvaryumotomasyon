const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const { JSDOM } = require('jsdom');

test('3D scene room changes preserve poses and controls operate focus, joystick, fullscreen fallback and tours', () => {
  const dom = new JSDOM('<!doctype html><body></body>', { pretendToBeVisual: true, url: 'http://localhost' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.navigator = dom.window.navigator;
  global.screen = dom.window.screen;
  global.HTMLElement = dom.window.HTMLElement;
  global.DocumentFragment = dom.window.DocumentFragment;
  global.IS_REACT_ACT_ENVIRONMENT = true;
  class Pointer extends window.MouseEvent {
    constructor(type, init) {
      super(type, init);
      this.pointerId = init?.pointerId || 1;
    }
  }
  window.PointerEvent = Pointer;
  global.PointerEvent = Pointer;
  const React = require('react'),
    { render, fireEvent, cleanup, within } = require('@testing-library/react');
  const { load } = require('./helpers/store.cjs')();
  const cache = {};
  const events = [];
  let state;
  function mountScene(canvas, props) {
    const room = props().room.id;
    const notify = (mode) => {
      state = { mode, x: 12, z: 20, height: 120, yaw: 0, pitch: 0 };
      props().cameraChanged(state);
      return true;
    };
    events.push(['mount', room]);
    notify('overview');
    return {
      reset: () => notify('overview'),
      enterWalk: () => notify('walk'),
      enterFly: () => notify('fly'),
      restore: (value) => {
        events.push(['restore', room, value.mode]);
        state = value;
        props().cameraChanged(value);
        return true;
      },
      refresh() {},
      pause() {},
      block() {},
      setSpeed: (v) => events.push(['speed', v]),
      setQuality: (v) => events.push(['quality', v]),
      setWalls: (v) => events.push(['walls', v]),
      setFilter: (keys, on) => events.push(['filter', keys, on]),
      setSelected() {},
      goToTank: (id, slot) => {
        events.push(['focus', room, id, slot]);
        notify('walk');
        return true;
      },
      jump: () => true,
      goToRack: () => true,
      moveKey() {},
      moveAnalog: (x, y) => events.push(['analog', x, y]),
      lockMouse: () => false,
      unlockMouse() {},
      dispose: () => events.push(['dispose', room]),
    };
  }
  function component(path) {
    if (cache[path]) return cache[path].exports;
    const mod = { exports: {} };
    cache[path] = mod;
    const code = ts.transpileModule(fs.readFileSync(path, 'utf8'), {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    }).outputText;
    const req = (name) =>
      name === './aquariumScene'
        ? { mountScene }
        : name === './SceneJoystick'
          ? component('src/pages/Tanks/layout/SceneJoystick.tsx')
          : name.startsWith('../../../utils/')
            ? load('src/utils/' + name.split('/').pop() + '.ts')
            : require(name);
    new Function('require', 'module', 'exports', code)(req, mod, mod.exports);
    return mod.exports;
  }
  const Scene = component('src/pages/Tanks/layout/Scene.tsx').default;
  const outline = [
    { x: 0, z: 0 },
    { x: 400, z: 0 },
    { x: 400, z: 400 },
    { x: 0, z: 400 },
  ];
  const r1 = { id: 'r1', floorId: 'f1', name: 'Alt oda', kind: 'room', outline },
    r2 = { id: 'r2', floorId: 'f2', name: 'Üst oda', kind: 'room', outline };
  const plan = {
    floors: [
      { id: 'f1', name: 'Alt kat' },
      { id: 'f2', name: 'Üst kat' },
    ],
    rooms: [r1, r2],
    racks: [],
    tanks: [],
  };
  const targets = [
    {
      key: 't|main',
      id: 't',
      slot: 'main',
      name: 'YT1',
      roomId: 'r2',
      path: 'Üst kat · Üst oda',
      filters: ['all', 'count'],
    },
  ];
  const memory = new Map();
  function App() {
    const [room, setRoom] = React.useState(r1),
      [expanded, setExpanded] = React.useState(false),
      [filter, setFilter] = React.useState('all'),
      [request, setRequest] = React.useState(),
      [tour, setTour] = React.useState();
    const focus = (target) => {
      setRoom(plan.rooms.find((r) => r.id === target.roomId));
      setRequest({ target, serial: Date.now() });
    };
    return React.createElement(Scene, {
      plan,
      room,
      live: [],
      stocks: [],
      pause: false,
      select() {},
      navigationMemory: memory,
      navigationScope: 'inv',
      expanded,
      setExpanded,
      navigateRoom: (id) => setRoom(plan.rooms.find((r) => r.id === id)),
      targets,
      focusTarget: focus,
      requestedTarget: request,
      filter,
      setFilter,
      selected: request?.target.key,
      tour,
      startTour: () => {
        setTour({ target: targets[0], index: 0, total: 1, done: 0 });
        focus(targets[0]);
      },
      tourStep: (d, done) => {
        events.push(['tour', d, done]);
        setTour(undefined);
      },
      stopTour: () => setTour(undefined),
    });
  }
  const screen = within(document.body);
  try {
    render(React.createElement(App));
    fireEvent.click(screen.getByRole('button', { name: 'Uçuş' }));
    assert.equal(screen.getByRole('button', { name: 'Uçuş' }).getAttribute('aria-pressed'), 'true');
    const joystick = screen.getByLabelText('Yürüyüş kumandası');
    joystick.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 });
    fireEvent.pointerDown(joystick, { pointerId: 1, clientX: 50, clientY: 10 });
    assert.ok(events.some((e) => e[0] === 'analog' && e[2] < -0.9));
    fireEvent.pointerUp(joystick, { pointerId: 1 });
    assert.deepEqual(events.filter((e) => e[0] === 'analog').at(-1), ['analog', 0, 0]);
    fireEvent.change(screen.getByLabelText('Kat seç'), { target: { value: 'f2' } });
    assert.ok(events.some((e) => e[0] === 'mount' && e[1] === 'r2'));
    fireEvent.change(screen.getByLabelText('Kat seç'), { target: { value: 'f1' } });
    assert.ok(events.some((e) => e[0] === 'restore' && e[1] === 'r1' && e[2] === 'fly'));
    fireEvent.click(screen.getByRole('button', { name: 'Tam ekran' }));
    assert.ok(document.querySelector('.aq-scene-expanded'));
    fireEvent.click(screen.getByRole('button', { name: 'Tam ekrandan çık' }));
    assert.equal(document.querySelector('.aq-scene-expanded'), null);
    fireEvent.click(screen.getByRole('button', { name: 'Ayarlar' }));
    fireEvent.change(screen.getByLabelText('Hareket hızı'), { target: { value: '1.7' } });
    fireEvent.change(screen.getByLabelText('Görüntü kalitesi'), { target: { value: 'low' } });
    fireEvent.click(screen.getByRole('button', { name: 'Duvarları gizle' }));
    assert.ok(events.some((e) => e[0] === 'quality' && e[1] === 'low'));
    assert.ok(events.some((e) => e[0] === 'speed' && e[1] === 1.7));
    assert.ok(events.some((e) => e[0] === 'walls' && e[1] === false));
    fireEvent.click(screen.getByRole('button', { name: 'Tank / Tur' }));
    fireEvent.change(screen.getByLabelText('Tank durum filtresi'), { target: { value: 'count' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tura başla' }));
    assert.ok(events.some((e) => e[0] === 'focus' && e[1] === 'r2' && e[2] === 't'));
    assert.ok(screen.getByText('1/1 · YT1'));
    fireEvent.click(screen.getByRole('button', { name: 'Tamam · Sonraki' }));
    assert.ok(events.some((e) => e[0] === 'tour' && e[1] === 1 && e[2] === true));
  } finally {
    cleanup();
    dom.window.close();
  }
});
