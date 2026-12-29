import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import PlanCanvas from '../pages/Tanks/layout/PlanCanvas';
import type { CameraState } from '../pages/Tanks/layout/Scene';
import type { BreedingPair, FryBatch } from '../types/breeding';
import type { Plan, Published } from '../types/layout';
import type { Tank, TankStock } from '../types/tank';
import { pairOccupancy } from '../utils/layoutOccupancy';
import { calendarDay } from '../utils/reportPeriod';
import { sceneTargets, type SceneFilter, type SceneTarget } from '../utils/sceneTour';
import { groupedRackLabels } from '../utils/tankGrouping';
import { tankIndicators } from '../utils/tankIndicators';
import { fryOccupancy } from '../utils/tankRisk';
import '../pages/Tanks/layout/layout.css';
import './placementViewer.css';

const Scene = lazy(() => import('../pages/Tanks/layout/Scene'));

type Inventory = {
  plan: Plan;
  grouping?: Published['tankGrouping'];
  tanks: Tank[];
  stocks: TankStock[];
  pairs: BreedingPair[];
  batches: FryBatch[];
};
type Focus = {
  mode: 'front' | '3D';
  roomId: string;
  rackId?: string;
  tankId?: string;
  sectionId?: string;
};

type Snapshot = Inventory & Focus;

type ViewerEvent =
  | { kind: 'ready' }
  | { kind: 'tank'; id: string; section?: string; inspect?: boolean }
  | { kind: 'room'; id: string }
  | { kind: 'expanded'; value: boolean };

const noop = () => undefined;

