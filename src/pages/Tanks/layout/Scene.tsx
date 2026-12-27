import type { TankIndicators } from '../../../utils/tankIndicators';
import { useEffect, useRef, useState } from 'react';
import type { Plan, Point, Rack, Room } from '../../../types/layout';
import type { Tank, TankStock } from '../../../types/tank';
import { extent } from '../../../utils/layout';
import { mountScene } from './aquariumScene';

export interface SceneProps {
  plan: Plan;
  room: Room;
  live: Tank[];
  stocks: TankStock[];
  indicators?: TankIndicators;
  rackLabels?: Record<string, string>;
  select: (id: string, slot: string) => void;
  pause: boolean;
}
export type CameraState = Point & { mode: 'overview' | 'walk'; height: number; yaw: number };
export type SceneRuntimeProps = SceneProps & { cameraChanged: (camera: CameraState) => void };

function Minimap({
  room,
  racks,
  rackLabels,
  camera,
  jump,
  go,
}: {
  room: Room;
  racks: Rack[];
  rackLabels?: Record<string, string>;
  camera?: CameraState;
  jump: (p: Point) => void;
  go: (id: string) => void;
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
            fill="#3c8da8"
            stroke="#225e76"
            strokeWidth={scale * 0.6}
          />
          <title>{rackLabels?.[r.id] || r.name}</title>
        </g>
      ))}
      {camera?.mode === 'walk' && (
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
  const walking = camera?.mode === 'walk';
  useEffect(() => {
    try {
      setFailed(false);
      setNotice('');
      const scene = mountScene(root.current!, () => ({ ...current.current, cameraChanged: setCamera }));
      instance.current = scene;
      return () => {
        instance.current = undefined;
        scene.dispose();
      };
    } catch (e) {
      console.error(e);
      setFailed(true);
    }
  }, [plan, room]);
  useEffect(() => {
    instance.current?.refresh(live, stocks, indicators);
  }, [live, stocks, indicators, plan, room]);
  useEffect(() => {
    instance.current?.pause(still || props.pause);
    instance.current?.block(props.pause);
  }, [still, props.pause, room, plan]);
  function enter() {
    if (!instance.current?.enterWalk()) setNotice('Oda içinde yürünebilir boş alan bulunamadı.');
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
        aria-label={label}
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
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
      <div className="aq-scene">
        <canvas ref={root} tabIndex={0} aria-label="3 boyutlu oda, akvaryuma veya bölmeye dokun" />
        {!failed && (
          <div className="aq-walk-toolbar">
            <div className="aq-switch">
              <button aria-pressed={!walking} disabled={props.pause} onClick={reset}>
                Genel bakış
              </button>
              <button aria-pressed={walking} disabled={props.pause} onClick={enter}>
                Gezinme
              </button>
            </div>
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
        )}

        {failed ? (
          <div role="alert" className="aq-zoom" style={{ color: 'white' }}>
            3D başlatılamadı. Önden görünümde işlemlere devam edebilirsin.
          </div>
        ) : (
          <>
            <div className="aq-walk-map">
              <button aria-expanded={mapOpen} onClick={() => setMapOpen(!mapOpen)}>
                Mini harita {mapOpen ? '−' : '+'}
              </button>
              {mapOpen && (
                <Minimap room={room} racks={racks} rackLabels={rackLabels} camera={camera} jump={jump} go={go} />
              )}
            </div>
            {walking && (
              <div className="aq-walk-controls" aria-label="Gezinme kontrolleri">
                <div className="aq-walk-dpad">
                  {hold('w', 'İleri', '↑')}
                  {hold('a', 'Sol', '←')}
                  {hold('s', 'Geri', '↓')}
                  {hold('d', 'Sağ', '→')}
                </div>
                <div className="aq-walk-height">
                  {hold('q', 'Kamerayı alçalt', '− Kat')}
                  {hold('e', 'Kamerayı yükselt', '+ Kat')}
                  <small>{Math.round(camera?.height || 0)} cm</small>
                </div>
              </div>
            )}
            <div className="aq-zoom aq-scene-actions">
              {!walking && <button onClick={reset}>Odayı sığdır</button>}
              <button onClick={() => setStill(!still)}>{still ? 'Yüzdür' : 'Hareketi durdur'}</button>
            </div>
          </>
        )}
      </div>
      {notice && (
        <small role="status" className="aq-walk-notice">
          {notice}
        </small>
      )}
      <small>
        {walking
          ? 'WASD / oklar: yürü · Sürükle: bak · Q/E: yükseklik · Shift: hızlı · ESC: genel bakış'
          : 'Sürükleyerek dön, tekerlekle yakınlaş.'}{' '}
        Akvaryuma dokunarak işlem yap.
      </small>
    </>
  );
}
