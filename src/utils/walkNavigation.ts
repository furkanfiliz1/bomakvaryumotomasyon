import type { Point, Rack, Room } from '../types/layout';
import { edge, extent } from './layout';

export const WALK_RADIUS = 15;
export type WalkSpace = { room: Room; racks: Rack[]; radius?: number };
function segmentDistance(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x,
    dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz);
}
export function rackPoint(r: Rack, x: number, z: number): Point {
  const a = (r.angle * Math.PI) / 180;
  return { x: r.x + x * Math.cos(a) - z * Math.sin(a), z: r.z + x * Math.sin(a) + z * Math.cos(a) };
}
export function walkable(space: WalkSpace, p: Point) {
  const radius = space.radius ?? WALK_RADIUS,
    pts = space.room.outline;
  if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) return false;
  let inside = false;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i],
      b = pts[(i + 1) % pts.length];
    if (segmentDistance(p, a, b) < radius + 2) return false;
    if (a.z > p.z !== b.z > p.z && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  if (!inside) return false;
  return !space.racks.some((r) => {
    const a = (r.angle * Math.PI) / 180,
      dx = p.x - r.x,
      dz = p.z - r.z;
    const x = dx * Math.cos(a) + dz * Math.sin(a),
      z = -dx * Math.sin(a) + dz * Math.cos(a);
    return Math.hypot(Math.max(0, Math.abs(x) - r.w / 2 - 2), Math.max(0, Math.abs(z) - r.d / 2 - 2)) < radius;
  });
}
export function moveWalk(space: WalkSpace, start: Point, dx: number, dz: number): Point {
  let p = { ...start };
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / Math.max(2, (space.radius ?? WALK_RADIUS) / 2)));
  for (let i = 0; i < steps; i++) {
    const next = { x: p.x + dx / steps, z: p.z + dz / steps };
    if (walkable(space, next)) p = next;
    else {
      const x = { x: next.x, z: p.z };
      if (walkable(space, x)) p = x;
      const z = { x: p.x, z: next.z };
      if (walkable(space, z)) p = z;
    }
  }
  return p;
}
export function walkSpawn(space: WalkSpace, preferred?: Point): Point | undefined {
  if (preferred && walkable(space, preferred)) return preferred;
  const { room } = space,
    b = extent(room.outline),
    center = { x: b.x + b.w / 2, z: b.z + b.d / 2 };
  // Start just inside a door if one exists.
  for (const door of room.doors) {
    const e = edge(room.outline, door.edge),
      p = e.at(door.start + door.width / 2);
    for (const side of [1, -1]) {
      const gap = (space.radius ?? WALK_RADIUS) + 12;
      const q = {
        x: p.x + ((side * (e.a.z - e.b.z)) / e.length) * gap,
        z: p.z + ((side * (e.b.x - e.a.x)) / e.length) * gap,
      };
      if (walkable(space, q)) return q;
    }
  }
  if (walkable(space, center)) return center;
  let best: Point | undefined,
    distance = Infinity;
  const step = Math.max(10, Math.max(b.w, b.d) / 85);
  for (let z = b.z + step / 2; z < b.z + b.d; z += step)
    for (let x = b.x + step / 2; x < b.x + b.w; x += step) {
      const p = { x, z },
        d = Math.hypot(x - center.x, z - center.z);
      if (d < distance && walkable(space, p)) {
        best = p;
        distance = d;
      }
    }
  return best;
}
export function rackViewpoint(space: WalkSpace, r: Rack): { position: Point; yaw: number } | undefined {
  const radius = space.radius ?? WALK_RADIUS;
  for (const distance of [65, 45, 30, radius + 4]) {
    for (const offset of [0, r.w / 4, -r.w / 4, r.w * 0.42, -r.w * 0.42]) {
      const position = rackPoint(r, offset, r.d / 2 + distance);
      if (!walkable(space, position)) continue;
      const close = rackPoint(r, offset, r.d / 2 + radius + 4);
      const arrived = moveWalk(space, position, close.x - position.x, close.z - position.z);
      if (Math.hypot(arrived.x - close.x, arrived.z - close.z) > 1) continue;
      const front = rackPoint(r, offset, r.d / 2);
      return { position, yaw: Math.atan2(front.x - position.x, front.z - position.z) };
    }
  }
}

export type FlightPosition = Point & { height: number };
export type FlightSpace = WalkSpace & { tops: Record<string, number>; ceiling: number };
export function flightable(space: FlightSpace, p: FlightPosition) {
  const radius = space.radius ?? 8;
  if (!Number.isFinite(p.height) || p.height < radius + 7 || p.height > space.ceiling) return false;
  return walkable(
    { ...space, radius, racks: space.racks.filter((r) => p.height < (space.tops[r.id] ?? space.ceiling) + radius) },
    p,
  );
}
export function moveFlight(
  space: FlightSpace,
  start: FlightPosition,
  dx: number,
  dz: number,
  dy: number,
): FlightPosition {
  let p = { ...start };
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz, dy) / 4));
  for (let i = 0; i < steps; i++) {
    const h = Math.max((space.radius ?? 8) + 7, Math.min(space.ceiling, p.height + dy / steps));
    const next = { x: p.x + dx / steps, z: p.z + dz / steps, height: h };
    if (flightable(space, next)) p = next;
    else {
      for (const q of [{ height: h }, { x: next.x }, { z: next.z }])
        if (flightable(space, { ...p, ...q })) p = { ...p, ...q };
    }
  }
  return p;
}
export function joystickVector(dx: number, dy: number, radius: number) {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || !Number.isFinite(radius) || radius <= 0) return { x: 0, y: 0 };
  const length = Math.hypot(dx, dy);
  if (length < radius * 0.1) return { x: 0, y: 0 };
  const scale = Math.min(1, radius / length) / radius;
  return { x: dx * scale, y: dy * scale };
}

export function tankViewpoint(space: WalkSpace, r: Rack, offset: number) {
  const radius = space.radius ?? WALK_RADIUS;
  const front = rackPoint(r, offset, r.d / 2);
  for (const distance of [65, 45, 30, radius + 4])
    for (const shift of [0, -20, 20, -45, 45]) {
      const lateral = Math.max(-r.w / 2, Math.min(r.w / 2, offset + shift));
      const position = rackPoint(r, lateral, r.d / 2 + distance);
      if (walkable(space, position))
        return { position, yaw: Math.atan2(front.x - position.x, front.z - position.z), front };
    }
  const fallback = rackViewpoint(space, r);
  return (
    fallback && { ...fallback, yaw: Math.atan2(front.x - fallback.position.x, front.z - fallback.position.z), front }
  );
}
