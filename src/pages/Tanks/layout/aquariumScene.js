import { indicatorColors } from '../../../utils/tankIndicators';
import { rackTop } from '../../../utils/shelves';
import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { wallSegments, extent } from '../../../utils/layout';
import {
  moveWalk,
  walkable,
  walkSpawn,
  rackViewpoint,
  flightable,
  moveFlight,
  tankViewpoint,
} from '../../../utils/walkNavigation';
import { partitions, locationName, initialPartitions } from '../../../utils/partitions';
import { fishSprite, surfaceMotionForSprite, fishSpeciesSizeScale } from './fishSprites';
import {
  displayFishCount,
  displaySizeFactor,
  displayFishDimensions,
  fishMotionVariation,
  compactLabelPlacement,
  compactStockLabel,
  swimAxis,
} from '../../../utils/layoutOccupancy';

export function mountScene(canvas, props) {
  const { plan, room } = props();
  const allowTestMascot = ['pages', 'pages-firebase'].includes(import.meta.env.MODE);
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
  const viewHeight = Math.max(room.h, ...racks.map((r) => rackTop(r, plan.tanks) + 30));
  const walkSpace = { room, racks };
  const flightSpace = {
    room,
    racks,
    radius: 8,
    tops: Object.fromEntries(racks.map((r) => [r.id, rackTop(r, plan.tanks)])),
    ceiling: viewHeight + 140,
  };
  let analog = { x: 0, y: 0 },
    speedFactor = 1,
    quality = 'balanced';
  let wallMeshes = [],
    wallsVisible = true,
    filterKeys = new Set(),
    filterActive = false;
  let mode = 'overview',
    walk,
    blocked = false,
    keys = new Set(),
    lastMap = 0;
  let down;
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
      pitch: Math.asin(Math.max(-1, Math.min(1, direction.y))),
      ...(mode === 'overview'
        ? { target: { x: controls.target.x, z: controls.target.z, height: controls.target.y } }
        : {}),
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
  const eyeHeight = () => Math.max(20, Math.min(145, viewHeight - 15));
  function enterWalk(position, yaw, pitch = 0) {
    if (blocked) return false;
    const p = position || (walk && walkable(walkSpace, walk) ? walk : walkSpawn(walkSpace));
    if (!p || !walkable(walkSpace, p)) return false;
    mode = 'walk';
    controls.enabled = false;
    clear();
    walk = {
      x: p.x,
      z: p.z,
      height: eyeHeight(),
      yaw: yaw ?? walk?.yaw ?? Math.atan2(x + w / 2 - p.x, z + d / 2 - p.z),
      pitch: position ? pitch : walk?.pitch || 0,
    };
    look();
    notify(true);
    canvas.focus({ preventScroll: true });
    return true;
  }
  function enterFly(position, yaw, pitch = 0) {
    if (blocked) return false;
    const p = position ||
      (walk && flightable(flightSpace, walk) ? walk : undefined) || {
        ...(walkSpawn({ ...walkSpace, racks: [], radius: 8 }) || { x: x + w / 2, z: z + d / 2 }),
        height: viewHeight + 55,
      };
    if (!flightable(flightSpace, p)) return false;
    mode = 'fly';
    controls.enabled = false;
    clear();
    walk = {
      ...p,
      yaw: yaw ?? walk?.yaw ?? Math.atan2(x + w / 2 - p.x, z + d / 2 - p.z),
      pitch: position ? pitch : (walk?.pitch ?? -0.75),
    };
    look();
    notify(true);
    canvas.focus({ preventScroll: true });
    return true;
  }
  function goToRack(id) {
    const rack = racks.find((r) => r.id === id),
      target = rack && rackViewpoint(walkSpace, rack);
    if (!target) return false;
    return mode === 'fly'
      ? enterFly({ ...target.position, height: eyeHeight() }, target.yaw)
      : enterWalk(target.position, target.yaw);
  }
  function goToTank(id, slot) {
    const tank = plan.tanks.find((t) => t.id === id),
      rack = tank && racks.find((r) => r.id === tank.rackId);
    if (!tank || !rack) return false;
    const live = props().live.find((t) => t.id === id),
      parts = live ? partitions(live) : initialPartitions(tank.initialCompartments);
    let offset = tank.x - rack.w / 2,
      found = parts[0];
    for (const part of parts) {
      if (part.id === slot || part.slots.includes(slot)) {
        found = part;
        break;
      }
      offset += (tank.w * part.share) / 10000;
    }
    if (!parts.some((p) => p.id === slot || p.slots.includes(slot))) offset = tank.x - rack.w / 2;
    offset += (tank.w * found.share) / 20000;
    const target = tankViewpoint(walkSpace, rack, offset);
    if (!target) return false;
    const y = rack.shelfHeights[tank.level] + tank.h / 2;
    const dist = Math.hypot(target.front.x - target.position.x, target.front.z - target.position.z);
    if (mode === 'fly')
      return enterFly({ ...target.position, height: Math.max(20, Math.min(flightSpace.ceiling, y)) }, target.yaw);
    return enterWalk(target.position, target.yaw, Math.max(-1.35, Math.min(1.35, Math.atan2(y - eyeHeight(), dist))));
  }
  function moveKey(key, on) {
    if (on && mode !== 'overview' && !blocked) keys.add(key);
    else keys.delete(key);
  }
  function stepWalk(dt) {
    if (mode === 'overview' || blocked || !walk || (!keys.size && !analog.x && !analog.y)) return;
    const forward =
      Number(keys.has('w') || keys.has('arrowup')) - Number(keys.has('s') || keys.has('arrowdown')) - analog.y;
    const side =
      Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft')) + analog.x;
    const height = Number(keys.has('e')) - Number(keys.has('q'));
    if (!forward && !side && !height) return;
    const speed = ((keys.has('shift') ? 245 : 120) * speedFactor * dt) / Math.max(1, Math.hypot(forward, side));
    const dx = (Math.sin(walk.yaw) * forward - Math.cos(walk.yaw) * side) * speed;
    const dz = (Math.cos(walk.yaw) * forward + Math.sin(walk.yaw) * side) * speed;
    const p =
      mode === 'fly'
        ? moveFlight(flightSpace, walk, dx, dz, height * 100 * speedFactor * dt)
        : { ...moveWalk(walkSpace, walk, dx, dz), height: eyeHeight() };
    if (p.x !== walk.x || p.z !== walk.z || p.height !== walk.height) {
      Object.assign(walk, p);
      look();
    }
  }
  function restore(value) {
    if (
      !value ||
      !Number.isFinite(value.x) ||
      !Number.isFinite(value.z) ||
      !Number.isFinite(value.height) ||
      !Number.isFinite(value.yaw) ||
      !Number.isFinite(value.pitch)
    )
      return false;
    if (value.mode === 'walk') return enterWalk(value, value.yaw, value.pitch);
    if (value.mode === 'fly') return enterFly(value, value.yaw, value.pitch);
    const t = value.target;
    if (value.mode !== 'overview' || !t || ![t.x, t.z, t.height].every(Number.isFinite)) return false;
    mode = 'overview';
    clear();
    controls.enabled = true;
    controls.target.set(t.x, t.height, t.z);
    camera.position.set(value.x, value.height, value.z);
    controls.update();
    dirty = true;
    notify(true);
    return true;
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
  const wallMaterial = material(0x233e50),
    doorMaterial = material(0xf38c3a);
  const trim = material(0x8bc5cd),
    dark = material(0x233e50),
    wood = material(0xba8251),
    metal = material(0xf38c3a),
    glass = new T.MeshBasicMaterial({ color: 0x9bdfe6, transparent: true, opacity: 0.065, depthWrite: false }),
    bottom = material(0x779ba9),
    back = material(0x1d5067),
    sponge = material(0x182b33),
    pipe = material(0x647f8b);
  // A single animated texture shared by every open water surface; no expensive refraction pass.
  const waveCanvas = document.createElement('canvas');
  waveCanvas.width = waveCanvas.height = 128;
  const waveCtx = waveCanvas.getContext('2d');
  waveCtx.fillStyle = 'rgba(91, 172, 194, .20)';
  waveCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 14; i++) {
    waveCtx.beginPath();
    waveCtx.strokeStyle = i % 3 === 0 ? 'rgba(220,247,255,.27)' : 'rgba(181,228,241,.11)';
    waveCtx.lineWidth = i % 3 === 0 ? 1.6 : 0.75;
    for (let j = 0; j <= 128; j += 4) {
      const y = i * 10 + Math.sin(j * 0.062 + i * 1.36) * 3;
      if (j === 0) waveCtx.moveTo(j, y);
      else waveCtx.lineTo(j, y);
    }
    waveCtx.stroke();
  }
  const waveMap = new T.CanvasTexture(waveCanvas);
  waveMap.colorSpace = T.SRGBColorSpace;
  waveMap.wrapS = waveMap.wrapT = T.RepeatWrapping;
  const water = new T.MeshBasicMaterial({ map: waveMap, transparent: true, depthWrite: false, opacity: 0.68 });
  const cylinder = new T.CylinderGeometry(0.5, 0.5, 1, 10);
  const grid = material(0x547886);
  for (const { from: a, to: b, door } of wallSegments(room)) {
    const len = Math.hypot(b.x - a.x, b.z - a.z),
      angle = Math.atan2(b.z - a.z, b.x - a.x);
    block(
      door ? doorMaterial : wallMaterial,
      (a.x + b.x) / 2,
      door ? 1 : 15,
      (a.z + b.z) / 2,
      len,
      door ? 2 : 30,
      5,
      angle,
    );
    if (door) for (const p of [a, b]) block(doorMaterial, p.x, 42, p.z, 4, 84, 4);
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
    const top = rackTop(r, plan.tanks);
    const board = r.shelfRule?.board ?? 3;
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        block(r.material === 'wood' ? wood : dark, (a * r.w) / 2, top / 2, (b * r.d) / 2, 3, top, 3, 0, base);
    for (const h of r.shelfHeights)
      block(r.shelfRule || r.material === 'wood' ? wood : metal, 0, h - board / 2, 0, r.w + 3, board, r.d + 2, 0, base);
    if (r.sump && r.shelfHeights[0] > 9)
      block(back, 0, r.shelfHeights[0] / 2, 0, r.w * 0.86, r.shelfHeights[0] - 8, r.d * 0.78, 0, base);
    for (const t of plan.tanks.filter((t) => t.rackId === r.id)) {
      const frame = base
        .clone()
        .multiply(pose(t.x + t.w / 2 - r.w / 2, r.shelfHeights[t.level] + t.h / 2, t.z + t.d / 2 - r.d / 2, t.angle));
      tanks.push({ t, frame, rack: r, base });
      block(back, 0, 0, -t.d / 2, t.w, t.h, 0.6, 0, frame);
      block(bottom, 0, -t.h / 2, 0, t.w, 0.65, t.d, 0, frame);
      // Only a thin horizontal water surface below the rim; no solid top or filled water box.
      const waterY = t.h / 2 - Math.min(4, t.h * 0.12);
      block(water, 0, waterY, 0, t.w - 0.6, 0.16, t.d - 0.6, 0, frame);
      block(glass, 0, 0, t.d / 2, t.w, t.h, 0.35, 0, frame);
      for (const a of [-1, 1]) {
        block(glass, (a * t.w) / 2, 0, 0, 0.35, t.h, t.d, 0, frame);
        for (const b of [-1, 1]) {
          block(trim, (a * t.w) / 2, 0, (b * t.d) / 2, 0.65, t.h, 0.65, 0, frame);
          block(trim, 0, (a * t.h) / 2, (b * t.d) / 2, t.w, 0.65, 0.65, 0, frame);
          block(trim, (a * t.w) / 2, (b * t.h) / 2, 0, 0.65, 0.65, t.d, 0, frame);
        }
      }
      // Centered twin sponge filter against the back wall, proportioned to each tank.
      const f = Math.min(6, t.w / 7, t.d / 5, t.h / 5);
      const fz = -t.d / 2 + f * 0.9,
        fy = -t.h / 2 + f * 1.15;
      for (const a of [-1, 1]) block(sponge, a * f * 0.72, fy, fz, f, f * 2.2, f, 0, frame);
      block(pipe, 0, fy + f * 1.45, fz, f * 0.32, f * 3.4, f * 0.32, 0, frame);
    }
  }
  for (const [mat, matrices] of batches) {
    const mesh = new T.InstancedMesh(mat === sponge || mat === pipe ? cylinder : unit, mat, matrices.length);
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
    scene.add(mesh);
    if (mat === wallMaterial || mat === doorMaterial) wallMeshes.push(mesh);
  }
  const pickMat = new T.MeshBasicMaterial({ visible: false });
  const outline = new T.LineSegments(new T.EdgesGeometry(unit), new T.LineBasicMaterial({ color: 0xffc144 }));
  outline.matrixAutoUpdate = false;
  outline.visible = false;
  scene.add(outline);
  const school = new T.Group();
  const highlights = new T.Group();
  scene.add(school, highlights);
  const highlightGeo = new T.EdgesGeometry(unit);
  const highlightMat = new T.LineBasicMaterial({ color: 0x51f3a1, depthTest: false, transparent: true, opacity: 0.9 });
  function redrawHighlights() {
    highlights.clear();
    if (filterActive)
      for (const region of targets.filter(
        (t) => !t.userData.region && filterKeys.has(t.userData.id + '|' + t.userData.slot),
      )) {
        const line = new T.LineSegments(highlightGeo, highlightMat);
        line.matrixAutoUpdate = false;
        line.matrix.copy(region.matrix);
        line.renderOrder = 12;
        highlights.add(line);
      }
    dirty = true;
  }
  const atlasTextures = new Map();
  const requestedAtlases = new Set();
  const loader = new T.TextureLoader();
  let disposed = false;
  let targets = [],
    fish = [],
    lastLive,
    lastStocks,
    lastIndicators,
    paused = false,
    dirty = true,
    time = 0;
  function release(root) {
    const mats = new Set(),
      geos = new Set();
    root.traverse((o) => {
      if (o.geometry && o.geometry !== unit && o.geometry !== cylinder) geos.add(o.geometry);
      if (o.material && o.material !== trim && o.material !== pickMat) mats.add(o.material);
      if (o.isInstancedMesh) o.dispose();
    });
    mats.forEach((m) => {
      if (m.map && ![...atlasTextures.values()].includes(m.map)) m.map.dispose();
      m.dispose();
    });
    geos.forEach((g) => g.dispose());
    root.clear();
  }
  function plate(draw, pose) {
    const height = 96,
      width = Math.min(1536, Math.max(128, Math.round((height * pose.width) / pose.height)));
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    draw(c.getContext('2d'), width, height);
    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    return new T.Mesh(
      new T.PlaneGeometry(1, 1),
      new T.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.05, depthWrite: false }),
    );
  }
  function stockPlate(rows, pose) {
    const { summary, count, lines } = compactStockLabel(rows);
    return plate((ctx, w, h) => {
      ctx.fillStyle = '#062438';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#eefaff';
      ctx.textAlign = 'left';
      ctx.font = 'bold 36px sans-serif';
      ctx.font = 'bold ' + h * 0.27 + 'px sans-serif';
      ctx.fillText(summary, 5, h * 0.38, w * 0.31 - 8);
      ctx.font = h * 0.23 + 'px sans-serif';
      ctx.fillText(count, 5, h * 0.72, w * 0.31 - 8);
      ctx.fillStyle = '#d8edf6';
      const shown = lines.length ? lines : [{ name: '—', count: '—' }];
      ctx.font = Math.min(h * 0.42, (h / (shown.length + 0.4)) * 0.78) + 'px sans-serif';
      shown.forEach((line, i) => {
        const y = (h / shown.length) * (i + 0.76);
        ctx.textAlign = 'left';
        ctx.fillText(line.name, w * 0.33, y, w * 0.48 - 6);
        ctx.textAlign = 'right';
        ctx.fillText(line.count, w - 5, y, w * 0.18 - 4);
      });
    }, pose);
  }
  function topPlate(label, indicators, pose) {
    return plate((ctx, w, h) => {
      ctx.font = 'bold ' + h * 0.65 + 'px sans-serif';
      const codeWidth = Math.min(
        w * (indicators.length ? 0.47 : 0.85),
        Math.max(w * 0.25, ctx.measureText(label).width + 12),
      );
      ctx.fillStyle = '#062438';
      ctx.fillRect(0, 0, codeWidth, h);
      ctx.fillStyle = '#eefaff';
      ctx.textAlign = 'left';
      ctx.fillText(label, 5, h * 0.75, codeWidth - 10);
      if (indicators.length) {
        const first = indicators[0],
          [bg, fg] = indicatorColors[first.color];
        ctx.font = 'bold ' + h * 0.49 + 'px sans-serif';
        const available = w - codeWidth - 5;
        const suffix = indicators.length > 1 ? ' +' + (indicators.length - 1) : '';
        const full = first.text + suffix,
          short = first.short + suffix;
        const text = ctx.measureText(full).width + 12 <= available ? full : short;
        const bw = Math.min(available, Math.max(w * 0.24, ctx.measureText(text).width + 12));
        ctx.fillStyle = bg;
        ctx.fillRect(w - bw, 0, bw, h);
        ctx.fillStyle = fg;
        ctx.textAlign = 'center';
        ctx.fillText(text, w - bw / 2, h * 0.69, bw - 8);
      }
    }, pose);
  }
  function setSelected(key) {
    const region = key && targets.find((t) => !t.userData.region && t.userData.id + '|' + t.userData.slot === key);
    outline.visible = !!region;
    if (region) {
      outline.matrix.copy(region.matrix);
      outline.matrixWorldNeedsUpdate = true;
    }
    dirty = true;
  }
  function refresh(live, stocks, indicators = props().indicators) {
    if (live === lastLive && stocks === lastStocks && indicators === lastIndicators) return;
    lastLive = live;
    lastStocks = stocks;
    lastIndicators = indicators;
    release(school);
    targets = [];
    fish = [];
    dirty = true;
    outline.visible = false;
    const tankIds = new Set(tanks.map(({ t }) => t.id));
    const occupied = new Set(
      stocks
        .filter((s) => tankIds.has(s.tankId) && (s.quantity > 0 || s.unknown))
        .map((s) => s.tankId + '|' + (s.sectionId || 'main')),
    ).size;
    const sectionBudget = Math.max(12, Math.min(30, Math.floor(1800 / Math.max(1, occupied))));
    for (const { t, frame, rack, base } of tanks) {
      const tank = live.find((r) => r.id === t.id);
      let left = -t.w / 2;
      const segments = tank ? partitions(tank) : initialPartitions(t.initialCompartments);
      for (const [partIndex, part] of segments.entries()) {
        const width = (t.w * part.share) / 10000;
        const local = frame.clone().multiply(new T.Matrix4().makeTranslation(left + width / 2, 0, 0));
        const region = new T.Mesh(unit, pickMat);
        region.matrixAutoUpdate = false;
        region.matrix.copy(local).scale(new T.Vector3(width, t.h, t.d));
        region.userData = { id: t.id, slot: part.id };
        targets.push(region);
        school.add(region);
        const rows = stocks.filter(
          (s) => s.tankId === t.id && part.slots.includes(s.sectionId || 'main') && (s.quantity || s.unknown),
        );
        const label =
          (tank
            ? locationName(tank, part.id)
            : t.code + (segments.length > 1 ? ' ' + String.fromCharCode(65 + partIndex) : '')) +
          (t.provisionalDimensions?.length ? ' *' : '');
        const states = indicators?.[t.id + '|' + part.id] || [];
        const tiles = Math.min(7, states.find((state) => state.short === 'Yumurta')?.eggTileCount ?? 0);
        for (let i = 0; i < tiles; i++) {
          const tile = new T.Mesh(unit, new T.MeshStandardMaterial({ color: 0xe1a676, roughness: 0.65 }));
          tile.matrixAutoUpdate = false;
          tile.matrix
            .copy(local)
            .multiply(new T.Matrix4().makeTranslation(width * ((i + 0.5) / tiles - 0.5), -t.h * 0.12, t.d * 0.17))
            .multiply(new T.Matrix4().makeRotationZ(0.38))
            .scale(
              new T.Vector3(Math.min((width * 0.52) / tiles, t.h * 0.24), Math.min(t.h * 0.76, width * 1.55), 1.3),
            );
          school.add(tile);
        }
        for (const upper of [false, true]) {
          const labelPose = compactLabelPlacement(rack, t, left + width / 2, width, upper);
          const tag = upper ? topPlate(label, states, labelPose) : stockPlate(rows, labelPose);
          tag.matrixAutoUpdate = false;
          tag.matrix
            .copy(base)
            .multiply(new T.Matrix4().makeTranslation(labelPose.x, labelPose.y, labelPose.z))
            .scale(new T.Vector3(labelPose.width, labelPose.height, 1));
          tag.userData = { ...region.userData, region };
          targets.push(tag);
          school.add(tag);
        }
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
        for (const s of rows.slice(0, 5)) {
          const name = s.fishTypeName || '';
          const firstSprite = fishSprite(name, s.categoryName, allowTestMascot);
          const tall = firstSprite
            ? /^(angelfish|gold|marble(?:-veil)?|albino-angel|albino-koi)$/.test(firstSprite.atlas)
            : /silver|melek|pinoy|angel/i.test(name + ' ' + (s.categoryName || ''));
          const color = tall
            ? 0xffe8ba
            : /sarı|gold/i.test(name)
              ? 0xffbd36
              : /yunus|mavi/i.test(name)
                ? 0x77afff
                : 0x95edd4;
          const sample = displayFishCount(s, rows.length, sectionBudget);
          for (let n = 0; n < sample; n++) {
            const sprite = fishSprite(name, s.categoryName, allowTestMascot, n);
            const variation = fishMotionVariation(
              t.id + '|' + part.id + '|' + (s.id || s.fishTypeId),
              n,
              surfaceMotionForSprite(sprite),
            );
            fish.push({
              local,
              width,
              h: t.h,
              d: t.d,
              tall,
              color,
              sprite,
              sizeFactor: displaySizeFactor(s) * fishSpeciesSizeScale(sprite),
              phase: variation.phase * Math.PI * 2,
              motion: variation.mode,
              speed: (Math.PI * 2) / variation.duration,
              route: variation.route,
              lane: sample > 12 ? ((n + variation.x) / sample - 0.5) * 0.72 : (variation.x - 0.5) * 0.48,
              verticalLane: (variation.y - 0.5) * 0.36,
              depthLane: (variation.z - 0.5) * 0.36,
              dense: sample > 12,
            });
          }
        }
      }
    }
    redrawHighlights();
    setSelected(props().selected);
    const groups = new Map(),
      generic = [];
    for (const f of fish) {
      const sp = f.sprite;
      if (!sp || !atlasTextures.has(sp.atlas)) {
        if (sp) loadAtlas(sp.atlas);
        generic.push(f);
        continue;
      }
      const key = sp.atlas + sp.cell;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(f);
    }
    for (const group of groups.values()) {
      const sp = group[0].sprite;
      const geo = new T.PlaneGeometry(1, 1);
      const uv = geo.attributes.uv,
        [u0, v0, u1, v1] = sp.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
      const mat = new T.MeshBasicMaterial({
        map: atlasTextures.get(sp.atlas),
        alphaTest: 0.15,
        side: T.DoubleSide,
        toneMapped: false,
      });
      const mesh = new T.InstancedMesh(geo, mat, group.length);
      mesh.frustumCulled = false;
      school.add(mesh);
      group.forEach((f, i) => {
        f.spriteMesh = mesh;
        f.index = i;
      });
    }
    if (generic.length) {
      const bodies = new T.InstancedMesh(new T.SphereGeometry(1, 10, 7), material(0xffffff), generic.length * 4);
      const fins = new T.InstancedMesh(new T.ConeGeometry(1, 1, 4), material(0xffae42), generic.length);
      bodies.frustumCulled = fins.frustumCulled = false;
      school.add(bodies, fins);
      generic.forEach((s, i) => {
        s.bodies = bodies;
        s.fins = fins;
        s.index = i;
        [s.color, 0x143343, 0x143343, s.tall ? 0x344452 : s.color].forEach((color, k) =>
          bodies.setColorAt(i * 4 + k, new T.Color(color)),
        );
      });
    }
  }
  // Load only the textures used in the current room; cache them for stock changes.
  function loadAtlas(atlas) {
    if (requestedAtlases.has(atlas)) return;
    requestedAtlases.add(atlas);
    loader.load(
      import.meta.env.BASE_URL + 'assets/fish/' + atlas + (atlas === 'fahris' ? '.png' : '.webp'),
      (texture) => {
        if (disposed) {
          texture.dispose();
          return;
        }
        texture.colorSpace = T.SRGBColorSpace;
        // No mip-map bleed across atlas cells.
        texture.generateMipmaps = false;
        texture.minFilter = T.LinearFilter;
        atlasTextures.set(atlas, texture);
        if (lastLive && lastStocks && fish.some((f) => f.sprite?.atlas === atlas)) {
          const live = lastLive,
            stocks = lastStocks;
          lastLive = undefined;
          refresh(live, stocks);
        }
      },
      undefined,
      () => {
        /* Generic fish remain available when the asset cannot load. */
      },
    );
  }
  function swim() {
    fish.forEach(
      ({
        local,
        width,
        h,
        d,
        tall,
        phase,
        motion,
        speed,
        route,
        lane,
        verticalLane,
        depthLane,
        dense,
        bodies,
        fins,
        sprite,
        spriteMesh,
        sizeFactor,
        index: i,
      }) => {
        const t = time * speed + phase,
          size = Math.min(6 * sizeFactor, width * 0.135, h * 0.205, d * 0.25),
          swimX = width * (dense ? Math.min(0.15, 0.43 - Math.abs(lane)) : 0.18 + route * 0.15),
          swimY = h * (dense ? 0.05 : 0.14),
          swimZ = d * (dense ? 0.12 : 0.19);
        const position = (halfW, halfH, centerY = 0) => [
          swimAxis(lane * width, swimX, Math.sin(t), width, halfW),
          swimAxis(verticalLane * h + centerY, swimY, Math.sin(t * 1.75 + phase), h, halfH),
          swimAxis(depthLane * d, swimZ, Math.cos(t), d, halfW),
        ];
        if (spriteMesh) {
          const { width: maxW, height: maxH } = displayFishDimensions(sizeFactor, sprite.aspect, width, h, d);
          let yaw = Math.atan2(-Math.sin(t) * swimZ, -Math.cos(t) * swimX);
          let at = position(maxW / 2, maxH / 2, -h * 0.035);
          if (motion === 'bottom') {
            at = [
              swimAxis(lane * width, swimX * 0.7, Math.sin(t), width, maxW / 2),
              -h / 2 + maxH / 2 + 1,
              swimAxis(depthLane * d, swimZ * 0.4, Math.cos(t), d, maxW / 2),
            ];
          } else if (motion === 'glass') {
            at = [
              swimAxis(lane * width, swimX * 0.14, Math.sin(t), width, maxW / 2),
              swimAxis(verticalLane * h, h * 0.28, Math.cos(t), h, maxH / 2),
              d / 2 - 0.65,
            ];
            yaw = 0;
          }
          const world = local
            .clone()
            .multiply(new T.Matrix4().makeTranslation(...at))
            .multiply(new T.Matrix4().makeRotationY(yaw + (motion === 'glass' ? 0 : Math.sin(t * 6) * 0.07)))
            .scale(new T.Vector3(maxW, maxH, 1));
          spriteMesh.setMatrixAt(i, world);
          spriteMesh.instanceMatrix.needsUpdate = true;
          return;
        }
        const a = Math.atan2(-0.24 * Math.sin(t), Math.cos(t));
        const world = local
          .clone()
          .multiply(new T.Matrix4().makeTranslation(...position(size * 1.7, size * 1.2)))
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
      },
    );
  }
  function reset() {
    mode = 'overview';
    clear();
    if (document.pointerLockElement === canvas) document.exitPointerLock?.();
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
  function start(e) {
    if (blocked || down || (mode === 'overview' && !e.isPrimary) || e.button !== 0) return;
    down = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, dragged: false };
    if (mode !== 'overview') {
      canvas.setPointerCapture?.(e.pointerId);
      canvas.focus({ preventScroll: true });
    }
  }
  function drag(e) {
    if (
      !down ||
      down.pointerId !== e.pointerId ||
      mode === 'overview' ||
      blocked ||
      !walk ||
      document.pointerLockElement === canvas
    )
      return;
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
    if (previous?.pointerId !== e.pointerId) return;
    down = undefined;
    if (blocked || !previous || previous.dragged || Math.hypot(e.clientX - previous.x, e.clientY - previous.y) > 5)
      return;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(
      document.pointerLockElement === canvas
        ? new T.Vector2(0, 0)
        : new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2),
      camera,
    );
    const picked = ray.intersectObjects(targets, false)[0]?.object;
    if (!picked) return;
    outline.visible = true;
    outline.matrix.copy((picked.userData.region || picked).matrix);
    outline.matrixWorldNeedsUpdate = true;
    dirty = true;
    if (document.pointerLockElement === canvas) document.exitPointerLock?.();
    props().select(picked.userData.id, picked.userData.slot);
  }
  const keyset = new Set(['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift']);
  function keydown(e) {
    const k = e.key.toLowerCase();
    if (mode === 'overview' || blocked || e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === 'escape') {
      e.preventDefault();
      e.stopPropagation();
      clear();
      if (document.pointerLockElement === canvas) document.exitPointerLock?.();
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
    analog = { x: 0, y: 0 };
    down = undefined;
  }
  const wheel = (e) => {
    if (mode === 'overview' || blocked || !walk) return;
    e.preventDefault();
    if (mode === 'fly') {
      Object.assign(walk, moveFlight(flightSpace, walk, 0, 0, -e.deltaY * 0.15));
      look();
    }
  };
  function mouseLook(e) {
    if (document.pointerLockElement !== canvas || blocked || mode === 'overview' || !walk) return;
    walk.yaw -= e.movementX * 0.0035;
    walk.pitch = Math.max(-1.35, Math.min(1.35, walk.pitch - e.movementY * 0.0035));
    look();
  }
  document.addEventListener('mousemove', mouseLook);
  document.addEventListener('pointerlockchange', clear);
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
    if (
      document.hidden ||
      (!dirty &&
        (paused ||
          !fish.length ||
          now - last < (quality === 'low' ? 80 : quality === 'high' ? 25 : fish.length > 90 ? 65 : 34)))
    )
      return;
    if (!paused) time += Math.min(0.09, (now - last) / 1000);
    last = now;
    waveMap.offset.set(time * 0.012, time * 0.008);
    swim();
    renderer.render(scene, camera);
    dirty = false;
  }
  frame = requestAnimationFrame(loop);
  return {
    reset,
    enterWalk: () => enterWalk(),
    enterFly: () => enterFly(),
    restore,
    jump: (p) =>
      mode === 'fly' ? enterFly({ ...p, height: walk?.height || viewHeight + 55 }, walk?.yaw) : enterWalk(p, walk?.yaw),
    goToRack,
    goToTank,
    moveKey,
    moveAnalog: (x, y) => {
      analog =
        blocked || mode === 'overview'
          ? { x: 0, y: 0 }
          : { x: Math.max(-1, Math.min(1, x || 0)), y: Math.max(-1, Math.min(1, y || 0)) };
    },
    setSpeed: (value) => {
      speedFactor = Math.max(0.4, Math.min(2, value || 1));
    },
    setQuality: (value) => {
      quality = value;
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, value === 'low' ? 0.8 : value === 'high' ? 1.8 : 1.3));
      resize();
    },
    setWalls: (value) => {
      wallsVisible = value;
      for (const mesh of wallMeshes) mesh.visible = wallsVisible;
      dirty = true;
    },
    setFilter: (keys, enabled) => {
      filterKeys = new Set(keys);
      filterActive = enabled;
      redrawHighlights();
    },
    setSelected,
    lockMouse: () => {
      if (blocked || mode === 'overview' || !canvas.requestPointerLock) return false;
      canvas.focus({ preventScroll: true });
      try {
        const result = canvas.requestPointerLock();
        result?.catch?.(() => {});
        return true;
      } catch {
        return false;
      }
    },
    unlockMouse: () => {
      if (document.pointerLockElement === canvas) document.exitPointerLock?.();
    },

    block: (val) => {
      blocked = val;
      if (val) {
        clear();
        if (document.pointerLockElement === canvas) document.exitPointerLock?.();
      }
      controls.enabled = !val && mode === 'overview';
    },
    refresh,
    pause: (val) => {
      paused = val;
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      if (document.pointerLockElement === canvas) document.exitPointerLock?.();
      document.removeEventListener('mousemove', mouseLook);
      document.removeEventListener('pointerlockchange', clear);
      highlights.clear();
      highlightGeo.dispose();
      highlightMat.dispose();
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
      cylinder.dispose();
      atlasTextures.forEach((texture) => texture.dispose());
      atlasTextures.clear();
      pickMat.dispose();
      trim.dispose();
      [dark, wood, metal, wallMaterial, doorMaterial, water, glass, bottom, back, grid, sponge, pipe].forEach((m) =>
        m.dispose(),
      );
      renderer.dispose();
    },
  };
}
