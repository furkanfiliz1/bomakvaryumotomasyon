import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { wallSegments, extent } from '../../../utils/layout';
import { moveWalk, walkable, walkSpawn, rackViewpoint } from '../../../utils/walkNavigation';
import { partitions, sectionName } from '../../../utils/partitions';

export function mountScene(canvas, props) {
  const { plan, room } = props();
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(42, 1, 1, 40000);
  const controls = new OrbitControls(camera, canvas);
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.minDistance = 35;
  scene.background = new T.Color(0x102d43);
  scene.add(new T.HemisphereLight(0xf4ffff, 0xa4c9d7, 2));
  const sun = new T.DirectionalLight(0xfff1da, 1.7);
  sun.position.set(6, 9, 4);
  scene.add(sun);
  const { x, z, w, d } = extent(room.outline);
  const racks = plan.racks.filter((r) => r.roomId === room.id);
  const walkSpace = { room, racks };
  let mode = 'overview',
    walk,
    blocked = false,
    keys = new Set(),
    lastMap = 0;
  const notify = (force = false) => {
    const now = performance.now();
    if (!force && now - lastMap < 80) return;
    lastMap = now;
    const direction = camera.getWorldDirection(new T.Vector3());
    props().cameraChanged({
      mode,
      x: camera.position.x,
      z: camera.position.z,
      height: camera.position.y,
      yaw: Math.atan2(direction.x, direction.z),
    });
  };
  function look() {
    if (!walk) return;
    camera.position.set(walk.x, walk.height, walk.z);
    const cp = Math.cos(walk.pitch);
    camera.lookAt(
      walk.x + Math.sin(walk.yaw) * cp,
      walk.height + Math.sin(walk.pitch),
      walk.z + Math.cos(walk.yaw) * cp,
    );
    camera.updateMatrixWorld();
    dirty = true;
    notify();
  }
  const eyeHeight = () => Math.max(20, Math.min(145, room.h - 15));
  function enterWalk(position, yaw) {
    if (blocked) return false;
    const p = position || (walk && walkable(walkSpace, walk) ? walk : walkSpawn(walkSpace));
    if (!p || !walkable(walkSpace, p)) return false;
    mode = 'walk';
    controls.enabled = false;
    keys.clear();
    walk = {
      x: p.x,
      z: p.z,
      height: position ? eyeHeight() : walk?.height || eyeHeight(),
      yaw: yaw ?? walk?.yaw ?? Math.atan2(x + w / 2 - p.x, z + d / 2 - p.z),
      pitch: position ? 0 : walk?.pitch || 0,
    };
    look();
    notify(true);
    canvas.focus({ preventScroll: true });
    return true;
  }
  function goToRack(id) {
    const rack = racks.find((r) => r.id === id),
      target = rack && rackViewpoint(walkSpace, rack);
    return !!target && enterWalk(target.position, target.yaw);
  }
  function moveKey(key, on) {
    if (on && mode === 'walk' && !blocked) keys.add(key);
    else keys.delete(key);
  }
  function stepWalk(dt) {
    if (mode !== 'walk' || blocked || !walk || !keys.size) return;
    const forward = Number(keys.has('w') || keys.has('arrowup')) - Number(keys.has('s') || keys.has('arrowdown'));
    const side = Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft'));
    const height = Number(keys.has('e')) - Number(keys.has('q'));
    if (!forward && !side && !height) return;
    const speed = ((keys.has('shift') ? 245 : 120) * dt) / Math.max(1, Math.hypot(forward, side));
    const p = moveWalk(
      walkSpace,
      walk,
      (Math.sin(walk.yaw) * forward - Math.cos(walk.yaw) * side) * speed,
      (Math.cos(walk.yaw) * forward + Math.sin(walk.yaw) * side) * speed,
    );
    const y = Math.max(20, Math.min(Math.max(20, room.h - 15), walk.height + height * 80 * dt));
    if (p.x !== walk.x || p.z !== walk.z || y !== walk.height) {
      Object.assign(walk, p, { height: y });
      look();
    }
  }

  const ground = new T.Shape(room.outline.map((p) => new T.Vector2(p.x, -p.z)));
  const floor = new T.Mesh(
    new T.ShapeGeometry(ground),
    new T.MeshLambertMaterial({ color: 0x476474, side: T.DoubleSide }),
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const unit = new T.BoxGeometry(),
    dummy = new T.Object3D(),
    batches = new Map();
  // Static room geometry uses one instanced draw per material.
  function block(mat, x, y, z, w, h, d, angle = 0, parent) {
    dummy.position.set(x, y, z);
    dummy.scale.set(w, h, d);
    dummy.rotation.set(0, -angle, 0);
    dummy.updateMatrix();
    const m = dummy.matrix.clone();
    if (parent) m.premultiply(parent);
    if (!batches.has(mat)) batches.set(mat, []);
    batches.get(mat).push(m);
    return m;
  }
  const material = (color, opacity = 1) =>
    new T.MeshLambertMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 });
  const trim = material(0x67bdc9),
    dark = material(0x233e50),
    wood = material(0xba8251),
    metal = material(0xf38c3a),
    water = material(0x4ad4f4, 0.2),
    back = material(0x136081);
  const grid = material(0x547886);
  for (const { from: a, to: b, door } of wallSegments(room)) {
    const len = Math.hypot(b.x - a.x, b.z - a.z),
      angle = Math.atan2(b.z - a.z, b.x - a.x);
    block(door ? metal : dark, (a.x + b.x) / 2, door ? 1 : 15, (a.z + b.z) / 2, len, door ? 2 : 30, 5, angle);
    if (door) for (const p of [a, b]) block(metal, p.x, 42, p.z, 4, 84, 4);
  }
  // Clip grid lines against the actual polygon, including recesses.
  for (const [u, v] of [
    ['x', 'z'],
    ['z', 'x'],
  ]) {
    const pts = room.outline;
    for (
      let t = Math.ceil(Math.min(...pts.map((p) => p[u])) / 50) * 50;
      t < Math.max(...pts.map((p) => p[u]));
      t += 50
    ) {
      const steps = [];
      pts.forEach((p, i) => {
        const q = pts[(i + 1) % pts.length];
        if (p[u] > t !== q[u] > t) steps.push(p[v] + ((q[v] - p[v]) * (t - p[u])) / (q[u] - p[u]));
      });
      steps.sort((a, b) => a - b);
      for (let i = 1; i < steps.length; i += 2) {
        const c = (steps[i - 1] + steps[i]) / 2,
          l = steps[i] - steps[i - 1];
        if (u === 'x') block(grid, t, 0.1, c, 0.55, 0.1, l);
        else block(grid, c, 0.1, t, l, 0.1, 0.55);
      }
    }
  }
  const tanks = [];
  function pose(x, y, z, angle) {
    return new T.Matrix4().makeRotationY((-angle * Math.PI) / 180).setPosition(x, y, z);
  }
  for (const r of racks) {
    const base = pose(r.x, 0, r.z, r.angle);
    const top = Math.max(...r.shelfHeights) + 53;
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        block(r.material === 'wood' ? wood : dark, (a * r.w) / 2, top / 2, (b * r.d) / 2, 3, top, 3, 0, base);
    for (const h of r.shelfHeights)
      block(r.material === 'wood' ? wood : metal, 0, h - 1.5, 0, r.w + 3, 3, r.d + 2, 0, base);
    if (r.sump && r.shelfHeights[0] > 9)
      block(back, 0, r.shelfHeights[0] / 2, 0, r.w * 0.86, r.shelfHeights[0] - 8, r.d * 0.78, 0, base);
    for (const t of plan.tanks.filter((t) => t.rackId === r.id)) {
      const frame = base
        .clone()
        .multiply(pose(t.x + t.w / 2 - r.w / 2, r.shelfHeights[t.level] + t.h / 2, t.z + t.d / 2 - r.d / 2, t.angle));
      tanks.push({ t, frame });
      block(back, 0, 0, -t.d / 2, t.w, t.h, 1, 0, frame);
      block(water, 0, -t.h * 0.04, 0, t.w, t.h * 0.91, t.d, 0, frame);
      for (const a of [-1, 1]) {
        block(trim, 0, (a * t.h) / 2, 0, t.w, 1.3, t.d, 0, frame);
        block(trim, (a * t.w) / 2, 0, t.d / 2, 1, t.h, 1, 0, frame);
        block(water, (a * t.w) / 2, 0, 0, 0.25, t.h, t.d, 0, frame);
      }
    }
  }
  for (const [mat, matrices] of batches) {
    const mesh = new T.InstancedMesh(unit, mat, matrices.length);
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
    scene.add(mesh);
  }
  const pickMat = new T.MeshBasicMaterial({ visible: false });
  const outline = new T.LineSegments(new T.EdgesGeometry(unit), new T.LineBasicMaterial({ color: 0xffc144 }));
  outline.matrixAutoUpdate = false;
  outline.visible = false;
  scene.add(outline);
  const school = new T.Group();
  scene.add(school);
  let targets = [],
    fish = [],
    lastLive,
    lastStocks,
    paused = false,
    dirty = true,
    time = 0;
  function release(root) {
    const mats = new Set(),
      geos = new Set();
    root.traverse((o) => {
      if (o.geometry && o.geometry !== unit) geos.add(o.geometry);
      if (o.material && o.material !== trim && o.material !== pickMat) mats.add(o.material);
      if (o.isInstancedMesh) o.dispose();
    });
    mats.forEach((m) => {
      m.map?.dispose();
      m.dispose();
    });
    geos.forEach((g) => g.dispose());
    root.clear();
  }
  function badge(label) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 72;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#062438';
    ctx.fillRect(0, 0, 256, 72);
    ctx.fillStyle = '#eefaff';
    ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, 128, 52, 240);
    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    return new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map }));
  }
  function refresh(live, stocks) {
    if (live === lastLive && stocks === lastStocks) return;
    lastLive = live;
    lastStocks = stocks;
    release(school);
    targets = [];
    fish = [];
    dirty = true;
    outline.visible = false;
    for (const { t, frame } of tanks) {
      const tank = live.find((r) => r.id === t.id);
      let left = -t.w / 2;
      for (const part of partitions(tank)) {
        const width = (t.w * part.share) / 10000;
        const local = frame.clone().multiply(new T.Matrix4().makeTranslation(left + width / 2, 0, 0));
        const region = new T.Mesh(unit, pickMat);
        region.matrixAutoUpdate = false;
        region.matrix.copy(local).scale(new T.Vector3(width, t.h, t.d));
        region.userData = { id: t.id, slot: part.id };
        targets.push(region);
        school.add(region);
        const tag = badge(t.code + ' ' + sectionName(tank, part.id)),
          ww = Math.min(width * 0.76, t.h * 0.69, 33);
        tag.matrixAutoUpdate = false;
        tag.matrix
          .copy(local)
          .multiply(new T.Matrix4().makeTranslation((ww - width) / 2 + 1, -t.h / 2 + ww * 0.15 + 1, t.d / 2 + 1.2))
          .scale(new T.Vector3(ww, ww * 0.28, 1));
        school.add(tag);
        if (left > -t.w / 2) {
          const pane = new T.Mesh(unit, trim);
          pane.matrixAutoUpdate = false;
          pane.matrix
            .copy(frame)
            .multiply(new T.Matrix4().makeTranslation(left, 0, 0))
            .scale(new T.Vector3(1, t.h, t.d));
          school.add(pane);
        }
        left += width;
        const rows = stocks.filter(
          (s) => s.tankId === t.id && part.slots.includes(s.sectionId || 'main') && (s.quantity || s.unknown),
        );
        for (const s of rows.slice(0, 5)) {
          const name = s.fishTypeName || '';
          const tall = /silver|melek|marble|pinoy|angel/i.test(name);
          const color = tall
            ? 0xffe8ba
            : /sarı|gold/i.test(name)
              ? 0xffbd36
              : /yunus|mavi/i.test(name)
                ? 0x77afff
                : 0x95edd4;
          for (let n = 0; n < Math.min(s.unknown ? 1 : s.quantity, rows.length > 2 ? 1 : 3); n++) {
            fish.push({ local, width, h: t.h, d: t.d, tall, color, phase: fish.length * 2.37 });
          }
        }
      }
    }
    if (fish.length) {
      const bodies = new T.InstancedMesh(new T.SphereGeometry(1, 10, 7), material(0xffffff), fish.length * 4);
      const fins = new T.InstancedMesh(new T.ConeGeometry(1, 1, 4), material(0xffae42), fish.length);
      bodies.frustumCulled = fins.frustumCulled = false;
      school.add(bodies, fins);
      fish.forEach((s, i) => {
        s.bodies = bodies;
        s.fins = fins;
        [s.color, 0x143343, 0x143343, s.tall ? 0x344452 : s.color].forEach((color, k) =>
          bodies.setColorAt(i * 4 + k, new T.Color(color)),
        );
      });
    }
  }
  function swim() {
    fish.forEach(({ local, width, h, d, tall, phase, bodies, fins }, i) => {
      const t = time * 0.64 + phase,
        size = Math.min(6, width * 0.135, h * 0.205, d * 0.25);
      const a = Math.atan2(-0.24 * Math.sin(t), Math.cos(t));
      const world = local
        .clone()
        .multiply(
          new T.Matrix4().makeTranslation(
            Math.sin(t) * width * 0.29,
            Math.sin(t * 1.75 + phase) * h * 0.19,
            Math.cos(t) * d * 0.24,
          ),
        )
        .multiply(new T.Matrix4().makeRotationY(-a))
        .scale(new T.Vector3(size, size, size));
      const bh = tall ? 1.05 : 0.56;
      function part(mesh, index, x, y, z, w, h, d, rz = 0, ry = 0) {
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, ry, rz);
        dummy.scale.set(w, h, d);
        dummy.updateMatrix();
        mesh.setMatrixAt(index, dummy.matrix.premultiply(world));
      }
      part(bodies, i * 4, 0, 0, 0, 1, bh, 0.34);
      for (const dir of [-1, 1])
        part(bodies, i * 4 + (dir === 1 ? 1 : 2), 0.64, bh * 0.24, dir * 0.245, 0.105, 0.105, 0.082);
      part(bodies, i * 4 + 3, -0.24, 0, 0, 0.16, bh * 1.08, 0.37, -0.12);
      part(fins, i, -1.11, 0, 0.16 * Math.sin(t * 13), 0.68, 1, 0.21, -Math.PI / 2, 0.32 * Math.sin(t * 13));
      bodies.instanceMatrix.needsUpdate = fins.instanceMatrix.needsUpdate = true;
    });
  }
  function reset() {
    mode = 'overview';
    keys.clear();
    controls.enabled = true;
    const distance = Math.max(w / Math.min(camera.aspect, 1.3), d, 250) * 1.33;
    controls.target.set(x + w / 2, 65, z + d / 2);
    camera.position.copy(controls.target).add(new T.Vector3(distance * 0.18, distance * 0.57, distance));
    camera.far = Math.max(40000, distance * 5);
    camera.updateProjectionMatrix();
    controls.update();
    dirty = true;
    notify(true);
  }
  function resize() {
    const width = canvas.clientWidth,
      height = canvas.clientHeight;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    dirty = true;
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  reset();
  controls.addEventListener('change', () => {
    dirty = true;
    if (mode === 'overview') notify();
  });
  const ray = new T.Raycaster();
  let down;
  function start(e) {
    if (!e.isPrimary || blocked) return;
    down = { x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, dragged: false };
    if (mode === 'walk') {
      canvas.setPointerCapture(e.pointerId);
      canvas.focus({ preventScroll: true });
    }
  }
  function drag(e) {
    if (!down || mode !== 'walk' || blocked || !walk || !e.isPrimary) return;
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) down.dragged = true;
    if (down.dragged) {
      walk.yaw -= (e.clientX - down.lastX) * 0.0045;
      walk.pitch = Math.max(-1.35, Math.min(1.35, walk.pitch - (e.clientY - down.lastY) * 0.0045));
      look();
    }
    down.lastX = e.clientX;
    down.lastY = e.clientY;
  }
  function hit(e) {
    const previous = down;
    down = undefined;
    if (blocked || !previous || previous.dragged || Math.hypot(e.clientX - previous.x, e.clientY - previous.y) > 5)
      return;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2),
      camera,
    );
    const picked = ray.intersectObjects(targets, false)[0]?.object;
    if (!picked) return;
    outline.visible = true;
    outline.matrix.copy(picked.matrix);
    outline.matrixWorldNeedsUpdate = true;
    dirty = true;
    props().select(picked.userData.id, picked.userData.slot);
  }
  const keyset = new Set(['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift']);
  function keydown(e) {
    const k = e.key.toLowerCase();
    if (mode !== 'walk' || blocked || e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === 'escape') {
      e.preventDefault();
      e.stopPropagation();
      reset();
      return;
    }
    if (!keyset.has(k)) return;
    e.preventDefault();
    e.stopPropagation();
    moveKey(k, true);
  }
  function keyup(e) {
    moveKey(e.key.toLowerCase(), false);
  }
  function clear() {
    keys.clear();
    down = undefined;
  }
  const wheel = (e) => {
    if (mode !== 'walk' || blocked || !walk) return;
    e.preventDefault();
    walk.height = Math.max(20, Math.min(Math.max(20, room.h - 15), walk.height - e.deltaY * 0.15));
    look();
  };
  canvas.addEventListener('pointerdown', start);
  canvas.addEventListener('pointermove', drag);
  canvas.addEventListener('pointerup', hit);
  canvas.addEventListener('pointercancel', clear);
  canvas.addEventListener('keydown', keydown);
  canvas.addEventListener('blur', clear);
  canvas.addEventListener('wheel', wheel, { passive: false });
  window.addEventListener('keyup', keyup);
  window.addEventListener('blur', clear);
  document.addEventListener('visibilitychange', clear);
  let frame,
    last = 0,
    lastTick = 0;
  function loop(now) {
    frame = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - lastTick) / 1000);
    lastTick = now;
    if (!document.hidden) stepWalk(dt);
    if (document.hidden || (!dirty && (paused || !fish.length || now - last < (fish.length > 90 ? 65 : 34)))) return;
    if (!paused) time += Math.min(0.09, (now - last) / 1000);
    last = now;
    swim();
    renderer.render(scene, camera);
    dirty = false;
  }
  frame = requestAnimationFrame(loop);
  return {
    reset,
    enterWalk: () => enterWalk(),
    jump: (p) => enterWalk(p, walk?.yaw),
    goToRack,
    moveKey,
    block: (val) => {
      blocked = val;
      if (val) clear();
      controls.enabled = !val && mode === 'overview';
    },
    refresh,
    pause: (val) => {
      paused = val;
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      canvas.removeEventListener('pointerdown', start);
      canvas.removeEventListener('pointerup', hit);
      canvas.removeEventListener('pointermove', drag);
      canvas.removeEventListener('pointercancel', clear);
      canvas.removeEventListener('keydown', keydown);
      canvas.removeEventListener('blur', clear);
      canvas.removeEventListener('wheel', wheel);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', clear);
      release(scene);
      unit.dispose();
      pickMat.dispose();
      trim.dispose();
      [dark, wood, metal, water, back, grid].forEach((m) => m.dispose());
      renderer.dispose();
    },
  };
}
