import { indicatorColors, TankIndicators } from '../../../utils/tankIndicators';
import {
  displayGroup,
  compactStockLabel,
  displayFishCount,
  displaySizeFactor,
  displayFishDimensions,
  fishMotionVariation,
  rackOccupancy,
} from '../../../utils/layoutOccupancy';
import { fishSprite, standaloneFishAtlas, surfaceMotionForSprite, fishSpeciesSizeScale } from './fishSprites';
import { rackTop } from '../../../utils/shelves';
import { useEffect, useId, useRef, useState, PointerEvent, CSSProperties } from 'react';
import type { Plan, Point, Room, Rack, Placement, Floor } from '../../../types/layout';
import { extent, local, wallSegments, rackRemainingWidth } from '../../../utils/layout';
import { partitions, locationName, initialPartitions } from '../../../utils/partitions';
import type { Tank, TankStock } from '../../../types/tank';

export type View = 'floor' | 'plan' | 'front' | 'three';
export type Focus = { floor?: Floor; room?: Room; rack?: Rack; tank?: Placement };
type Props = Focus & {
  plan: Plan;
  view: View;
  readOnly?: boolean;
  initialViewport?: CanvasViewport;
  rememberViewport?: (value: CanvasViewport) => void;
  assetBase?: string;
  allowTestMascot?: boolean;
  live: Tank[];
  stocks: TankStock[];
  indicators?: TankIndicators;
  rackLabels?: Record<string, string>;
  drawing?: 'floor' | 'room';
  selectedPoint: number;
  onCornerSelect: (index: number) => void;
  onSelect: (id: string, enter: boolean, slot?: string) => void;
  onAddTank: (level: number) => void;
  change: (next: Plan) => void;
  rotate: () => void;
  draft: (p: Plan) => void;
  insert: (p: Point) => void;
};
const path = (pts: Point[]) => pts.map((p) => p.x + ',' + p.z).join(' ');
const transform = (o: Room | Rack) => 'translate(' + o.x + ' ' + o.z + ') rotate(' + o.angle + ')';
const colors = {
  room: '#f6fcff',
  pool: '#98d8ec',
  stairs: '#f3e6cc',
  storage: '#f9dfb8',
  void: '#dce4ec',
  corridor: '#edf1f6',
};
function Walls({ area, edit = false }: { area: Room; edit?: boolean }) {
  return (
    <>
      {wallSegments(area).map((l, i) => (
        <line
          key={i}
          x1={l.from.x}
          y1={l.from.z}
          x2={l.to.x}
          y2={l.to.z}
          stroke={l.door ? '#ff902c' : '#46677c'}
          strokeWidth={l.door ? 5 : 2}
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {edit &&
        area.outline.map((a, i) => {
          const b = area.outline[(i + 1) % area.outline.length];
          return (
            <g key={i} transform={'translate(' + (a.x + b.x) / 2 + ' ' + (a.z + b.z) / 2 + ')'}>
              <circle r="11" fill="#153d59" />
              <text y="4" fontSize="12" fill="white">
                {i + 1}
              </text>
            </g>
          );
        })}
    </>
  );
}
type Box = Point & { w: number; d: number };
export type CanvasViewport = { camera?: Box; neighbor: boolean };
type Drag = {
  at: Point;
  id: string;
  slot?: string;
  idx?: number;
  box: Box;
  inverse: DOMMatrix;
  source: Plan;
  changed: boolean;
  pan: boolean;
};
export default function PlanCanvas({
  plan,
  view,
  readOnly = false,
  initialViewport,
  rememberViewport,
  assetBase = '/',
  allowTestMascot = false,
  floor,
  room,
  rack,
  tank,
  live,
  stocks,
  indicators,
  rackLabels,
  drawing,
  selectedPoint,
  onCornerSelect,
  onSelect,
  onAddTank,
  change,
  rotate,
  draft,
  insert,
}: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const clipPrefix = 'aq-swim-' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
  useEffect(() => {
    const node = svg.current;
    const stop = (e: WheelEvent) => e.preventDefault();
    node?.addEventListener('wheel', stop, { passive: false });
    return () => node?.removeEventListener('wheel', stop);
  }, []);
  const [preview, setPreview] = useState<Plan>(),
    [camera, changeCamera] = useState<Box | undefined>(() => initialViewport?.camera),
    [pan, setPan] = useState(false),
    [neighbor, setNeighbor] = useState(() => initialViewport?.neighbor ?? true);
  function setCamera(value: Box | undefined) {
    changeCamera(value);
    rememberViewport?.({ camera: value, neighbor });
  }
  const [swimming, setSwimming] = useState(true);
  const latest = useRef<Plan>(),
    gesture = useRef<Drag>(),
    last = useRef({ id: '', time: 0 });
  const model = preview || plan,
    rooms = model.rooms.filter((r) => r.floorId === floor?.id);
  const fl = model.floors.find((f) => f.id === floor?.id);
  const rm = rooms.find((r) => r.id === room?.id);
  // In fish mode the room context is not a navigation barrier: every visible room has selectable sets.
  const neighborRooms = readOnly && neighbor && !drawing ? rooms.filter((r) => r.id !== rm?.id) : [];
  const sets = [
    ...neighborRooms.flatMap((r) => model.racks.filter((k) => k.roomId === r.id)),
    ...model.racks.filter((r) => r.roomId === room?.id),
  ];
  const liveById = new Map(live.map((t) => [t.id, t]));
  const roomTransform = (r: Room) =>
    rm && r.id !== rm.id ? 'rotate(' + -rm.angle + ') translate(' + -rm.x + ' ' + -rm.z + ') ' + transform(r) : '';
  const tanks = model.tanks.filter((t) => t.rackId === rack?.id);
  const front = view === 'front' && rack;
  const outlines = rooms.flatMap((r) => r.outline.map((p) => local(p, r)));
  const coords = front
    ? [
        { x: 0, z: 0 },
        { x: rack.w + 30, z: -Math.max(100, rackTop(rack, plan.tanks)) },
        ...tanks.flatMap((t) => [
          { x: t.x, z: 0 },
          { x: t.x + t.w, z: -rack.shelfHeights[t.level] - t.h },
        ]),
      ]
    : view === 'floor'
      ? [...(fl?.outline || []), ...outlines]
      : rm
        ? [...rm.outline, ...(neighbor ? outlines.map((p) => local(p, rm, true)) : [])]
        : [];
  const b = extent(coords),
    gap = Math.max(b.w, b.d) * 0.09 + 8,
    box = camera || { x: b.x - gap, z: b.z - gap, w: b.w + 2 * gap, d: b.d + 2 * gap };
  const scale = Math.max(box.w / 690, box.d / 515);
  const active = view === 'floor' ? fl : rm;
  const position = (x: number, y: number) => {
    const p = new DOMPoint(x, y).matrixTransform(svg.current!.getScreenCTM()!.inverse());
    return { x: p.x, z: p.y };
  };
  const lastZoomPoint = useRef<Point>();
  function zoom(f: number, at = lastZoomPoint.current || { x: box.x + box.w / 2, z: box.z + box.d / 2 }) {
    if (box.w * f < 30 || box.w * f > 80000) return;
    setCamera({ x: at.x + (box.x - at.x) * f, z: at.z + (box.z - at.z) * f, w: box.w * f, d: box.d * f });
  }
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ box: Box; center: Point; distance: number; inverse: DOMMatrix }>();

  function touchPair() {
    const [a, b] = touches.current.values();
    return (
      a &&
      b && {
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
        distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      }
    );
  }
  function down(e: PointerEvent<SVGSVGElement>) {
    if (e.pointerType === 'touch') {
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const pair = touchPair();
      if (pair) {
        svg.current!.setPointerCapture(e.pointerId);
        if (!pinch.current) {
          pinch.current = {
            box,
            center: position(pair.x, pair.y),
            distance: pair.distance,
            inverse: svg.current!.getScreenCTM()!.inverse(),
          };
          gesture.current = undefined;
          latest.current = undefined;
          last.current = { id: '', time: 0 };
          setPreview(undefined);
        }
        return;
      }
    }
    if (e.button > 1) return;
    const node = (e.target as Element).closest<SVGElement>('[data-object],[data-corner],[data-turn],[data-add-shelf]');
    if (node?.dataset.addShelf !== undefined && !readOnly) {
      onAddTank(Number(node.dataset.addShelf));
      return;
    }
    if (node?.dataset.turn && !readOnly) {
      rotate();
      return;
    }
    const index = node?.dataset.corner;
    const id = node?.dataset.object || '';
    const at = position(e.clientX, e.clientY);
    if (drawing && index !== undefined && !pan && e.button === 0) onCornerSelect(Number(index));
    if (drawing && index === undefined && !pan && e.button === 0) {
      insert({ x: Math.round(at.x), z: Math.round(at.z) });
      return;
    }
    latest.current = undefined;
    gesture.current = {
      at,
      id,
      slot: node?.dataset.slot,
      idx: index === undefined ? undefined : Number(index),
      box,
      inverse: svg.current!.getScreenCTM()!.inverse(),
      source: plan,
      changed: false,
      pan: readOnly || pan || e.button === 1 || (!id && index === undefined),
    };
    svg.current!.setPointerCapture(e.pointerId);
    svg.current!.focus({ preventScroll: true });
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    if (touches.current.has(e.pointerId)) {
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const start = pinch.current;
      const pair = touchPair();
      if (start && pair) {
        const factor = Math.max(30 / start.box.w, Math.min(80000 / start.box.w, start.distance / pair.distance));
        const now = new DOMPoint(pair.x, pair.y).matrixTransform(start.inverse);
        setCamera({
          x: start.center.x + (start.box.x - now.x) * factor,
          z: start.center.z + (start.box.z - now.y) * factor,
          w: start.box.w * factor,
          d: start.box.d * factor,
        });
        return;
      }
    }
    const g = gesture.current;
    if (!g) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(g.inverse),
      dx = Math.round(p.x - g.at.x),
      dz = Math.round(p.y - g.at.z);
    if (!g.changed && Math.hypot(dx, dz) < 2 * scale) return;
    g.changed = true;
    if (g.pan) {
      setCamera({ ...g.box, x: g.box.x - dx, z: g.box.z - dz });
      return;
    }
    setCamera(g.box);
    const next = structuredClone(g.source);
    if (g.idx !== undefined) {
      const item = (drawing === 'floor' ? next.floors : next.rooms).find((r) => r.id === active?.id);
      if (item) {
        item.outline[g.idx].x += dx;
        item.outline[g.idx].z += dz;
      }
    } else {
      const item = [...next.rooms, ...next.racks, ...next.tanks].find((r) => r.id === g.id);
      if (item) {
        item.x += dx;
        if (view !== 'front') item.z += dz;
      }
    }
    latest.current = next;
    setPreview(next);
  }
  function up(e: PointerEvent<SVGSVGElement>) {
    if (touches.current.delete(e.pointerId) && pinch.current) {
      if (!touches.current.size) pinch.current = undefined;
      return;
    }
    const g = gesture.current;
    gesture.current = undefined;
    setPreview(undefined);
    const next = latest.current;
    latest.current = undefined;
    if (!g || (g.pan && (!readOnly || g.changed)) || e.type === 'pointercancel') return;
    if (g.changed && next) {
      if (drawing) draft(next);
      else {
        change(next);
        if (g.id) onSelect(g.id, false, g.slot);
      }
      return;
    }
    if (g.id) {
      lastZoomPoint.current = g.at;
      const now = performance.now(),
        key = g.id + '|' + (g.slot || ''),
        enter = last.current.id === key && now - last.current.time < 420;
      last.current = { id: key, time: now };
      onSelect(g.id, enter, g.slot);
    }
  }
  return (
    <div className="aq-board">
      <svg
        ref={svg}
        role="application"
        aria-label="Yerleşim çizimi"
        tabIndex={0}
        viewBox={[box.x, box.z, box.w, box.d].join(' ')}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onWheel={(e) => {
          zoom(e.deltaY > 0 ? 1.18 : 1 / 1.18, position(e.clientX, e.clientY));
        }}
        style={{ cursor: pan ? 'grab' : drawing ? 'crosshair' : 'default' }}
        textAnchor="middle"
      >
        <defs>
          <pattern id="aq-grid" patternUnits="userSpaceOnUse" width={scale > 1 ? 50 : 10} height={scale > 1 ? 50 : 10}>
            <path d="M0 60V0H60" fill="none" stroke="#d1e1ec" strokeWidth={scale} />
          </pattern>
          <linearGradient id="aq-water" x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#376b7c" />
            <stop offset=".3" stopColor="#205367" />
            <stop offset="1" stopColor="#17394b" />
          </linearGradient>
          <linearGradient id="aq-front-bg" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#0c2337" />
            <stop offset="1" stopColor="#24475a" />
          </linearGradient>
        </defs>
        <rect
          x="-60000"
          y="-60000"
          width="120000"
          height="120000"
          fill={view === 'front' ? 'url(#aq-front-bg)' : 'url(#aq-grid)'}
        />
        {view === 'floor' && (
          <polygon
            points={path(fl?.outline || [])}
            fill="#d7e8f4"
            fillOpacity=".56"
            stroke="#85a6bc"
            strokeDasharray="10 5"
            strokeWidth={2 * scale}
          />
        )}
        {view === 'floor' &&
          rooms.map((r) => {
            const bounds = extent(r.outline),
              mid = bounds.x + bounds.w / 2;
            return (
              <g key={r.id} data-object={r.id} transform={transform(r)} cursor="move">
                <polygon points={path(r.outline)} fill={room?.id === r.id ? '#fff0da' : colors[r.kind]} />
                <Walls area={r} />
                {model.racks
                  .filter((k) => k.roomId === r.id)
                  .map((k) => (
                    <rect
                      key={k.id}
                      transform={transform(k)}
                      x={-k.w / 2}
                      y={-k.d / 2}
                      width={k.w}
                      height={k.d}
                      rx="3"
                      fill="#76b4c7"
                      stroke="#487993"
                    />
                  ))}
                <text
                  x={mid}
                  y={bounds.z + bounds.d / 2}
                  fill="#153951"
                  fontSize={15 * scale}
                  fontWeight="700"
                  paintOrder="stroke"
                  stroke="white"
                  strokeWidth={3 * scale}
                >
                  {r.name}
                </text>
              </g>
            );
          })}
        {view === 'plan' && rm && (
          <>
            {neighbor &&
              rooms
                .filter((r) => r.id !== rm.id)
                .map((r) => (
                  <g
                    key={r.id}
                    opacity=".45"
                    transform={roomTransform(r)}
                    data-object={readOnly && !drawing ? r.id : undefined}
                    pointerEvents={readOnly && !drawing ? 'auto' : 'none'}
                    cursor={readOnly && !drawing ? 'pointer' : undefined}
                  >
                    <polygon points={path(r.outline)} fill={colors[r.kind]} />
                    <Walls area={r} />
                    <text
                      x={extent(r.outline).x + extent(r.outline).w / 2}
                      y={extent(r.outline).z + extent(r.outline).d / 2}
                      fontSize={14 * scale}
                    >
                      {r.name}
                    </text>
                  </g>
                ))}
            <polygon points={path(rm.outline)} fill="#fff" fillOpacity=".73" />
            {drawing === 'room' ? (
              <polygon points={path(rm.outline)} fill="none" stroke="#087ea8" strokeWidth={2 * scale} />
            ) : (
              <Walls area={rm} edit={!readOnly} />
            )}
            {sets.map((r) => {
              const owner = rooms.find((q) => q.id === r.roomId) || rm;
              const visible = model.tanks
                .filter((p) => p.rackId === r.id)
                .flatMap((p) => {
                  const t = liveById.get(p.id);
                  return t ? [t] : [];
                });
              const rackTransform = [roomTransform(owner), transform(r)].filter(Boolean).join(' ');
              const textAngle = (((r.angle + owner.angle - rm.angle) % 360) + 360) % 360;
              const summary = rackOccupancy(visible, stocks);
              const details = [
                summary.pairs ? summary.pairs + ' çift' : '',
                summary.brood ? summary.brood + ' dam.' : '',
              ]
                .filter(Boolean)
                .join(' · ');
              const occupancy = summary.total ? summary.occupied + '/' + summary.total + ' dolu' : 'Taslak';
              const displayName = rackLabels?.[r.id] || r.name;
              const widest = Math.max(displayName.length * 1.2, occupancy.length, details.length, 1);
              const size = Math.min(12 * scale, r.d / (details ? 5.1 : 4.2), r.w / (widest * 0.65 + 2));
              const arrowX = -r.w / 2 + Math.min(10, r.w * 0.13);
              const arrowWidth = Math.min(8, r.w * 0.08);
              return (
                <g key={r.id} data-object={r.id} transform={rackTransform} cursor={readOnly ? 'pointer' : 'move'}>
                  <rect
                    x={-r.w / 2}
                    y={-r.d / 2}
                    width={r.w}
                    height={r.d}
                    rx={3}
                    strokeWidth={2 * scale}
                    stroke={rack?.id === r.id ? '#e18126' : '#137fa3'}
                    fill={rack?.id === r.id ? '#ffebca' : '#e3edf2'}
                  />
                  <path
                    d={`M ${arrowX - arrowWidth / 2} ${r.d / 2 - Math.min(4, r.d * 0.1)} h ${arrowWidth} l ${-arrowWidth / 2} ${Math.min(4, r.d * 0.1)} z`}
                    fill="#08637a"
                    pointerEvents="none"
                  >
                    <title>Koridora bakan ön yüz</title>
                  </path>
                  <text
                    transform={textAngle === 180 ? 'rotate(180)' : undefined}
                    y={size * (details ? -0.85 : -0.275)}
                    fontWeight="700"
                    fill="#224962"
                    fontSize={size * 1.25}
                  >
                    {displayName}
                  </text>
                  <text
                    transform={textAngle === 180 ? 'rotate(180)' : undefined}
                    y={size * (details ? 0.3 : 0.875)}
                    fontSize={size}
                    fill="#164554"
                  >
                    {occupancy}
                  </text>
                  {details && (
                    <text
                      transform={textAngle === 180 ? 'rotate(180)' : undefined}
                      y={size * 1.45}
                      fontSize={size * 0.85}
                      fill="#144d48"
                    >
                      {details}
                    </text>
                  )}
                  {summary.total > 0 && (
                    <g
                      data-occupancy={summary.occupied + '/' + summary.total}
                      pointerEvents="none"
                      transform={textAngle === 180 ? 'rotate(180)' : undefined}
                    >
                      {summary.total <= 24 ? (
                        Array.from({ length: summary.total }, (_, i) => {
                          const segment = (r.w * 0.72) / summary.total,
                            gap = Math.min(segment * 0.15, 1.1);
                          return (
                            <rect
                              key={i}
                              data-occupancy-segment={i < summary.occupied ? 'full' : 'empty'}
                              x={-r.w * 0.29 + i * segment}
                              y={r.d * 0.35}
                              width={segment - gap}
                              height={r.d * 0.085}
                              rx={Math.min(0.8, r.d * 0.025)}
                              fill={i < summary.occupied ? '#278f68' : '#b9c9d0'}
                            />
                          );
                        })
                      ) : (
                        <>
                          <rect
                            x={-r.w * 0.29}
                            y={r.d * 0.35}
                            width={r.w * 0.72}
                            height={r.d * 0.085}
                            fill="#b9c9d0"
                            rx=".7"
                          />
                          <rect
                            x={-r.w * 0.29}
                            y={r.d * 0.35}
                            width={(r.w * 0.72 * summary.occupied) / summary.total}
                            height={r.d * 0.085}
                            fill="#278f68"
                            rx=".7"
                          />
                        </>
                      )}
                    </g>
                  )}
                  <title>
                    {displayName}
                    {displayName !== r.name ? ' · Fiziksel set: ' + r.name : ''} · {summary.occupied}/{summary.total}{' '}
                    dolu alan · {summary.pairs} çift · {summary.brood} damızlık grubu
                  </title>
                </g>
              );
            })}
            {rack && !drawing && !readOnly && (
              <g
                data-turn="yes"
                cursor="pointer"
                transform={'translate(' + (rack.x + rack.w / 2 + 18 * scale) + ' ' + (rack.z - rack.d / 2) + ')'}
              >
                <circle r={16 * scale} fill="#fff" stroke="#e28a2d" strokeWidth={1.5 * scale} />
                <text y={7 * scale} fontSize={22 * scale} fill="#c56414">
                  ↻
                </text>
              </g>
            )}
          </>
        )}
        {front && (
          <g>
            {[0, rack.w].map((x) => (
              <rect
                key={x}
                x={x - 1.8}
                y={-rackTop(rack, plan.tanks)}
                height={rackTop(rack, plan.tanks)}
                width="3.6"
                fill="#284966"
              />
            ))}
            {rack.shelfHeights.map((h, i) => (
              <rect
                key={i}
                x="0"
                y={-h}
                width={rack.w}
                height={rack.shelfRule?.board ?? 3}
                fill={rack.shelfRule || rack.material === 'wood' ? '#a3703a' : '#eb8733'}
              />
            ))}
            {rack.sump && (
              <g>
                <rect
                  x="6"
                  y={-rack.shelfHeights[0] + 7}
                  width={Math.max(1, rack.w - 12)}
                  height={Math.max(1, rack.shelfHeights[0] - 10)}
                  fill="#84bfcf"
                />
                <text y={-rack.shelfHeights[0] / 2 + 4} fontSize="7" fill="#19455e">
                  SUMP
                </text>
              </g>
            )}
            {rack.shelfHeights.map((h, i) => {
              const free = rackRemainingWidth(model, rack, i) >= 1;
              return (
                <g key={'shelf-add-' + i} transform={`translate(${rack.w + 18 * scale} ${-h - 12 * scale})`}>
                  <text y={-12 * scale} fontSize={10 * scale} fill="#c1dbe5">
                    {i + 1}. raf
                  </text>
                  {free && !readOnly && (
                    <g
                      data-add-shelf={i}
                      role="button"
                      tabIndex={0}
                      aria-label={`${i + 1}. rafa akvaryum ekle (çizim)`}
                      cursor="pointer"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onAddTank(i);
                        }
                      }}
                    >
                      <circle r={10 * scale} fill="white" stroke="#087ea8" strokeWidth={1.5 * scale} />
                      <text y={5 * scale} fontSize={16 * scale} fill="#087ea8">
                        +
                      </text>
                      <title>{i + 1}. rafa akvaryum ekle</title>
                    </g>
                  )}
                </g>
              );
            })}
            {tanks.map((t, tankIndex) => {
              const ref = live.find((a) => a.id === t.id);
              const segments = ref ? partitions(ref) : initialPartitions(t.initialCompartments);
              let x = 0;
              return (
                <g key={t.id} transform={'translate(' + t.x + ' ' + (-rack.shelfHeights[t.level] - t.h) + ')'}>
                  {segments.map((seg, segIndex) => {
                    const start = x,
                      w = (t.w * seg.share) / 10000;
                    x += w;
                    const groups = stocks.filter(
                      (s) =>
                        s.tankId === t.id && seg.slots.includes(s.sectionId || 'main') && (s.unknown || s.quantity > 0),
                    );
                    const size = Math.min(14 * scale, w / 5, t.h * 0.25);
                    const clipId = clipPrefix + '-' + tankIndex + '-' + segIndex;
                    const inset = Math.min(1, w * 0.08, t.h * 0.08);
                    const waterBottom = t.h * 0.84;
                    const label = ref
                      ? locationName(ref, seg.id)
                      : t.code + (segments.length > 1 ? ' ' + String.fromCharCode(65 + segIndex) : '');
                    const states = indicators?.[t.id + '|' + seg.id] || [];
                    const top = states[0];
                    const statusText = top ? top.short + (states.length > 1 ? ' +' + (states.length - 1) : '') : '';
                    const codeW = Math.min(
                      w * (top?.text?.length ? 0.47 : 0.8),
                      Math.max(w * 0.28, label.length * size * 0.48),
                    );
                    const badgeW = Math.min(w - codeW - 2, Math.max(w * 0.35, statusText.length * size * 0.37));
                    const topH = Math.min(t.h * 0.12, size * 1.15);
                    const compact = compactStockLabel(groups);
                    const bottomH = t.h * 0.18;
                    const lineSize = Math.min(size * 0.66, bottomH / (Math.max(2, compact.lines.length) + 0.1));

                    return (
                      <g key={seg.id} data-object={t.id} data-slot={seg.id} cursor="pointer">
                        <rect
                          x={start + 0.4}
                          y=".4"
                          width={Math.max(0, w - 0.8)}
                          height={t.h - 0.8}
                          rx=".9"
                          fill="url(#aq-water)"
                          stroke={tank?.id === t.id ? '#f08c2e' : '#80b9c5'}
                          strokeDasharray={t.provisionalDimensions?.length ? '5 3' : undefined}
                          strokeWidth={tank?.id === t.id ? 2.6 : 1.4}
                          vectorEffect="non-scaling-stroke"
                        />
                        <title>
                          {[
                            ref ? locationName(ref, seg.id) : t.code,
                            ...groups.map(displayGroup),
                            ...states.map((s) => s.text),
                          ].join(' · ')}
                        </title>
                        <rect
                          x={start + 1}
                          y={t.h - 3}
                          width={Math.max(0, w - 2)}
                          height={2.4}
                          fill="#173340"
                          opacity=".9"
                        />
                        <path
                          d={`M ${start + 1} 3 H ${start + w - 1}`}
                          stroke="#c4f0ef"
                          strokeOpacity=".72"
                          strokeWidth=".8"
                        />
                        <path
                          d={`M ${start + 2} 2 V ${t.h - 2} H ${start + w - 2}`}
                          stroke="#bfe8ee"
                          strokeWidth=".6"
                          opacity=".28"
                          fill="none"
                          pointerEvents="none"
                        />
                        {w > 12 && (
                          <g opacity=".72" pointerEvents="none">
                            <rect
                              x={start + w * 0.78}
                              y={t.h * 0.38}
                              width={Math.max(1, w * 0.032)}
                              height={t.h * 0.31}
                              fill="#7398a0"
                            />
                            <rect
                              x={start + w * 0.72}
                              y={t.h * 0.57}
                              width={w * 0.08}
                              height={t.h * 0.12}
                              rx={w * 0.018}
                              fill="#122f3b"
                            />
                            <rect
                              x={start + w * 0.81}
                              y={t.h * 0.57}
                              width={w * 0.08}
                              height={t.h * 0.12}
                              rx={w * 0.018}
                              fill="#122f3b"
                            />
                          </g>
                        )}
                        <clipPath id={clipId} clipPathUnits="userSpaceOnUse">
                          <rect
                            x={start + inset}
                            y={inset}
                            width={Math.max(0, w - inset * 2)}
                            height={Math.max(0, waterBottom - inset)}
                          />
                        </clipPath>
                        <g clipPath={'url(#' + clipId + ')'} data-swim-area={seg.id} pointerEvents="none">
                          {(() => {
                            const count = Math.min(
                              7,
                              states.find((state) => state.short === 'Yumurta')?.eggTileCount ?? 0,
                            );
                            return Array.from({ length: count }, (_, tile) => (
                              <g
                                key={tile}
                                pointerEvents="none"
                                transform={`translate(${start + w * ((tile + 0.5) / count)} ${t.h * 0.49}) rotate(23)`}
                              >
                                <title>Yumurta · sonuç bekliyor</title>
                                <rect
                                  x={(-w * 0.085) / Math.max(1, count / 2)}
                                  y={-t.h * 0.29}
                                  width={(w * 0.17) / Math.max(1, count / 2)}
                                  height={t.h * 0.58}
                                  fill="#e2b288"
                                  stroke="#805437"
                                  strokeWidth={0.45}
                                  rx={0.5}
                                />
                                {[0, 1, 2, 3, 4].map((i) => (
                                  <circle
                                    key={i}
                                    cx={0}
                                    cy={(i - 2) * t.h * 0.067}
                                    r={Math.min(w * 0.036, t.h * 0.025)}
                                    fill="#fff4d5"
                                  />
                                ))}
                              </g>
                            ));
                          })()}
                          {groups.slice(0, 5).flatMap((stock, gi) => {
                            const sample = displayFishCount(
                              stock,
                              groups.length,
                              Math.max(10, Math.min(24, Math.floor(480 / Math.max(1, tanks.length)))),
                            );
                            return Array.from({ length: sample }, (_, fi) => {
                              const sprite = fishSprite(stock.fishTypeName, stock.categoryName, allowTestMascot, fi);
                              const variation = fishMotionVariation(
                                t.id + '|' + seg.id + '|' + (stock.id || stock.fishTypeId) + '|' + gi,
                                fi,
                                surfaceMotionForSprite(sprite),
                              );
                              const fraction =
                                sample > 12 ? ((fi + variation.x) / sample + variation.route * 0.13) % 1 : variation.x;
                              const { width: fw, height: fh } = displayFishDimensions(
                                displaySizeFactor(stock) * fishSpeciesSizeScale(sprite),
                                sprite?.aspect || 1.6,
                                w,
                                t.h,
                                t.d,
                              );
                              const low = start + inset + fw / 2,
                                high = start + w - inset - fw / 2,
                                fx = low + fraction * Math.max(0, high - low),
                                bob = variation.mode === 'swim' ? t.h * (0.025 + variation.bob * 0.045) : 0,
                                topY = inset + fh / 2 + bob,
                                bottomY = waterBottom - fh / 2 - bob,
                                fy =
                                  variation.mode === 'bottom'
                                    ? bottomY
                                    : topY + variation.y * Math.max(0, bottomY - topY),
                                span = w * (0.22 + variation.route * 0.19);
                              const style = {
                                '--aq-swim-from': Math.max(low - fx, -span) + 'px',
                                '--aq-swim-to': Math.min(high - fx, span) + 'px',
                                '--aq-swim-y': bob + 'px',
                                '--aq-climb-from': topY - fy + 'px',
                                '--aq-climb-to': bottomY - fy + 'px',
                                animationDuration: variation.duration + 's',
                                animationDelay: -variation.phase * variation.duration + 's',
                                animationPlayState: swimming ? 'running' : 'paused',
                              } as CSSProperties;
                              const [l, b, r, top] = sprite?.uv || [0, 0, 1, 1];
                              const standalone = sprite && standaloneFishAtlas(sprite.atlas);
                              const aw = standalone ? sprite.aspect : 1024,
                                ah = standalone ? 1 : 512;
                              return (
                                <g
                                  key={stock.id + ':' + fi}
                                  className={'aq-front-fish aq-front-' + variation.mode}
                                  data-motion={variation.mode}
                                  style={style}
                                  pointerEvents="none"
                                >
                                  <svg
                                    x={fx - fw / 2}
                                    y={fy - fh / 2}
                                    width={fw}
                                    height={fh}
                                    viewBox={`0 0 ${fw} ${fh}`}
                                    overflow="hidden"
                                  >
                                    <g
                                      className="aq-front-fish-turn"
                                      style={{
                                        animationDuration: style.animationDuration,
                                        animationDelay: style.animationDelay,
                                        animationPlayState: style.animationPlayState,
                                      }}
                                    >
                                      {!sprite ? (
                                        <g fill="#e2d39a">
                                          <ellipse cx={fw / 2} cy={fh / 2} rx={fw * 0.35} ry={fh * 0.35} />
                                          <path
                                            d={`M ${fw * 0.75} ${fh / 2} l ${fw * 0.25} ${-fh * 0.35} v ${fh * 0.7} z`}
                                          />
                                        </g>
                                      ) : (
                                        <svg
                                          x={0}
                                          y={0}
                                          width={fw}
                                          height={fh}
                                          viewBox={`${l * aw} ${(1 - top) * ah} ${(r - l) * aw} ${(top - b) * ah}`}
                                          overflow="hidden"
                                        >
                                          <image
                                            href={
                                              assetBase +
                                              'assets/fish/' +
                                              sprite.atlas +
                                              (sprite.atlas === 'fahris' ? '.png' : '.webp')
                                            }
                                            width={aw}
                                            height={ah}
                                          />
                                        </svg>
                                      )}
                                    </g>
                                  </svg>
                                </g>
                              );
                            });
                          })}
                        </g>
                        <g pointerEvents="none">
                          <rect x={start + 0.4} y={0.4} width={codeW} height={topH} rx=".5" fill="#092738" />
                          <text
                            x={start + codeW / 2 + 0.4}
                            y={topH * 0.76}
                            fontWeight="700"
                            fontSize={Math.min(size * 0.8, (codeW / Math.max(1, label.length)) * 1.5, topH * 0.8)}
                            fill="#eefaff"
                          >
                            {label}
                          </text>
                          {top && (
                            <g>
                              <rect
                                x={start + w - badgeW - 0.4}
                                y={0.4}
                                width={badgeW}
                                height={topH}
                                rx=".5"
                                fill={indicatorColors[top.color][0]}
                              />
                              <text
                                x={start + w - badgeW / 2 - 0.4}
                                y={topH * 0.76}
                                fontSize={Math.min(topH * 0.65, (badgeW / Math.max(statusText.length, 1)) * 1.55)}
                                fontWeight="700"
                                fill={indicatorColors[top.color][1]}
                              >
                                {statusText}
                              </text>
                            </g>
                          )}
                          <rect
                            x={start + 0.4}
                            y={t.h - bottomH - 0.4}
                            width={Math.max(0, w - 0.8)}
                            height={bottomH}
                            fill="#092738"
                            opacity=".95"
                          />
                          <text
                            x={start + w * 0.18}
                            y={t.h - bottomH + lineSize}
                            fontSize={Math.min(lineSize, ((w * 0.32) / Math.max(1, compact.summary.length)) * 1.6)}
                            fontWeight="700"
                            fill="#eefaff"
                          >
                            {compact.summary}
                          </text>
                          <text
                            x={start + w * 0.18}
                            y={t.h - bottomH + lineSize * 2}
                            fontSize={Math.min(lineSize, ((w * 0.32) / Math.max(1, compact.count.length)) * 1.6)}
                            fill="#d8edf6"
                          >
                            {compact.count}
                          </text>
                          {compact.lines.map((line, i) => (
                            <g key={i}>
                              <text
                                x={start + w * 0.61}
                                y={t.h - bottomH + lineSize * (i + 1)}
                                fontSize={Math.min(lineSize, ((w * 0.49) / Math.max(1, line.name.length)) * 1.5)}
                                fill="#d8edf6"
                              >
                                {line.name}
                              </text>
                              <text
                                x={start + w * 0.92}
                                y={t.h - bottomH + lineSize * (i + 1)}
                                fontSize={Math.min(lineSize, ((w * 0.14) / Math.max(1, line.count.length)) * 1.5)}
                                fill="#d8edf6"
                              >
                                {line.count}
                              </text>
                            </g>
                          ))}
                        </g>
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </g>
        )}
        {drawing && active && (
          <line
            x1={active.outline[selectedPoint]?.x}
            y1={active.outline[selectedPoint]?.z}
            x2={active.outline[(selectedPoint + 1) % active.outline.length]?.x}
            y2={active.outline[(selectedPoint + 1) % active.outline.length]?.z}
            stroke="#f08c2e"
            strokeWidth={3 * scale}
            strokeDasharray={`${5 * scale} ${3 * scale}`}
            pointerEvents="none"
          />
        )}
        {drawing &&
          active?.outline.map((a, i) => (
            <g key={i} data-corner={i} cursor="move">
              <circle
                cx={a.x}
                cy={a.z}
                r={8 * scale}
                fill={selectedPoint === i ? '#f08c2e' : 'white'}
                stroke="#087ea8"
                strokeWidth={2 * scale}
              />
              <text x={a.x} y={a.z - 12 * scale} fill="#184361" fontSize={12 * scale}>
                {i + 1}
              </text>
            </g>
          ))}
      </svg>
      <div className="aq-zoom">
        <button onClick={() => zoom(1.2)} aria-label="Uzaklaştır">
          −
        </button>
        <button onClick={() => zoom(0.8)} aria-label="Yakınlaştır">
          +
        </button>
        <button
          onClick={() => {
            lastZoomPoint.current = undefined;
            setCamera(undefined);
          }}
        >
          Ortala
        </button>
        <button aria-pressed={pan} onClick={() => setPan(!pan)}>
          Kaydır
        </button>
        {view === 'front' && (
          <button aria-pressed={!swimming} onClick={() => setSwimming((value) => !value)}>
            {swimming ? 'Hareketi durdur' : 'Yüzdür'}
          </button>
        )}
        {view === 'plan' && (
          <button
            aria-pressed={neighbor}
            onClick={() => {
              setNeighbor(!neighbor);
              changeCamera(undefined);
              rememberViewport?.({ camera: undefined, neighbor: !neighbor });
            }}
          >
            Komşular
          </button>
        )}
      </div>
    </div>
  );
}