function PlacementViewer({ snapshot, emit }: { snapshot: Snapshot; emit: (event: ViewerEvent) => void }) {
  const { mode, plan, grouping, tanks, stocks, pairs, batches, roomId, rackId, tankId, sectionId } = snapshot;
  const room = plan.rooms.find((item) => item.id === roomId);
  const rack = plan.racks.find((item) => item.id === rackId && item.roomId === roomId);
  const tank = plan.tanks.find((item) => item.id === tankId && item.rackId === rackId);
  const floor = plan.floors.find((item) => item.id === room?.floorId);
  const roomPlan = useMemo(() => ({ ...plan, rooms: plan.rooms.filter((item) => item.kind === 'room') }), [plan]);
  const active = useMemo(() => tanks.filter((item) => item.isActive), [tanks]);
  const visible = useMemo(
    () => [...stocks, ...fryOccupancy(batches), ...pairOccupancy(pairs)],
    [stocks, batches, pairs],
  );
  const today = calendarDay(new Date());
  const indicators = useMemo(
    () => tankIndicators(active, stocks, pairs, batches, () => 0, today),
    [active, stocks, pairs, batches, today],
  );
  const labels = useMemo(() => groupedRackLabels(plan, active, grouping), [plan, active, grouping]);
  const targets = useMemo(
    () => sceneTargets(roomPlan, active, stocks, pairs, batches, indicators),
    [roomPlan, active, stocks, pairs, batches, indicators],
  );
  const navigation = useRef(new Map<string, CameraState>());
  const serial = useRef(0);
  const [expanded, setExpanded] = useState(false);
  const [filter, setFilter] = useState<SceneFilter>('all');
  const [requested, request] = useState<{ target: SceneTarget; serial: number }>();
  const [tour, setTour] = useState<{ items: SceneTarget[]; index: number; done: string[] }>();
  const [message, setMessage] = useState('');
  const selected = tankId ? tankId + '|' + (sectionId || 'main') : undefined;

  function select(id: string, section?: string, inspect = true) {
    if (plan.tanks.some((item) => item.id === id)) emit({ kind: 'tank', id, section, inspect });
  }

  function go(target: SceneTarget) {
    setMessage('');
    select(target.id, target.slot, false);
    request({ target, serial: ++serial.current });
  }

  function startTour() {
    const items = targets.filter((item) => filter !== 'all' && item.filters.includes(filter));
    if (!items.length) return;
    setTour({ items, index: 0, done: [] });
    go(items[0]);
  }

  function stepTour(direction: -1 | 1, complete = false) {
    if (!tour) return;
    const target = tour.items[tour.index];
    if (complete && selected !== target.key) {
      setMessage('Önce turdaki hedef akvaryumu seç.');
      return;
    }
    const done = complete && !tour.done.includes(target.key) ? [...tour.done, target.key] : tour.done;
    const next = tour.index + direction;
    if (next < 0) return;
    if (next >= tour.items.length) {
      setTour(undefined);
      setMessage('Tur bitti · ' + done.length + '/' + tour.items.length + ' kontrol tamamlandı.');
      return;
    }
    setTour({ ...tour, index: next, done });
    go(tour.items[next]);
  }

  return (
    <div className="aq bom-placement-viewer">
      {mode === 'front' && rack && (
        <PlanCanvas
          key={rack.id}
          plan={plan}
          view="front"
          readOnly
          floor={floor}
          room={room}
          rack={rack}
          tank={tank}
          live={active}
          stocks={visible}
          indicators={indicators}
          rackLabels={labels}
          assetBase={import.meta.env.BASE_URL}
          selectedPoint={-1}
          onCornerSelect={noop}
          onSelect={(id, _enter, section) => select(id, section)}
          onAddTank={noop}
          change={noop}
          rotate={noop}
          draft={noop}
          insert={noop}
        />
      )}
      {mode === '3D' && room && (
        <Suspense
          fallback={
            <div className="bom-placement-status" role="status">
              3D sahne yükleniyor…
            </div>
          }
        >
          <Scene
            plan={roomPlan}
            room={room}
            live={active}
            stocks={visible}
            indicators={indicators}
            rackLabels={labels}
            select={select}
            pause={false}
            navigationMemory={navigation.current}
            navigationScope="expo"
            expanded={expanded}
            setExpanded={(value) => {
              setExpanded(value);
              emit({ kind: 'expanded', value });
            }}
            navigateRoom={(id) => {
              request(undefined);
              emit({ kind: 'room', id });
            }}
            targets={targets}
            focusTarget={go}
            requestedTarget={requested}
            selected={selected}
            filter={filter}
            setFilter={setFilter}
            tour={
              tour && {
                index: tour.index,
                total: tour.items.length,
                done: tour.done.length,
                target: tour.items[tour.index],
              }
            }
            startTour={startTour}
            tourStep={stepTour}
            stopTour={() => setTour(undefined)}
          />
        </Suspense>
      )}
      {message && (
        <div className="bom-placement-status" role="status">
          {message}
        </div>
      )}
    </div>
  );
}

function mount(container: HTMLElement, emit: (event: ViewerEvent) => void) {
  const root = createRoot(container);
  return {
    update: (snapshot: Snapshot) =>
      root.render(<PlacementViewer key={snapshot.mode} snapshot={snapshot} emit={emit} />),
    dispose: () => root.unmount(),
  };
}

const host = window as Window & {
  BomPlacementViewer?: { mount: typeof mount };
  ReactNativeWebView?: { postMessage: (message: string) => void };
};
host.BomPlacementViewer = { mount };
const container = document.getElementById('placement-viewer');
if (container && host.ReactNativeWebView) {
  const emit = (event: ViewerEvent) => host.ReactNativeWebView?.postMessage(JSON.stringify(event));
  const viewer = mount(container, emit);
  let inventory: Inventory | undefined;
  let focus: Focus | undefined;
  const receive = (event: Event) => {
    const data = (event as MessageEvent<string>).data;
    if (typeof data !== 'string') return;
    try {
      const message = JSON.parse(data) as { kind?: string; inventory?: Inventory; focus?: Focus };
      if (message.kind === 'inventory' && message.inventory?.plan) inventory = message.inventory;
      else if (message.kind === 'focus' && message.focus) focus = message.focus;
      else return;
      if (inventory && focus) viewer.update({ ...inventory, ...focus });
    } catch {
      // Ignore messages that are not from the placement bridge.
    }
  };
  window.addEventListener('message', receive);
  document.addEventListener('message', receive);
  emit({ kind: 'ready' });
}
