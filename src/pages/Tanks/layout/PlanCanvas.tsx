import { displayGroup, displayFishCount, displaySizeFactor, rackOccupancy } from '../../../utils/layoutOccupancy';
import { fishSprite } from './fishSprites';
import { rackTop } from '../../../utils/shelves';
import { useEffect, useRef, useState, PointerEvent } from 'react';
import type { Plan, Point, Room, Rack, Placement, Floor } from '../../../types/layout';
import { extent, local, wallSegments, rackRemainingWidth } from '../../../utils/layout';
import { partitions, sectionName, initialPartitions } from '../../../utils/partitions';
import type { Tank, TankStock } from '../../../types/tank';

export type View = 'floor' | 'plan' | 'front' | 'three';
export type Focus = { floor?: Floor; room?: Room; rack?: Rack; tank?: Placement };
type Props = Focus & {
  plan: Plan;
  view: View;
  readOnly?: boolean;
  assetBase?: string;
  allowTestMascot?: boolean;
  live: Tank[];
  stocks: TankStock[];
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
  assetBase = '/',
  allowTestMascot = false,
  floor,
  room,
  rack,
  tank,
  live,
  stocks,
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
  useEffect(() => {
    const node = svg.current;
    const stop = (e: WheelEvent) => e.preventDefault();
    node?.addEventListener('wheel', stop, { passive: false });
    return () => node?.removeEventListener('wheel', stop);
  }, []);
  const [preview, setPreview] = useState<Plan>(),
    [camera, setCamera] = useState<Box>(),
    [pan, setPan] = useState(false),
    [neighbor, setNeighbor] = useState(true);
  const latest = useRef<Plan>(),
    gesture = useRef<Drag>(),
    last = useRef({ id: '', time: 0 });
  const model = preview || plan,
    rooms = model.rooms.filter((r) => r.floorId === floor?.id);
  const fl = model.floors.find((f) => f.id === floor?.id);
  const rm = rooms.find((r) => r.id === room?.id);
  const sets = model.racks.filter((r) => r.roomId === room?.id);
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
  function zoom(f: number, at = { x: box.x + box.w / 2, z: box.z + box.d / 2 }) {
    if (box.w * f < 30 || box.w * f > 80000) return;
    setCamera({ x: at.x + (box.x - at.x) * f, z: at.z + (box.z - at.z) * f, w: box.w * f, d: box.d * f });
  }
  function down(e: PointerEvent<SVGSVGElement>) {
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
          <linearGradient id="aq-water" x2="0" y2="1">
            <stop stopColor="#d4f5ff" />
            <stop offset="1" stopColor="#81cce3" />
          </linearGradient>
        </defs>
        <rect x="-60000" y="-60000" width="120000" height="120000" fill="url(#aq-grid)" />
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
                    transform={'rotate(' + -rm.angle + ') translate(' + -rm.x + ' ' + -rm.z + ') ' + transform(r)}
                    pointerEvents="none"
                  >
                    <polygon points={path(r.outline)} fill={colors[r.kind]} />
                    <Walls area={r} />
                    <text x={extent(r.outline).w / 2} y={extent(r.outline).d / 2} fontSize={14 * scale}>
                      {r.name}
                    </text>
                  </g>
                ))}
            <polygon points={path(rm.outline)} fill="#fff" fillOpacity=".73" />
            {drawing === 'room' ? (
              <polygon points={path(rm.outline)} fill="none" stroke="#087ea8" strokeWidth={2 * scale} />
            ) : (
              <Walls area={rm} edit />
            )}
            {sets.map((r) => {
              const visible = live.filter((t) => plan.tanks.some((p) => p.id === t.id && p.rackId === r.id));
              const summary = rackOccupancy(visible, stocks);
              const size = Math.min(12 * scale, r.d * 0.23, r.w / 8);
              return (
                <g key={r.id} data-object={r.id} transform={transform(r)} cursor="move">
                  <rect
                    x={-r.w / 2}
                    y={-r.d / 2}
                    width={r.w}
                    height={r.d}
                    rx={3}
                    strokeWidth={2 * scale}
                    stroke={rack?.id === r.id ? '#e18126' : '#137fa3'}
                    fill={rack?.id === r.id ? '#ffebca' : summary.occupied ? '#9ad7c7' : '#bde8f2'}
                  />
                  <path d={`M -9 ${r.d / 2 - 5} h 18 l -9 5 z`} fill="#08637a" pointerEvents="none">
                    <title>Koridora bakan ön yüz</title>
                  </path>
                  <text
                    transform={r.angle % 360 === 180 ? 'rotate(180)' : undefined}
                    y={-size * 0.35}
                    fontWeight="700"
                    fill="#224962"
                    fontSize={size * 1.25}
                  >
                    {r.name}
                  </text>
                  <text
                    transform={r.angle % 360 === 180 ? 'rotate(180)' : undefined}
                    y={size * 1.1}
                    fontSize={size}
                    fill="#164554"
                  >
                    {summary.total ? summary.occupied + '/' + summary.total + ' dolu' : 'Taslak'}
                  </text>
                  {(summary.pairs > 0 || summary.brood > 0) && (
                    <text
                      transform={r.angle % 360 === 180 ? 'rotate(180)' : undefined}
                      y={size * 2.25}
                      fontSize={size * 0.85}
                      fill="#144d48"
                    >
                      {summary.pairs} çift · {summary.brood} dam.
                    </text>
                  )}
                  <title>
                    {r.name} · {summary.occupied}/{summary.total} dolu alan · {summary.pairs} çift · {summary.brood}{' '}
                    damızlık grubu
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
                  <text y={-12 * scale} fontSize={10 * scale} fill="#365970">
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
            {tanks.map((t) => {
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
                    return (
                      <g key={seg.id} data-object={t.id} data-slot={seg.id} cursor="pointer">
                        <rect
                          x={start + 0.4}
                          y=".4"
                          width={Math.max(0, w - 0.8)}
                          height={t.h - 0.8}
                          rx=".9"
                          fill={groups.length ? 'url(#aq-water)' : '#e3f4fa'}
                          stroke={tank?.id === t.id ? '#f08c2e' : '#499bb2'}
                          strokeDasharray={t.provisionalDimensions?.length ? '5 3' : undefined}
                          strokeWidth={tank?.id === t.id ? 2.6 : 1.4}
                          vectorEffect="non-scaling-stroke"
                        />
                        <title>
                          {[t.code, ref ? sectionName(ref, seg.id) : '', ...groups.map(displayGroup)].join(' · ')}
                        </title>
                        <rect
                          x={start + 1}
                          y={t.h - 3}
                          width={Math.max(0, w - 2)}
                          height={2.4}
                          fill="#9b703e"
                          opacity=".8"
                        />
                        <path
                          d={`M ${start + 1} 3 H ${start + w - 1}`}
                          stroke="#fff"
                          strokeOpacity=".8"
                          strokeWidth=".8"
                        />
                        {groups.slice(0, 5).flatMap((stock, gi) => {
                          const sample = displayFishCount(stock, groups.length);
                          const sprite = fishSprite(stock.fishTypeName, stock.categoryName, allowTestMascot);
                          return Array.from({ length: sample }, (_, fi) => {
                            const fraction = ((fi + 0.5) / sample + gi * 0.13) % 1;
                            const fw = Math.min(w * 0.18, t.h * 0.34, 14) * displaySizeFactor(stock),
                              fh = Math.min(t.h * 0.3, fw / (sprite?.aspect || 1.6));
                            const fx = start + fw / 2 + fraction * Math.max(0, w - fw * 2),
                              fy = t.h * (0.26 + ((fi + gi) % 3) * 0.12);
                            if (!sprite)
                              return (
                                <g key={stock.id + ':' + fi} pointerEvents="none" fill="#e2d39a">
                                  <ellipse cx={fx} cy={fy} rx={fw * 0.35} ry={fh * 0.35} />
                                  <path d={`M ${fx - fw * 0.25} ${fy} l ${-fw * 0.25} ${-fh * 0.35} v ${fh * 0.7} z`} />
                                </g>
                              );
                            const [l, b, r, top] = sprite.uv;
                            const aw = sprite.atlas === 'fahris' ? 1 : 1024,
                              ah = sprite.atlas === 'fahris' ? 1 : 512;
                            return (
                              <svg
                                key={stock.id + ':' + fi}
                                x={fx - fw / 2}
                                y={fy - fh / 2}
                                width={fw}
                                height={fh}
                                viewBox={`${l * aw} ${(1 - top) * ah} ${(r - l) * aw} ${(top - b) * ah}`}
                                pointerEvents="none"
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
                            );
                          });
                        })}
                        <text
                          x={start + w / 2}
                          y={Math.max(size, t.h * 0.15)}
                          fontWeight="700"
                          fontSize={size * 0.82}
                          fill="#194563"
                        >
                          {t.code}{' '}
                          {ref
                            ? sectionName(ref, seg.id)
                            : segments.length > 1
                              ? String.fromCharCode(65 + segIndex)
                              : ''}
                        </text>
                        {groups.length ? (
                          groups.slice(0, 2).map((g, i) => {
                            const line = displayGroup(g);
                            const available = Math.min(
                              size * 0.75,
                              ((w - 2) / Math.max(1, line.length)) * 1.75,
                              t.h * 0.12,
                            );
                            return (
                              <text
                                key={g.id}
                                x={start + w / 2}
                                y={t.h * (0.72 + i * 0.13)}
                                fontWeight="700"
                                fontSize={available}
                                fill="#123e53"
                              >
                                {line}
                              </text>
                            );
                          })
                        ) : (
                          <text x={start + w / 2} y={t.h * 0.75} fontSize={size * 0.7} fill="#27617b">
                            {t.provisionalDimensions?.length ? 'Temsili ölçü' : !ref ? 'Taslak' : 'Boş'}
                          </text>
                        )}
                        {groups.length > 2 && (
                          <text x={start + w / 2} y={t.h * 0.96} fontSize={size * 0.58} fill="#194563">
                            +{groups.length - 2} grup
                          </text>
                        )}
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
        <button onClick={() => setCamera(undefined)}>Ortala</button>
        <button aria-pressed={pan} onClick={() => setPan(!pan)}>
          Kaydır
        </button>
        {view === 'plan' && (
          <button
            aria-pressed={neighbor}
            onClick={() => {
              setNeighbor(!neighbor);
              setCamera(undefined);
            }}
          >
            Komşular
          </button>
        )}
      </div>
    </div>
  );
}
