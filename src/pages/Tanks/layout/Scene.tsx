import type { TankIndicators } from '../../../utils/tankIndicators';
import { useEffect, useRef, useState } from 'react';
import type { Plan, Point, Rack, Room } from '../../../types/layout';
import type { Tank, TankStock } from '../../../types/tank';
import { extent } from '../../../utils/layout';
import { mountScene } from './aquariumScene';
import { SceneJoystick } from './SceneJoystick';
import { sceneFilters, type SceneFilter, type SceneTarget } from '../../../utils/sceneTour';

export interface SceneProps {
  plan: Plan;
  room: Room;
  live: Tank[];
  stocks: TankStock[];
  indicators?: TankIndicators;
  rackLabels?: Record<string, string>;
  select: (id: string, slot: string) => void;
  pause: boolean;
  navigationMemory: Map<string, CameraState>;
  navigationScope: string;
  expanded: boolean;
  setExpanded: (enabled: boolean) => void;
  navigateRoom: (roomId: string) => void;
  targets: SceneTarget[];
  focusTarget: (target: SceneTarget) => void;
  requestedTarget?: { target: SceneTarget; serial: number };
  selected?: string;
  filter: SceneFilter;
  setFilter: (filter: SceneFilter) => void;
  tour?: { index: number; total: number; target: SceneTarget; done: number };
  startTour: () => void;
  tourStep: (direction: -1 | 1, completed?: boolean) => void;
  stopTour: () => void;
}
export type CameraMode = 'overview' | 'walk' | 'fly';
export type CameraState = Point & {
  mode: CameraMode;
  height: number;
  yaw: number;
  pitch: number;
  target?: Point & { height: number };
};
export type SceneRuntimeProps = SceneProps & { cameraChanged: (camera: CameraState) => void };

function Minimap({
  room,
  racks,
  rackLabels,
  camera,
  jump,
  go,
  highlighted,
}: {
  room: Room;
  racks: Rack[];
  rackLabels?: Record<string, string>;
  camera?: CameraState;
  jump: (p: Point) => void;
  go: (id: string) => void;
  highlighted: Set<string>;
}) {
  const b = extent(room.outline),
    pad = Math.max(b.w, b.d) * 0.045 + 4,
    scale = Math.max(b.w, b.d) / 150;
  const points = room.outline.map((p) => p.x + ',' + p.z).join(' ');
  return (
    <svg
      viewBox={`${b.x - pad} ${b.z - pad} ${b.w + pad * 2} ${b.d + pad * 2}`}
      aria-label="Oda mini haritası"
      onClick={(e) => {
        const ctm = e.currentTarget.getScreenCTM();
        if (!ctm) return;
        const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
        jump({ x: p.x, z: p.y });
      }}
    >
      <polygon points={points} fill="#e7f3f8" stroke="#8eb2c7" strokeWidth={scale} />
      {racks.map((r) => (
        <g
          key={r.id}
          transform={`translate(${r.x} ${r.z}) rotate(${r.angle})`}
          role="button"
          tabIndex={0}
          aria-label={`${rackLabels?.[r.id] || r.name} setine git`}
          onClick={(e) => {
            e.stopPropagation();
            go(r.id);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              go(r.id);
            }
          }}
        >
          <rect
            x={-r.w / 2}
            y={-r.d / 2}
            width={r.w}
            height={r.d}
            rx={scale}
            fill={highlighted.has(r.id) ? '#47b889' : '#3c8da8'}
            stroke="#225e76"
            strokeWidth={scale * 0.6}
          />
          <title>{rackLabels?.[r.id] || r.name}</title>
        </g>
      ))}
      {camera && camera.mode !== 'overview' && (
        <g
          transform={`translate(${camera.x} ${camera.z}) rotate(${(-camera.yaw * 180) / Math.PI})`}
          pointerEvents="none"
        >
          <circle r={5 * scale} fill="#fff" stroke="#e97818" strokeWidth={scale} />
          <path d={`M 0 ${9 * scale} L ${-4 * scale} ${-3 * scale} L ${4 * scale} ${-3 * scale} Z`} fill="#e97818" />
        </g>
      )}
    </svg>
  );
}
export default function Scene(props: SceneProps) {
  const { plan, room, live, stocks, indicators, rackLabels } = props;
  const root = useRef<HTMLCanvasElement>(null);
  const current = useRef(props);
  current.current = props;
  const [still, setStill] = useState(false),
    [failed, setFailed] = useState(false),
    [camera, setCamera] = useState<CameraState>(),
    [mapOpen, setMapOpen] = useState(true),
    [notice, setNotice] = useState('');
  const instance = useRef<ReturnType<typeof mountScene>>();
  const racks = plan.racks.filter((r) => r.roomId === room.id);
  const mode = camera?.mode || 'overview';
  const moving = mode !== 'overview',
    flying = mode === 'fly';
  const [speed, setSpeed] = useState(1);
  const [quality, setQuality] = useState<'low' | 'balanced' | 'high'>(() =>
    window.matchMedia?.('(pointer: coarse)').matches ? 'low' : 'balanced',
  );
  const [walls, setWalls] = useState(true);
  const [settings, setSettings] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const floorRooms = useRef(new Map<string, string>());
  useEffect(() => {
    floorRooms.current.set(room.floorId, room.id);
  }, [room.floorId, room.id]);
  const [locked, setLocked] = useState(false);
  const [search, setSearch] = useState('');
  const nativeOwner = useRef(false);
  const fullscreenIntent = useRef(0);
  const requestedMode = useRef<CameraMode>('overview');
  const focusSerial = useRef<number>();
  const memoryKey = props.navigationScope + '/' + room.id;
  const matches = props.targets.filter((t) => t.filters.includes(props.filter));
  const highlights = matches.filter((t) => t.roomId === room.id).map((t) => t.key);
  const signature = highlights.join(',');
  const highlightedRacks = new Set(
    props.filter === 'all' ? [] : plan.tanks.filter((t) => matches.some((m) => m.id === t.id)).map((t) => t.rackId),
  );
  const targetOptions = props.targets.filter(
    (t) => !search || (t.name + ' ' + t.path).toLocaleLowerCase('tr-TR').includes(search.toLocaleLowerCase('tr-TR')),
  );
  function disableNative() {
    fullscreenIntent.current++;
    if (nativeOwner.current) {
      if (document.fullscreenElement === document.documentElement) void document.exitFullscreen?.().catch(() => {});
      try {
        screen.orientation?.unlock?.();
      } catch {
        /* browser may disallow */
      }
    }
    nativeOwner.current = false;
  }
  async function toggleExpanded() {
    if (props.expanded) {
      props.setExpanded(false);
      disableNative();
      return;
    }
    props.setExpanded(true);
    const intent = ++fullscreenIntent.current;
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        if (intent !== fullscreenIntent.current) {
          if (document.fullscreenElement === document.documentElement) void document.exitFullscreen?.().catch(() => {});
          return;
        }
        nativeOwner.current = true;
        const orientation = screen.orientation as ScreenOrientation & { lock?: (mode: string) => Promise<void> };
        if (window.matchMedia?.('(pointer: coarse)').matches) await orientation?.lock?.('landscape').catch(() => {});
      }
    } catch {
      /* fixed viewport fallback stays active */
    }
  }
  useEffect(() => {
    const changed = () => {
      if (nativeOwner.current && !document.fullscreenElement) {
        disableNative();
        current.current.setExpanded(false);
      }
    };
    const pointer = () => setLocked(document.pointerLockElement === root.current);
    const pointerError = () => setNotice('Mouse kilidi bu tarayıcıda açılamadı. Sürükleyerek bakabilirsin.');
    const escape = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        !document.pointerLockElement &&
        current.current.expanded &&
        !current.current.pause &&
        e.target === root.current
      )
        current.current.setExpanded(false);
    };
    document.addEventListener('fullscreenchange', changed);
    document.addEventListener('pointerlockchange', pointer);
    document.addEventListener('pointerlockerror', pointerError);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('fullscreenchange', changed);
      document.removeEventListener('pointerlockchange', pointer);
      document.removeEventListener('pointerlockerror', pointerError);
      document.removeEventListener('keydown', escape);
      disableNative();
    };
    // Listener lifetime matches the scene component.
  }, []);
  useEffect(() => {
    if (!props.expanded) disableNative();
  }, [props.expanded]);

  useEffect(() => {
    try {
      setFailed(false);
      setNotice('');
      const remembered = props.navigationMemory.get(memoryKey);
      const preferred = requestedMode.current;
      const scene = mountScene(root.current!, () => ({
        ...current.current,
        cameraChanged: (value) => {
          props.navigationMemory.set(memoryKey, value);
          requestedMode.current = value.mode;
          setCamera(value);
        },
      }));
      instance.current = scene;
      if (!remembered || !scene.restore(remembered)) {
        if (preferred === 'walk') scene.enterWalk();
        else if (preferred === 'fly') scene.enterFly();
      }
      scene.setSpeed(speed);
      scene.setQuality(quality);
      scene.setWalls(walls);
      return () => {
        instance.current = undefined;
        scene.dispose();
      };
    } catch (e) {
      console.error(e);
      setFailed(true);
    }
    // Camera snapshots are per mounted room; settings update separately below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, room, memoryKey]);
  useEffect(() => {
    instance.current?.refresh(live, stocks, indicators);
  }, [live, stocks, indicators, plan, room]);
  useEffect(() => {
    instance.current?.pause(still || props.pause);
    instance.current?.block(props.pause);
  }, [still, props.pause, room, plan]);
  useEffect(() => {
    instance.current?.setSpeed(speed);
  }, [speed]);
  useEffect(() => {
    instance.current?.setQuality(quality);
  }, [quality]);
  useEffect(() => {
    instance.current?.setWalls(walls);
  }, [walls]);
  useEffect(() => {
    instance.current?.setFilter(signature ? signature.split(',') : [], props.filter !== 'all');
  }, [signature, props.filter, plan, room]);
  useEffect(() => {
    const request = props.requestedTarget;
    if (
      !request ||
      request.target.roomId !== room.id ||
      request.serial === focusSerial.current ||
      props.pause ||
      !instance.current
    )
      return;
    focusSerial.current = request.serial;
    if (!instance.current.goToTank(request.target.id, request.target.slot))
      setNotice('Bu akvaryumun önünde güvenli geçiş alanı bulunamadı. Serbest uçuş veya mini haritayı kullan.');
    else setNotice('');
  }, [props.requestedTarget, room.id, props.pause, plan]);
  useEffect(() => {
    instance.current?.setSelected(props.selected);
  }, [props.selected, plan, room]);
  function enter() {
    if (!instance.current?.enterWalk()) setNotice('Oda içinde yürünebilir boş alan bulunamadı.');
    else setNotice('');
  }
  function fly() {
    if (!instance.current?.enterFly()) setNotice('Güvenli uçuş konumu bulunamadı.');
    else setNotice('');
  }
  function jump(p: Point) {
    if (props.pause) return;
    if (!instance.current?.jump(p)) setNotice('Bu noktada yürüyüş için yeterli boşluk yok.');
    else setNotice('');
  }
  function go(id: string) {
    if (props.pause) return;
    if (!instance.current?.goToRack(id))
      setNotice('Setin önünde yeterli geçiş alanı yok. Mini haritadan başka bir konum seç.');
    else setNotice('');
  }
  function reset() {
    instance.current?.reset();
    setNotice('');
  }
  function hold(key: string, label: string, mark: string) {
    return (
      <button
        key={key}
        type="button"
        disabled={props.pause}
        aria-label={label}
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture?.(e.pointerId);
          instance.current?.moveKey(key, true);
        }}
        onPointerUp={() => instance.current?.moveKey(key, false)}
        onPointerCancel={() => instance.current?.moveKey(key, false)}
        onLostPointerCapture={() => instance.current?.moveKey(key, false)}
        onKeyDown={(e) => {
          if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            instance.current?.moveKey(key, true);
          }
        }}
        onKeyUp={(e) => {
          if (e.key === ' ' || e.key === 'Enter') instance.current?.moveKey(key, false);
        }}
        onBlur={() => instance.current?.moveKey(key, false)}
      >
        {mark}
      </button>
    );
  }
  return (
    <>
      <div className={'aq-scene' + (props.expanded ? ' aq-scene-expanded' : '')}>
        <canvas ref={root} tabIndex={0} aria-label="3 boyutlu oda, akvaryuma veya bölmeye dokun" />
        {!failed && (
          <div className="aq-walk-toolbar">
            <div className="aq-switch">
              <button aria-pressed={mode === 'overview'} disabled={props.pause} onClick={reset}>
                Genel bakış
              </button>
              <button aria-pressed={flying} disabled={props.pause} onClick={fly}>
                Uçuş
              </button>
              <button aria-pressed={mode === 'walk'} disabled={props.pause} onClick={enter}>
                Gezinme
              </button>
            </div>
            <div className="aq-navigation-selects">
              <select
                aria-label="Kat seç"
                value={room.floorId}
                disabled={props.pause}
                onChange={(e) => {
                  const f = e.target.value;
                  const r =
                    plan.rooms.find((r) => r.id === floorRooms.current.get(f) && r.floorId === f) ||
                    plan.rooms.find((r) => r.floorId === f && r.kind === 'room') ||
                    plan.rooms.find((r) => r.floorId === f);
                  if (r) props.navigateRoom(r.id);
                }}
              >
                {plan.floors.map((f) => (
                  <option key={f.id} value={f.id} disabled={!plan.rooms.some((r) => r.floorId === f.id)}>
                    {f.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Oda seç"
                value={room.id}
                disabled={props.pause}
                onChange={(e) => props.navigateRoom(e.target.value)}
              >
                {plan.rooms
                  .filter((r) => r.floorId === room.floorId)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
              </select>
              <select
                aria-label="Sete git"
                value=""
                disabled={!racks.length || props.pause}
                onChange={(e) => go(e.target.value)}
              >
                <option value="" disabled>
                  Sete git…
                </option>
                {racks.map((r) => (
                  <option key={r.id} value={r.id}>
                    {rackLabels?.[r.id] || r.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              aria-expanded={settings}
              onClick={() => {
                setSettings((v) => !v);
                setFindOpen(false);
              }}
            >
              Ayarlar
            </button>
            <button
              type="button"
              aria-expanded={findOpen}
              onClick={() => {
                setFindOpen((v) => !v);
                setSettings(false);
              }}
            >
              Tank / Tur
            </button>
            <button type="button" onClick={() => void toggleExpanded()}>
              {props.expanded ? 'Tam ekrandan çık' : 'Tam ekran'}
            </button>
            {settings && (
              <div className="aq-scene-settings">
                <label>
                  Hız{' '}
                  <select aria-label="Hareket hızı" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
                    <option value={0.5}>Yavaş</option>
                    <option value={1}>Normal</option>
                    <option value={1.7}>Hızlı</option>
                  </select>
                </label>
                <label>
                  Kalite{' '}
                  <select
                    aria-label="Görüntü kalitesi"
                    value={quality}
                    onChange={(e) => setQuality(e.target.value as typeof quality)}
                  >
                    <option value="low">Akıcı</option>
                    <option value="balanced">Dengeli</option>
                    <option value="high">Yüksek</option>
                  </select>
                </label>
                <button aria-pressed={!walls} onClick={() => setWalls((v) => !v)}>
                  {walls ? 'Duvarları gizle' : 'Duvarları göster'}
                </button>
                {moving && (
                  <button
                    className="aq-mouse-lock"
                    disabled={props.pause}
                    onClick={() => {
                      if (locked) instance.current?.unlockMouse();
                      else if (!instance.current?.lockMouse())
                        setNotice('Mouse kilidi desteklenmiyor. Sürükleyerek bakabilirsin.');
                    }}
                  >
                    {locked ? 'Mouse kilidini bırak' : 'Mouse ile bak'}
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {failed ? (
          <div role="alert" className="aq-zoom" style={{ color: 'white' }}>
            3D başlatılamadı. Önden görünümde işlemlere devam edebilirsin.
            {props.expanded && <button onClick={() => void toggleExpanded()}>Tam ekrandan çık</button>}
          </div>
        ) : (
          <>
            <div className="aq-walk-map">
              <button aria-expanded={mapOpen} onClick={() => setMapOpen(!mapOpen)}>
                Mini harita {mapOpen ? '−' : '+'}
              </button>
              {mapOpen && (
                <Minimap
                  room={room}
                  racks={racks}
                  rackLabels={rackLabels}
                  camera={camera}
                  jump={jump}
                  go={go}
                  highlighted={highlightedRacks}
                />
              )}
            </div>
            {(findOpen || props.tour) && (
              <div className="aq-scene-tour">
                {findOpen && (
                  <div className="aq-scene-find">
                    <input
                      aria-label="Akvaryum ara"
                      placeholder="Tank ara…"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                    <select
                      aria-label="Akvaryuma odaklan"
                      value=""
                      disabled={!targetOptions.length || props.pause}
                      onChange={(e) => {
                        const target = targetOptions.find((t) => t.key === e.target.value);
                        if (target) props.focusTarget(target);
                        setSearch('');
                      }}
                    >
                      <option value="">Akvaryuma git…</option>
                      {targetOptions.map((t) => (
                        <option key={t.key} value={t.key}>
                          {t.name} · {t.path}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Tank durum filtresi"
                      value={props.filter}
                      onChange={(e) => props.setFilter(e.target.value as SceneFilter)}
                      disabled={!!props.tour}
                    >
                      {sceneFilters.map(([id, label]) => (
                        <option key={id} value={id}>
                          {label}
                          {id === 'all' ? '' : ' (' + props.targets.filter((t) => t.filters.includes(id)).length + ')'}
                        </option>
                      ))}
                    </select>
                    {!props.tour && (
                      <button
                        disabled={props.pause || props.filter === 'all' || !matches.length}
                        onClick={props.startTour}
                      >
                        Tura başla
                      </button>
                    )}
                  </div>
                )}
                {props.tour && (
                  <div className="aq-tour-progress" role="status">
                    <strong>
                      {props.tour.index + 1}/{props.tour.total} · {props.tour.target.name}
                    </strong>
                    <small>
                      {props.tour.target.path} · {props.tour.done} tamamlandı
                    </small>
                    <button disabled={props.pause || props.tour.index === 0} onClick={() => props.tourStep(-1)}>
                      Önceki
                    </button>
                    {props.selected !== props.tour.target.key && (
                      <button disabled={props.pause} onClick={() => props.tour && props.focusTarget(props.tour.target)}>
                        Hedefe dön
                      </button>
                    )}
                    <button
                      disabled={props.pause || props.selected !== props.tour.target.key}
                      onClick={() => props.tourStep(1, true)}
                    >
                      Tamam · Sonraki
                    </button>
                    <button disabled={props.pause} onClick={() => props.tourStep(1)}>
                      Atla
                    </button>
                    <button onClick={props.stopTour}>Turu bitir</button>
                  </div>
                )}
              </div>
            )}
            {moving && (
              <div className="aq-walk-controls" aria-label="Gezinme kontrolleri">
                <SceneJoystick
                  key={room.id + '/' + mode}
                  disabled={props.pause}
                  move={(x, y) => instance.current?.moveAnalog(x, y)}
                />
                <div className="aq-walk-dpad">
                  {hold('w', 'İleri', '↑')}
                  {hold('a', 'Sol', '←')}
                  {hold('s', 'Geri', '↓')}
                  {hold('d', 'Sağ', '→')}
                </div>
                {flying && (
                  <div className="aq-walk-height">
                    {hold('e', 'Kamerayı yükselt', '↑ Yüksel')}
                    {hold('q', 'Kamerayı alçalt', '↓ Alçal')}
                    <small>{Math.round(camera?.height || 0)} cm</small>
                  </div>
                )}
              </div>
            )}
            {locked && (
              <span className="aq-scene-crosshair" aria-hidden>
                +
              </span>
            )}
            <div className="aq-zoom aq-scene-actions">
              {!moving && <button onClick={reset}>Odayı sığdır</button>}
              <button onClick={() => setStill(!still)}>{still ? 'Yüzdür' : 'Hareketi durdur'}</button>
            </div>
          </>
        )}
      </div>
      {notice && (
        <small role="status" className={'aq-walk-notice' + (props.expanded ? ' aq-expanded-notice' : '')}>
          {notice}
        </small>
      )}
      <small>
        {moving
          ? (flying ? 'WASD: uç · Q/E: yüksel/alçal · ' : 'WASD / joystick: yürü · ') +
            'Sürükle: bak · Shift: hızlı · Esc: mouse kilidini bırak'
          : 'Sürükleyerek dön, tekerlekle yakınlaş.'}{' '}
        Akvaryuma dokunarak işlem yap.
      </small>
    </>
  );
}
