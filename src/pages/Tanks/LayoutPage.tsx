import { BreedingEditor, type Editor as ProductionEditor } from './BreedingPage';
import { sceneTargets, type SceneTarget, type SceneFilter } from '../../utils/sceneTour';
import type { CameraState } from './layout/Scene';
import { groupedRackLabels } from '../../utils/tankGrouping';
import { tankIndicators, indicatorColors } from '../../utils/tankIndicators';
import { calendarDay } from '../../utils/reportPeriod';
import { useSaleCart } from '../../components/sales/SaleCartProvider';
import { pairOccupancy } from '../../utils/layoutOccupancy';
import { refreshShelves } from '../../utils/shelves';
import { fryOccupancy } from '../../utils/tankRisk';
import { TankRiskPanel } from './layout/TankRiskPanel';
import { PairTrialDialog } from './PairTrialDialog';
import { isTrial, trialStatus } from '../../utils/breeding';
import { TankGroupingDialog } from './layout/TankGroupingDialog';
import { StockPurposeDialog } from './layout/StockPurposeDialog';
import { useMemo, useRef, useState, useEffect, lazy, Suspense } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Autocomplete,
  TextField,
  Alert,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Snackbar,
  LinearProgress,
  Checkbox,
  FormControlLabel,
} from '@mui/material';
import { useAppSelector } from '@hooks';
import Undo from '@mui/icons-material/Undo';
import Redo from '@mui/icons-material/Redo';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import ContentPaste from '@mui/icons-material/ContentPaste';
import ContentCopy from '@mui/icons-material/ContentCopy';
import RotateRight from '@mui/icons-material/RotateRight';
import GridView from '@mui/icons-material/GridView';
import ViewInAr from '@mui/icons-material/ViewInAr';
import ViewSidebar from '@mui/icons-material/ViewSidebar';
import InfoOutlined from '@mui/icons-material/InfoOutlined';
import { fishService } from '../../services/fishService';
import { breedingService } from '../../services/breedingService';
import { deleteRecords } from '../../services/deleteService';
import { watchInventory, InventoryView } from '../../services/tankService';
import { getDraft, getLayout, publishPlan, saveDraft, newId, testInventoryEnabled } from '../../services/layoutService';
import {
  emptyPlan,
  duplicateFloor,
  appendShelf,
  samePlan,
  nextCode,
  validatePlan,
  importGeometry,
  areas,
  extent,
  edge,
  editOutlineCorner,
  removeGeometry,
  GeometryKind,
  RackClipboard,
  captureRack,
  pasteRack,
  checkChangedRackCapacities,
  rackRemainingWidth,
} from '../../utils/layout';
import { partitions, resolveSection, portion, sectionName, locationName, gradeLabel } from '../../utils/partitions';
import type { Draft, Plan, Point } from '../../types/layout';
import type { BreedingPair, FryBatch } from '../../types/breeding';
import type { Fish } from '../../types/fish';
import type { TankStock } from '../../types/tank';
import PlanCanvas, { View, CanvasViewport } from './layout/PlanCanvas';
import { LayoutForm, Edit } from './layout/LayoutForm';
import { StockDialog, FishTask } from './layout/StockDialog';
import './layout/layout.css';
const Scene = lazy(() => import('./layout/Scene'));
type Selection = {
  floor?: string;
  room?: string;
  rack?: string;
  tank?: string;
  returnTo?: { rack?: string; tank?: string; slot?: string };
  slot?: string;
  view: View;
  target?: GeometryKind;
};
function focus(p: Plan, id?: string, view?: View, slot?: string): Selection {
  const t = p.tanks.find((t) => t.id === id),
    r = p.racks.find((r) => r.id === (t?.rackId || id)),
    m = p.rooms.find((m) => m.id === (r?.roomId || id));
  const floor = m?.floorId || p.floors.find((f) => f.id === id)?.id || p.floors[0]?.id;
  const room = m?.id || p.rooms.find((q) => q.floorId === floor)?.id;
  return {
    floor,
    room,
    rack: r?.id,
    tank: t?.id,
    slot,
    target: t ? 'tank' : r ? 'rack' : m ? 'room' : 'floor',
    view: view || (t || r ? 'front' : m ? 'plan' : 'floor'),
  };
}
const text = (e: unknown) => (e instanceof Error ? e.message : 'İşlem tamamlanamadı.');
export default function LayoutPage() {
  const cart = useSaleCart();
  const author = useAppSelector((s) => s.auth.user?.userName) || 'local';
  const key = 'bom-layout-draft-' + encodeURIComponent(author);
  const navigate = useNavigate(),
    location = useLocation();
  const initial = useRef({
    tank: location.state?.tank as string | undefined,
    slot: location.state?.slot as string | undefined,
  });
  const viewportMemory = useRef(new Map<string, CanvasViewport>());
  const sceneMemory = useRef(new Map<string, CameraState>());
  const [sceneExpanded, setSceneExpanded] = useState(false);
  const [sceneFilter, setSceneFilter] = useState<SceneFilter>('all');
  const [sceneRequest, setSceneRequest] = useState<{ target: SceneTarget; serial: number }>();
  const sceneSerial = useRef(0);
  const [sceneTour, setSceneTour] = useState<{ items: SceneTarget[]; index: number; done: string[] }>();

  const [plan, setPlan] = useState<Plan>(emptyPlan),
    [base, setBase] = useState(0),
    [version, setVersion] = useState(0),
    [ready, setReady] = useState(false),
    [dirty, setDirty] = useState(false),
    [saved, setSaved] = useState(false);
  const [data, setData] = useState<InventoryView>({ tanks: [], stocks: [] }),
    [fish, setFish] = useState<Fish[]>([]),
    [pairs, setPairs] = useState<BreedingPair[]>([]),
    [batches, setBatches] = useState<FryBatch[]>([]);
  const [sel, setSel] = useState<Selection>({ view: 'floor' }),
    [form, setForm] = useState<Edit>(),
    [action, setAction] = useState<FishTask>(),
    [carry, setCarry] = useState<TankStock>(),
    [confirming, setConfirming] = useState(false),
    [removal, setRemoval] = useState<{ kind: GeometryKind; id: string; name: string }>();
  const [importCandidate, setImportCandidate] = useState<{
    plan: Plan;
    name: string;
    freshId?: string;
    accepted?: boolean;
  }>();
  const [importIssue, setImportIssue] = useState<{ name: string; message: string }>();
  const [purposeStock, setPurposeStock] = useState<TankStock>();
  const [production, setProduction] = useState<ProductionEditor>();
  const [trialPair, setTrialPair] = useState<BreedingPair>();
  const [pairRemoval, setPairRemoval] = useState<BreedingPair>();
  const [pairRemovalBusy, setPairRemovalBusy] = useState(false);
  const [pairRemovalError, setPairRemovalError] = useState('');
  const [layoutMode, setLayoutMode] = useState(true);
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [clipboard, setClipboard] = useState<RackClipboard>();
  const [inspectorReset, resetInspector] = useState(0);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [toast, setToast] = useState(''),
    [drawing, setDrawing] = useState<'room' | 'floor'>(),
    [point, setPoint] = useState(0);
  const freshImport = useRef(false);
  const publishedPlan = useRef<Plan>(emptyPlan());
  const original = useRef<Plan>(),
    undo = useRef<Plan[]>([]),
    redo = useRef<Plan[]>([]),
    publishId = useRef(''),
    file = useRef<HTMLInputElement>(null),
    inspectorPanel = useRef<HTMLElement>(null);
  const [namingOpen, setNamingOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [liveError, setLiveError] = useState('');
  const [inventoryReady, setInventoryReady] = useState(false);
  const [recovery, setRecovery] = useState<Plan>();
  const { view } = sel;
  useEffect(() => {
    if (view !== 'three') {
      setSceneExpanded(false);
      setSceneRequest(undefined);
    }
  }, [view]);
  const floor = plan.floors.find((f) => f.id === sel.floor);
  const room = plan.rooms.find((q) => q.id === sel.room && q.floorId === floor?.id);
  const rack = plan.racks.find((q) => q.id === sel.rack && q.roomId === room?.id);
  const tank = plan.tanks.find((q) => q.id === sel.tank && q.rackId === rack?.id);
  const visibleStock = useMemo(
    () => [...data.stocks, ...fryOccupancy(batches), ...pairOccupancy(pairs)],
    [data.stocks, batches, pairs],
  );
  const active = useMemo(() => data.tanks.filter((t) => t.isActive), [data.tanks]);
  const today = calendarDay(new Date());
  const indicators = useMemo(
    () => tankIndicators(active, data.stocks, pairs, batches, cart.reserved, today),
    [active, data.stocks, pairs, batches, cart, today],
  );
  const [pairsReady, setPairsReady] = useState(false);
  const [batchesReady, setBatchesReady] = useState(false);
  const tourTargets = useMemo(
    () =>
      sceneTargets(plan, active, data.stocks, pairs, batches, indicators).map((t) =>
        pairsReady && batchesReady && inventoryReady ? t : { ...t, filters: t.filters.filter((f) => f === 'all') },
      ),
    [plan, active, data.stocks, pairs, batches, indicators, pairsReady, batchesReady, inventoryReady],
  );
  const free = active.filter((t) => t.inventoryId && !plan.tanks.some((a) => a.id === t.id));
  const ref = active.find((t) => t.id === tank?.id && !!t.inventoryId);
  const parts = partitions(ref),
    section = resolveSection(ref, sel.slot) || parts[0];
  const groupRows = data.stocks.filter(
    (s) => s.tankId === ref?.id && section.slots.includes(s.sectionId || 'main') && (s.unknown || s.quantity > 0),
  );
  const oldActive = data.tanks.filter((t) => !t.inventoryId && t.isActive);
  const existing = new Set(active.map((t) => t.id));
  const hasStock = data.stocks.some((stock) => stock.unknown || stock.quantity > 0);

  const linkedProduction =
    pairs.some((pair) => pair.isActive && pair.tankId && existing.has(pair.tankId)) ||
    batches.some((batch) => batch.stage !== 'closed' && batch.tankId && existing.has(batch.tankId));
  const added = plan.tanks.filter((t) => !existing.has(t.id));
  const current = data.published;
  const rackLabels = useMemo(
    () => groupedRackLabels(plan, active, current?.tankGrouping),
    [plan, active, current?.tankGrouping],
  );
  const conflict = !!current && current.revision > base;
  const assigned = plan.tanks.filter((t) => existing.has(t.id));
  const setList = plan.racks.filter((r) => r.roomId === room?.id);
  const tankList = plan.tanks.filter((t) => t.rackId === rack?.id);
  const inspectorKind = tank
    ? 'tank'
    : rack
      ? 'rack'
      : room && sel.target !== 'floor'
        ? 'room'
        : floor
          ? 'floor'
          : undefined;
  const inspectorItem = inspectorKind ? { floor, room, rack, tank }[inspectorKind] : undefined;
  const showInspector = rightOpen && (layoutMode ? !!inspectorItem : !!tank);
  useEffect(() => {
    inspectorPanel.current?.scrollTo({ top: 0 });
  }, [inspectorItem?.id]);
  const [draftCount, setDraftCount] = useState<number>();
  const editing = draftCount !== undefined || !!form || !!action || !!purposeStock || !!confirming || !!removal;
  const area = drawing === 'floor' ? floor : room;
  const report = (e: unknown) => setError(text(e));
  useEffect(() => {
    let disposed = false;
    const stop = watchInventory(
      (value) => {
        setData(value);
        setInventoryReady(true);
      },
      (e) => setLiveError(e.message),
    );
    Promise.all([getLayout(), getDraft(author)])
      .then(([published, draft]) => {
        if (disposed) return;
        let local: Draft | undefined;
        try {
          const value = localStorage.getItem(key);
          if (value) {
            local = JSON.parse(value);
            if (local) validatePlan(local.plan);
          }
        } catch {
          local = undefined;
        }
        const revision = published?.revision || 0;
        const usable =
          local?.base === revision && local.version === (draft?.version || 0)
            ? local
            : draft?.base === revision
              ? draft
              : undefined;
        publishedPlan.current = published?.plan || emptyPlan();
        const model = usable?.plan || publishedPlan.current;
        if (local && (local.base !== revision || local.version !== (draft?.version || 0))) setRecovery(local.plan);
        else if (draft && draft.base !== revision) setRecovery(draft.plan);
        setPlan(model);
        setLayoutMode(!revision || !samePlan(model, publishedPlan.current));
        setBase(revision);
        setVersion(draft?.version || 0);
        setDirty(!samePlan(model, publishedPlan.current));
        setSaved(!!usable && usable === draft);
        const requested = initial.current;
        if (requested.tank && !model.tanks.some((t) => t.id === requested.tank)) {
          setError('Bu akvaryum açık planda bulunamadı. Güncel yerleşimi kontrol edin.');
        }
        setSel(focus(model, requested.tank, undefined, requested.slot));
        setReady(true);
      })
      .catch(report);
    fishService.getAllFishes().then(setFish).catch(report);
    const stopPairs = breedingService.watchActivePairs(
      (items) => {
        setPairs(items);
        setPairsReady(true);
      },
      (error) => {
        setPairsReady(false);
        report(error);
      },
    );
    const stopBatches = breedingService.watchOpenBatches(
      (items) => {
        setBatches(items);
        setBatchesReady(true);
      },
      (error) => {
        setBatchesReady(false);
        report(error);
      },
    );
    return () => {
      disposed = true;
      stop();
      stopBatches();
      stopPairs();
    };
  }, [author, key]);
  useEffect(() => {
    if (!ready || drawing) return;
    try {
      localStorage.setItem(key, JSON.stringify({ plan, version, base }));
    } catch {
      setError('Cihazda taslak saklanamadı. Taslağı kaydedin veya dışa aktarın.');
    }
  }, [ready, dirty, key, drawing, plan, base, version]);
  function commit(p: Plan, id?: string, desired?: View, remember = true) {
    refreshShelves(p);
    validatePlan(p);
    if (remember) checkChangedRackCapacities(plan, p);
    if (remember) {
      undo.current = [...undo.current.slice(-29), original.current || plan];
      redo.current = [];
    }
    setPlan(p);
    setDirty(!samePlan(p, publishedPlan.current));
    setSaved(false);
    publishId.current = '';
    setError('');
    if (id) setSel(focus(p, id, desired));
  }
  function change(fn: (copy: Plan) => void, id?: string, v?: View) {
    try {
      const p = structuredClone(plan);
      fn(p);
      commit(p, id, v);
    } catch (e) {
      report(e);
    }
  }
  function restore(forward = false) {
    const from = forward ? redo : undo,
      to = forward ? undo : redo;
    const p = from.current.pop();
    if (!p) return;
    to.current.push(plan);
    commit(p, undefined, undefined, false);
    setSel(
      focus(
        p,
        [sel.tank, sel.rack, sel.room, sel.floor].find((id) =>
          [...p.tanks, ...p.racks, ...p.rooms, ...p.floors].some((t) => t.id === id),
        ),
      ),
    );
  }
  function pick(id: string, enter = false, slot?: string) {
    const next = focus(plan, id, enter ? undefined : view, slot);
    // A set represents stacked aquariums in 2D; open its front on one tap in fish mode.
    if (!layoutMode && view === 'plan' && next.rack && !next.tank) {
      const members = plan.tanks.filter((t) => t.rackId === next.rack);
      setSel(focus(plan, members.length === 1 ? members[0].id : next.rack, 'front'));
      return;
    }
    setSel(next);
    if (!layoutMode && enter && next.tank && !liveError && !conflict) {
      const t = active.find((t) => t.id === id);
      if (t?.inventoryId)
        setAction({
          kind: carry ? 'move' : 'add',
          target: t,
          source: carry,
          slot: slot || partitions(t)[0].id,
          width: plan.tanks.find((a) => a.id === id)!.w,
        });
    }
  }
  function edit(kind: Edit['kind'], isEdit = false, doorId?: string) {
    if (drawing) return setToast('Önce çizimi bitir veya iptal et.');
    setForm({ kind, edit: isEdit, doorId });
  }
  function addTankAt(level: number) {
    if (!rack || drawing || rackRemainingWidth(plan, rack, level) < 1) return;
    setSel(focus(plan, rack.id, 'front'));
    setForm({ kind: 'tank', level });
  }
  function fishTask(kind: FishTask['kind'], source?: TankStock, slot = section.id) {
    if (liveError || conflict) return setToast('Önce güncel planı ve stokları yükleyin.');
    if (!ref || !tank) return setToast('Önce planı uygula ve bir akvaryum seç.');
    setAction({ kind, source, target: ref, slot, width: tank.w });
  }
  function begin(which: 'floor' | 'room') {
    original.current = plan;
    setDrawing(which);
    setPoint(0);
    setSel(focus(plan, which === 'room' ? room?.id : floor?.id, which === 'room' ? 'plan' : 'floor'));
  }
  function finish(cancel = false) {
    try {
      if (cancel) setPlan(original.current!);
      else commit(plan);
      original.current = undefined;
      setDrawing(undefined);
      setError('');
    } catch (e) {
      report(e);
    }
  }
  function adjust(fn: (pts: Point[]) => void, selected = point) {
    const p = structuredClone(plan);
    const a = (drawing === 'floor' ? p.floors : p.rooms).find((x) => x.id === area?.id);
    if (!a) return;
    fn(a.outline);
    setPlan(p);
    setPoint(selected);
  }
  function changeCorner(at?: Point) {
    if (!area) return;
    const p = structuredClone(plan);
    const a = (drawing === 'floor' ? p.floors : p.rooms).find((x) => x.id === area.id)!;
    try {
      editOutlineCorner(a, point, at);
      setPlan(p);
      setPoint(at ? point + 1 : Math.max(0, point - 1));
      setError('');
    } catch (e) {
      report(e);
    }
  }
  function insert(at?: Point) {
    if (!area) return;
    const l = edge(area.outline, point);
    changeCorner(at || l.at(l.length / 2));
  }
  const object = inspectorKind === 'floor' ? undefined : tank || rack || room;
  function modify(dx = 0, dz = 0, angle = 0) {
    if (!object || drawing) return;
    change((p) => {
      const o = [...p.rooms, ...p.racks, ...p.tanks].find((t) => t.id === object.id)!;
      o.x += dx;
      o.angle = (o.angle + angle + 360) % 360;
      if ('level' in o && dz && rack)
        o.level = Math.min(rack.shelfHeights.length - 1, Math.max(0, o.level - Math.sign(dz)));
      else o.z += dz;
    });
  }
  function remove(kind: GeometryKind = inspectorKind || 'floor') {
    const item = { floor, room, rack, tank }[kind];
    if (!item) return;
    if (!layoutMode && (kind !== 'tank' || dirty || conflict || busy || !inventoryReady || !!liveError || !base))
      return;
    if (!layoutMode) publishId.current = '';
    setRemoval({ kind, id: item.id, name: 'code' in item ? item.code : item.name });
  }
  const removedPlan = removal ? removeGeometry(plan, removal.kind, removal.id) : undefined;
  function confirmRemoval() {
    if (!removal || !removedPlan) return;
    try {
      const parent =
        removal.kind === 'tank'
          ? rack?.id
          : removal.kind === 'rack'
            ? room?.id
            : removal.kind === 'room'
              ? floor?.id
              : undefined;
      if (!layoutMode && removal.kind === 'tank') {
        if (dirty || conflict || !inventoryReady || liveError) throw Error('Önce güncel planı açın.');
        const next = structuredClone(removedPlan);
        refreshShelves(next);
        validatePlan(next);
        checkChangedRackCapacities(plan, next);
        void save(true, undefined, { plan: next, parent });
      } else {
        commit(removedPlan);
        setSel(focus(removedPlan, parent));
        setRemoval(undefined);
      }
    } catch (e) {
      report(e);
    }
  }
  function copySet() {
    if (!rack || drawing) return;
    setClipboard(captureRack(plan, rack));
    setToast(rack.name + ' kopyalandı. Hedef odayı seçip Ctrl+V / ⌘V yap.');
  }
  function pasteSet() {
    if (!clipboard || !room || drawing) return;
    try {
      const p = structuredClone(plan);
      const id = pasteRack(p, clipboard, room, newId, rack);
      commit(p, id, 'plan');
      setToast('Set yapıştırıldı. Yeni akvaryum kodları oluşturuldu.');
    } catch (e) {
      report(e);
    }
  }
  function copyFloor() {
    if (!floor || drawing) return;
    try {
      const next = structuredClone(plan);
      const id = duplicateFloor(next, floor.id, newId);
      commit(next, id, 'floor');
    } catch (e) {
      report(e);
    }
  }
  function copy() {
    if (inspectorKind === 'floor') return copyFloor();
    if (!object) return;
    const id = newId();
    change(
      (p) => {
        const copyTank = (t: Plan['tanks'][0], rackId: string, prefix: string, fresh: string, x = t.x) =>
          p.tanks.push({ ...t, id: fresh, rackId, code: nextCode(p, prefix), x });
        const copyRack = (r: Plan['racks'][0], roomId: string, fresh: string, offset: number) => {
          p.racks.push({ ...r, id: fresh, roomId, name: r.name + ' kopya', z: r.z + offset });
          plan.tanks.filter((t) => t.rackId === r.id).forEach((t) => copyTank(t, fresh, r.prefix, newId()));
        };
        if (tank) copyTank(tank, rack!.id, rack!.prefix, id, tank.x + tank.w + 2);
        else if (rack) copyRack(rack, room!.id, id, rack.d + 10);
        else if (room) {
          p.rooms.push({
            ...structuredClone(room),
            id,
            name: room.name + ' kopya',
            doors: room.doors.map((d) => ({ ...d, id: newId() })),
            x: room.x + extent(room.outline).w + 10,
          });
          setList.forEach((r) => copyRack(r, id, newId(), 0));
        }
      },
      id,
      view,
    );
  }
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (
        !ready ||
        !layoutMode ||
        view === 'three' ||
        editing ||
        busy ||
        e.defaultPrevented ||
        e.isComposing ||
        (e.target as HTMLElement)?.closest?.('input,textarea,select,[contenteditable=true]') ||
        document.querySelector('[role=dialog]')
      )
        return;
      const k = e.key.toLowerCase(),
        n = e.shiftKey ? 10 : 1,
        mod = e.metaKey || e.ctrlKey;
      if (drawing) {
        if (k === 'escape') finish(true);
        else if (k === 'enter') finish();
        else if (!mod && (k === 'delete' || k === 'backspace')) changeCorner();
        else if (!mod && k === 'insert') insert();
        else if (!mod && k.startsWith('arrow'))
          adjust((pts) => {
            if (k === 'arrowright') pts[point].x += n;
            if (k === 'arrowleft') pts[point].x -= n;
            if (k === 'arrowdown') pts[point].z += n;
            if (k === 'arrowup') pts[point].z -= n;
          });
        else return;
        e.preventDefault();
        return;
      }
      if (mod && k === 'z') restore(e.shiftKey);
      else if (mod && k === 'y') restore(true);
      else if (mod && k === 'c' && rack && !window.getSelection()?.toString()) {
        if (!e.repeat) copySet();
      } else if (mod && k === 'v' && clipboard && room) {
        if (!e.repeat) pasteSet();
      } else if (mod && k === 'd') copy();
      else if (mod || e.altKey) return;
      else if (k === 'delete' || k === 'backspace') {
        if (!e.repeat) remove();
      } else if (k === 'r') modify(0, 0, e.shiftKey ? -90 : 90);
      else if (k.startsWith('arrow'))
        modify(k === 'arrowright' ? n : k === 'arrowleft' ? -n : 0, k === 'arrowup' ? -n : k === 'arrowdown' ? n : 0);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  });
  async function save(
    publish = false,
    fresh?: { plan: Plan; freshId: string },
    quickRemoval?: { plan: Plan; parent?: string },
  ) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (publish) {
        const target = fresh?.plan ?? quickRemoval?.plan ?? plan;
        const live = await publishPlan(
          target,
          base,
          author,
          fresh?.freshId ?? (publishId.current ||= newId()),
          version,
          !!fresh,
        );
        publishedPlan.current = live.plan;
        if (fresh) {
          setPlan(live.plan);
          setSel(focus(live.plan));
          setImportCandidate(undefined);
          setClipboard(undefined);
          setCarry(undefined);
          setRecovery(undefined);
        }
        if (quickRemoval) {
          setPlan(live.plan);
          setSel(focus(live.plan, quickRemoval.parent, 'front'));
          setRemoval(undefined);
        }
        setBase(live.revision);
        setVersion(0);
        setDirty(false);
        setSaved(false);
        setLayoutMode(false);
        setConfirming(false);
        undo.current = [];
        redo.current = [];
        publishId.current = '';
        try {
          localStorage.removeItem(key);
        } catch {
          /* server copy remains authoritative */
        }
        setToast(
          quickRemoval
            ? 'Akvaryum plandan kaldırıldı. Kayıtları korundu.'
            : 'Plan uygulandı. Akvaryumlar stok işlemlerine hazır.',
        );
      } else {
        const v = await saveDraft(author, { plan, base, version });
        setVersion(v);
        setSaved(true);
        setToast('Taslak hesabına kaydedildi.');
      }
    } catch (e) {
      setConfirming(false);
      if (fresh) setImportCandidate(undefined);
      if (quickRemoval) setRemoval(undefined);
      report(e);
    } finally {
      setBusy(false);
    }
  }
  function download(geometry = plan) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(geometry)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Bom-yerlesim.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const destinations = useMemo(() => {
    const items: { id: string; label: string; code?: string; slot?: string }[] = [];
    for (const f of plan.floors) {
      items.push({ id: f.id, label: f.name });
      for (const area of plan.rooms.filter((item) => item.floorId === f.id)) {
        const path = f.name + ' / ' + area.name;
        items.push({ id: area.id, label: path });
        for (const set of plan.racks.filter((item) => item.roomId === area.id)) {
          const displayName = rackLabels[set.id] || set.name;
          const setPath = path + ' / ' + displayName;
          items.push({
            id: set.id,
            label:
              'Set ' + displayName + ' · ' + path + (displayName !== set.name ? ' · Fiziksel set: ' + set.name : ''),
          });
          const members = plan.tanks
            .filter((item) => item.rackId === set.id)
            .sort((a, b) => a.level - b.level || a.x - b.x);
          for (const member of members) {
            const t = active.find((a) => a.id === member.id);
            for (const part of partitions(t)) {
              const name = t ? locationName(t, part.id) : member.code;
              items.push({
                id: member.id,
                slot: part.id,
                code: name,
                label:
                  'Akvaryum ' +
                  name +
                  ' · ' +
                  setPath +
                  ' / ' +
                  (member.level + 1) +
                  '. raf' +
                  (part.label && name !== member.code ? ' · Fiziksel kod: ' + member.code : ''),
              });
            }
          }
        }
      }
    }
    return items;
  }, [plan, active, rackLabels]);
  // Each coordinate system has its own viewport. A return from a rack or 3D must not reset the room camera.
  const viewportKey = [
    current?.inventoryId || 'draft',
    layoutMode ? 'edit' : 'fish',
    view,
    floor?.id,
    view !== 'floor' ? room?.id : '',
    view === 'front' ? rack?.id : '',
    drawing,
  ].join('/');
  const navigationLocked = !!drawing || editing || busy;
  function sceneGoRoom(id: string) {
    if (navigationLocked || !plan.rooms.some((r) => r.id === id)) return;
    setSel(focus(plan, id, 'three'));
    setSceneRequest(undefined);
    setRightOpen(false);
  }
  function sceneGoTarget(target: SceneTarget) {
    if (navigationLocked) return;
    if (!tourTargets.some((t) => t.key === target.key)) {
      setToast('Bu akvaryum veya bölme artık mevcut değil.');
      return;
    }
    setSel(focus(plan, target.id, 'three', target.slot));
    setRightOpen(true);
    setSceneRequest({ target, serial: ++sceneSerial.current });
  }
  function startSceneTour() {
    if (navigationLocked || sceneFilter === 'all') return;
    const items = tourTargets.filter((t) => t.filters.includes(sceneFilter));
    if (!items.length) return;
    setSceneTour({ items, index: 0, done: [] });
    sceneGoTarget(items[0]);
  }
  function stepSceneTour(direction: -1 | 1, completed = false) {
    if (navigationLocked || !sceneTour) return;
    const { items, index, done } = sceneTour;
    if (completed && tank?.id + '|' + section.id !== items[index].key) {
      setToast('Önce turdaki hedef akvaryumu seç.');
      return;
    }
    const nextDone = completed && !done.includes(items[index].key) ? [...done, items[index].key] : done;
    const next = index + direction;
    if (next >= items.length) {
      setSceneTour(undefined);
      setToast(
        'Tur bitti · ' +
          nextDone.length +
          '/' +
          items.length +
          ' kontrol tamamlandı. Stokta otomatik değişiklik yapılmadı.',
      );
      return;
    }
    if (next < 0) return;
    setSceneTour({ items, index: next, done: nextDone });
    sceneGoTarget(items[next]);
  }

  function goTo(id: string, slot?: string) {
    if (navigationLocked) return;
    setSel(focus(plan, id, undefined, slot));
    setRightOpen(true);
  }
  const splitHint = ref && parts.length >= 12 ? '12 bölme sınırına ulaşıldı.' : '';
  function switchView(next: View) {
    // Editing the plan targets a rack or floor. Restore its tank only when returning to a tank view.
    const previous = sel.returnTo ?? { rack: rack?.id, tank: tank?.id, slot: sel.slot };
    const selectedRack = setList.find((item) => item.id === previous.rack);
    const selectedTank =
      selectedRack && plan.tanks.find((item) => item.rackId === selectedRack.id && item.id === previous.tank);
    if (next === 'floor') {
      setSel({ floor: floor?.id, room: room?.id, target: 'floor', view: next, returnTo: previous });
    } else if (next === 'plan') {
      setSel({ ...focus(plan, selectedRack?.id || room?.id, next), returnTo: previous });
    } else {
      const fallback = next === 'front' ? setList[0]?.id : room?.id;
      setSel(
        focus(plan, selectedTank?.id || selectedRack?.id || fallback, next, selectedTank ? previous.slot : undefined),
      );
    }
  }
  const navigation = (
    <>
      {' '}
      {(['floor', 'plan', 'front', 'three'] as const).map((v, i) => (
        <button
          key={v}
          disabled={!!drawing || (!room && v !== 'floor') || (!setList.length && v === 'front')}
          aria-pressed={v === view}
          onClick={() => switchView(v)}
        >
          {v === 'three' && <ViewInAr fontSize="small" />}
          {['Kat planı', '2D oda', 'Önden', '3D'][i]}
        </button>
      ))}
    </>
  );
  const refs = { room, floor, rack, tank };
  const layoutForm = form && (
    <LayoutForm
      form={form}
      plan={plan}
      focus={refs}
      free={free}
      close={() => setForm(undefined)}
      apply={(p, id) => {
        if (form.kind === 'tank' && !form.edit && form.level !== undefined && rack) commit(p, rack.id, 'front');
        else commit(p, id);
        setForm(undefined);
      }}
    />
  );
  const inspector = inspectorKind && inspectorItem && (
    <LayoutForm
      key={JSON.stringify([inspectorItem, inspectorKind === 'rack' ? tankList : null, inspectorReset])}
      form={{ kind: inspectorKind, edit: true }}
      plan={plan}
      focus={refs}
      free={free}
      inline
      close={() => resetInspector((n) => n + 1)}
      apply={(p, id) => {
        commit(p, id, view);
        setToast('Özellikler taslağa kaydedildi.');
      }}
    />
  );
  const inSection = (s: { tankId?: string | null; sectionId?: string }) =>
    s.tankId === tank?.id && section.slots.includes(s.sectionId || 'main');
  return (
    <div className={'aq' + (sceneExpanded && view === 'three' ? ' aq-three-expanded' : '')} aria-busy={busy}>
      <div className="aq-head">
        <div>
          <h1>Yerleşim</h1>
          <small>
            {layoutMode ? 'Yerleşim · ' : 'Balık yönetimi · '}
            {base ? 'Plan v' + base : 'İlk kurulum'} ·{' '}
            {dirty
              ? saved
                ? 'Taslak kaydedildi'
                : 'Yayımlanmamış değişiklikler'
              : base
                ? 'Güncel plan'
                : 'Henüz plan uygulanmadı'}
          </small>
        </div>
        <div className="aq-tools">
          {!!plan.importNotes?.length && (
            <button
              type="button"
              className="aq-info-trigger"
              aria-label="Yerleşim ve eksik ölçü notları"
              title="Yerleşim ve eksik ölçü notları"
              onClick={() => setNotesOpen(true)}
            >
              <InfoOutlined fontSize="small" />
            </button>
          )}
          {ready && (
            <div className="aq-switch" role="group" aria-label="Çalışma modu">
              <button aria-pressed={layoutMode} disabled={!!drawing || editing} onClick={() => setLayoutMode(true)}>
                Yerleşimi düzenle
              </button>
              <button
                aria-pressed={!layoutMode}
                disabled={!!drawing || editing || !plan.rooms.length}
                onClick={() => setLayoutMode(false)}
              >
                Balıkları yönet
              </button>
            </div>
          )}
          {ready && (
            <>
              <button
                type="button"
                aria-expanded={leftOpen}
                aria-controls="aq-navigation"
                aria-pressed={leftOpen}
                title={leftOpen ? 'Kat/oda/set panelini gizle' : 'Kat/oda/set panelini göster'}
                onClick={() => setLeftOpen((value) => !value)}
              >
                <ViewSidebar fontSize="small" sx={{ transform: 'scaleX(-1)' }} /> Kat / Oda / Set
              </button>
              <button
                type="button"
                aria-expanded={showInspector}
                aria-controls="aq-inspector"
                disabled={!inspectorItem || (!layoutMode && !tank)}
                aria-pressed={showInspector}
                title={rightOpen ? 'Özellikler panelini gizle' : 'Özellikler panelini göster'}
                onClick={() => setRightOpen((value) => !value)}
              >
                <ViewSidebar fontSize="small" /> {layoutMode ? 'Özellikler' : 'Balıklar'}
              </button>
            </>
          )}
          <button hidden={!layoutMode} disabled={!ready || busy || !!drawing} onClick={() => download()}>
            Dışa aktar
          </button>
          <button
            hidden={!layoutMode}
            disabled={!ready || !!drawing || busy}
            onClick={() => {
              freshImport.current = false;
              file.current?.click();
            }}
          >
            Kroki aç
          </button>
          {testInventoryEnabled && layoutMode && base > 0 && (
            <button
              disabled={busy || !inventoryReady || !!drawing || conflict || !!liveError}
              onClick={() => {
                freshImport.current = true;
                file.current?.click();
              }}
            >
              Yeni test envanteri başlat
            </button>
          )}
          <input
            hidden
            ref={file}
            type="file"
            accept=".json"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              setError('');
              try {
                const fresh = freshImport.current;
                const p = importGeometry(await f.text(), newId, fresh ? {} : plan.counters, fresh);
                setImportCandidate({ plan: p, name: f.name, freshId: fresh ? newId() : undefined });
              } catch (e) {
                report(e);
                setImportIssue({ name: f.name, message: text(e) });
              }
            }}
          />
          <Button
            hidden={!layoutMode}
            variant="outlined"
            disabled={!dirty || !!drawing || busy || conflict}
            onClick={() => save()}
          >
            Taslağı kaydet
          </Button>
          <Button
            variant="contained"
            hidden={!layoutMode}
            disabled={!dirty || !inventoryReady || !plan.tanks.length || !!drawing || busy || conflict || !!liveError}
            onClick={() => setConfirming(true)}
          >
            Planı uygula
          </Button>
        </div>
      </div>
      {(!ready || busy) && <LinearProgress />}
      {error && (
        <Alert severity="error" onClose={() => setError('')}>
          {error}
        </Alert>
      )}
      {liveError && <Alert severity="error">Canlı stok bağlantısı kurulamadı. {liveError}</Alert>}
      <Dialog open={notesOpen} onClose={() => setNotesOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Yerleşim ve eksik ölçü notları</DialogTitle>
        <DialogContent>
          {(plan.importNotes || []).map((note, i) => (
            <p key={i}>{note}</p>
          ))}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setNotesOpen(false)}>Kapat</Button>
        </DialogActions>
      </Dialog>
      {recovery && (
        <Alert
          severity="warning"
          action={<Button onClick={() => download(recovery)}>Önceki taslağı indir</Button>}
          onClose={() => setRecovery(undefined)}
        >
          Güncel sürüm açıldı. Önceki taslağı ayrıca saklayabilirsin.
        </Alert>
      )}
      {conflict && (
        <Alert
          severity="warning"
          action={
            <Button
              onClick={() => {
                if (!dirty || confirm('Yerel değişiklikleri bırakıp güncel plan açılsın mı?')) {
                  publishedPlan.current = current.plan;
                  setBase(current.revision);
                  setSel(focus(current.plan));
                  setPlan(current.plan);
                  setDirty(false);
                  setDrawing(undefined);
                  original.current = undefined;
                  setCarry(undefined);
                  setSaved(false);
                  publishId.current = '';
                  localStorage.removeItem(key);
                  undo.current = [];
                  redo.current = [];
                }
              }}
            >
              Günceli aç
            </Button>
          }
        >
          Başka bir ekran planı değiştirdi. Önce kendi çizimini dışa aktarabilirsin.
        </Alert>
      )}
      {ready && (
        <fieldset
          className={
            'aq-pane' +
            (!layoutMode ? ' aq-fish-mode' : '') +
            (leftOpen ? '' : ' aq-no-left') +
            (showInspector ? '' : ' aq-no-right')
          }
          disabled={busy}
        >
          <fieldset className="aq-list" id="aq-navigation" hidden={!leftOpen}>
            <div className="aq-row">
              <b>Katlar</b>
              <button hidden={!layoutMode} onClick={() => edit('floor')} disabled={!!drawing}>
                + Kat
              </button>
            </div>
            {floor && layoutMode && (
              <button
                disabled={!!drawing}
                onClick={copyFloor}
                title="Odaları, setleri ve akvaryumları yeni kodlarla kopyala"
              >
                Katı çoğalt
              </button>
            )}
            {floor && (
              <select
                aria-label="Kat"
                disabled={!!drawing}
                value={floor.id}
                onChange={(e) => setSel(focus(plan, e.target.value))}
              >
                {plan.floors.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            )}
            <div className="aq-row">
              <b>Odalar</b>
              <button hidden={!layoutMode} disabled={!floor || !!drawing} onClick={() => edit('room')}>
                + Alan
              </button>
            </div>
            <div className="aq-scroll">
              {plan.rooms
                .filter((q) => q.floorId === floor?.id)
                .map((q) => (
                  <button
                    key={q.id}
                    disabled={!!drawing}
                    aria-pressed={inspectorKind !== 'floor' && room?.id === q.id}
                    onClick={() => setSel(focus(plan, q.id, 'plan'))}
                  >
                    {q.name}
                    <small>{areas[q.kind]}</small>
                  </button>
                ))}
            </div>
            <div className="aq-row">
              <b>Setler</b>
              <button hidden={!layoutMode} onClick={() => edit('rack')} disabled={!room || !!drawing}>
                + Set ekle
              </button>
            </div>
            <div className="aq-scroll">
              {setList.map((q) => (
                <button
                  key={q.id}
                  disabled={!!drawing}
                  aria-pressed={rack?.id === q.id}
                  onClick={() => setSel(focus(plan, q.id, 'front'))}
                >
                  {rackLabels[q.id] || q.name}
                  <small>
                    {q.shelfHeights.length} raf · {plan.tanks.filter((t) => t.rackId === q.id).length} tank
                  </small>
                </button>
              ))}
            </div>
            {layoutMode && free.length > 0 && (
              <div className="aq-note">
                Yerleştirilmemiş · {free.length}
                <p>{free.map((t) => t.code).join(', ')}</p>
                <button onClick={() => edit('place')} disabled={!rack || !!drawing}>
                  Seçili sete bağla
                </button>
              </div>
            )}
          </fieldset>
          <section className="aq-center">
            <Autocomplete
              className="aq-jump"
              size="small"
              disabled={navigationLocked}
              options={destinations}
              filterOptions={(items, { inputValue }) => {
                const query = inputValue.trim().toLocaleUpperCase('tr-TR');
                if (!query) return items;
                const matches = items.filter((item) => item.label.toLocaleUpperCase('tr-TR').includes(query));
                const exact = matches.filter((item) => item.code?.toLocaleUpperCase('tr-TR') === query);
                return exact.length ? [...exact, ...matches.filter((item) => !exact.includes(item))] : matches;
              }}
              value={null}
              autoHighlight
              clearOnBlur
              blurOnSelect
              noOptionsText="Eşleşme bulunamadı"
              openText="Konumları göster"
              closeText="Kapat"
              onChange={(_, item) => {
                if (item) goTo(item.id, item.slot);
              }}
              renderInput={(params) => <TextField {...params} label="Kat, oda, set veya akvaryum ara" />}
            />
            <div className="aq-row">
              <nav className="aq-mini" aria-label="Yerleşim yolu">
                {!floor && <strong>Yeni yerleşim</strong>}
                {floor && (
                  <button disabled={navigationLocked} onClick={() => goTo(floor.id)}>
                    {floor.name}
                  </button>
                )}
                {room && (view !== 'floor' || sel.target === 'room') && (
                  <>
                    {' '}
                    /{' '}
                    <button disabled={navigationLocked} onClick={() => goTo(room.id)}>
                      {room.name}
                    </button>
                  </>
                )}
                {rack && (
                  <>
                    {' '}
                    /{' '}
                    <button disabled={navigationLocked} onClick={() => goTo(rack.id)}>
                      {rackLabels[rack.id] || rack.name}
                    </button>
                  </>
                )}
                {tank && <strong>/ {ref ? locationName(ref, section.id) : tank.code}</strong>}
              </nav>
              <fieldset className="aq-switch">{navigation}</fieldset>
              {room && current && !dirty && !conflict && (
                <button className="aq-secondary" disabled={navigationLocked} onClick={() => setNamingOpen(true)}>
                  Setleri grupla
                </button>
              )}
            </div>
            {layoutMode && (
              <fieldset className="aq-tools aq-edit-tools">
                {tank && !drawing && (
                  <>
                    <button
                      className="aq-primary"
                      disabled={editing || !!splitHint || (!ref && (!inventoryReady || !!liveError || conflict))}
                      onClick={() =>
                        ref ? fishTask('split') : setDraftCount(Math.max(2, tank.initialCompartments || 1))
                      }
                    >
                      Akvaryumu böl
                    </button>
                    {splitHint && <small>{splitHint}</small>}
                    {ref && parts.length > 1 && (
                      <select
                        aria-label="İşlem yapılacak bölme"
                        value={section.id}
                        disabled={editing}
                        onChange={(event) => setSel({ ...sel, slot: event.target.value })}
                      >
                        {parts.map((part) => (
                          <option key={part.id} value={part.id}>
                            {part.label || 'Bölme ' + sectionName(ref, part.id)} ·{' '}
                            {+((tank.w * part.share) / 10000).toFixed(1)} cm
                          </option>
                        ))}
                      </select>
                    )}
                  </>
                )}
                {drawing ? (
                  <>
                    <button onClick={() => finish(true)}>İptal</button>
                    <button onClick={() => finish()} className="aq-primary">
                      Çizimi bitir
                    </button>
                    <button onClick={() => insert()}>+ Köşe ekle</button>
                    <button disabled={!area || area.outline.length <= 3} onClick={() => changeCorner()}>
                      Köşeyi kaldır
                    </button>
                    <small>Köşeyi seç / sürükle. Boş alana tıkla veya + Köşe ekle. Ok tuşları ile taşı.</small>
                  </>
                ) : (
                  <>
                    <button onClick={() => restore()} title="Geri al" disabled={!undo.current.length}>
                      <Undo fontSize="small" />
                    </button>
                    <button onClick={() => restore(true)} title="Yinele" disabled={!redo.current.length}>
                      <Redo fontSize="small" />
                    </button>
                    {!room && floor && <button onClick={() => edit('room')}>+ Oda ekle</button>}
                    <button onClick={() => begin('room')} disabled={!room}>
                      Köşeleri düzenle
                    </button>
                    {room && rack && <button onClick={() => setSel(focus(plan, room.id, 'plan'))}>Odaya dön</button>}
                    <button onClick={() => edit('rack')} disabled={!room}>
                      + Set
                    </button>
                    <button
                      onClick={() => edit('tank')}
                      disabled={!rack || !rack.shelfHeights.some((_, i) => rackRemainingWidth(plan, rack, i) >= 1)}
                    >
                      + Akvaryum ekle
                    </button>
                    <button disabled={!object} onClick={() => modify(0, 0, 90)} title="Döndür · R">
                      <RotateRight fontSize="small" />
                    </button>
                    <button disabled={!object && !floor} onClick={copy} title="Çoğalt · Ctrl+D">
                      Çoğalt
                    </button>
                    <button disabled={!rack} onClick={copySet} title="Seti kopyala · Ctrl+C / ⌘C">
                      <ContentCopy fontSize="small" /> Kopyala
                    </button>
                    <button disabled={!clipboard || !room} onClick={pasteSet} title="Seti yapıştır · Ctrl+V / ⌘V">
                      <ContentPaste fontSize="small" /> Yapıştır
                    </button>
                    <button disabled={!object && !floor} onClick={() => remove()} title="Plandan kaldır">
                      <DeleteOutline fontSize="small" />
                      {inspectorKind === 'tank'
                        ? 'Akvaryumu kaldır'
                        : inspectorKind === 'rack'
                          ? 'Seti kaldır'
                          : inspectorKind === 'room'
                            ? 'Odayı kaldır'
                            : 'Katı kaldır'}
                    </button>
                  </>
                )}
              </fieldset>
            )}
            {!floor || (!room && !drawing && view !== 'floor') ? (
              <div className="aq-empty">
                <GridView />
                <h2>{floor ? 'İlk odanı çiz' : 'Dükkân planını oluştur'}</h2>
                <p>
                  {floor
                    ? 'Bir oda veya alan ekle. Köşeleri sonra taşıyabilirsin.'
                    : 'Ölçüler yaklaşık olabilir. Taslak aşamasında stoklar değişmez.'}
                </p>
                <Button variant="contained" onClick={() => edit(floor ? 'room' : 'floor')}>
                  {floor ? 'Oda ekle' : 'Kat oluştur'}
                </Button>
                {floor && <Button onClick={() => begin('floor')}>Kat sınırı çiz</Button>}
              </div>
            ) : view === 'three' ? (
              <Suspense fallback={<LinearProgress />}>
                <Scene
                  plan={plan}
                  room={room!}
                  live={active}
                  stocks={visibleStock}
                  indicators={indicators}
                  rackLabels={rackLabels}
                  select={(id, slot) => {
                    pick(id, false, slot);
                    setRightOpen(true);
                  }}
                  pause={editing || busy || !!production || !!trialPair || !!pairRemoval || namingOpen || notesOpen}
                  navigationMemory={sceneMemory.current}
                  navigationScope={current?.inventoryId || 'draft'}
                  expanded={sceneExpanded}
                  setExpanded={(value) => {
                    setSceneExpanded(value);
                    if (value) setRightOpen(false);
                  }}
                  navigateRoom={sceneGoRoom}
                  targets={tourTargets}
                  focusTarget={sceneGoTarget}
                  requestedTarget={sceneRequest}
                  selected={tank ? tank.id + '|' + section.id : undefined}
                  filter={sceneFilter}
                  setFilter={setSceneFilter}
                  tour={
                    sceneTour
                      ? {
                          index: sceneTour.index,
                          total: sceneTour.items.length,
                          target: sceneTour.items[sceneTour.index],
                          done: sceneTour.done.length,
                        }
                      : undefined
                  }
                  startTour={startSceneTour}
                  tourStep={stepSceneTour}
                  stopTour={() => setSceneTour(undefined)}
                />
              </Suspense>
            ) : (
              <PlanCanvas
                key={viewportKey}
                initialViewport={viewportMemory.current.get(viewportKey)}
                rememberViewport={(value) => viewportMemory.current.set(viewportKey, value)}
                {...refs}
                assetBase={import.meta.env.BASE_URL}
                allowTestMascot={['pages', 'pages-firebase'].includes(import.meta.env.MODE)}
                readOnly={!layoutMode}
                plan={plan}
                view={view}
                live={active}
                stocks={visibleStock}
                indicators={indicators}
                rackLabels={rackLabels}
                drawing={drawing}
                selectedPoint={point}
                onCornerSelect={setPoint}
                onSelect={pick}
                onAddTank={addTankAt}
                change={(p) => {
                  try {
                    commit(p);
                  } catch (e) {
                    report(e);
                  }
                }}
                rotate={() => modify(0, 0, 90)}
                draft={setPlan}
                insert={insert}
              />
            )}
            <div className="aq-row">
              <small>
                {plan.floors.length} kat · {plan.rooms.length} alan · {plan.racks.length} set · {plan.tanks.length}{' '}
                akvaryum
              </small>
              {!layoutMode && (view === 'front' || view === 'three') && (
                <small>Balık çizimleri temsili · adetler etikette</small>
              )}
              <small>
                {layoutMode ? 'Oklar 1 cm · Shift 10 cm · R · Delete · Ctrl+C/V' : 'Akvaryum seç · Stok · Taşı · Sat'}
              </small>
            </div>
          </section>
          <aside className="aq-info" id="aq-inspector" hidden={!showInspector} ref={inspectorPanel}>
            {sceneExpanded && (
              <button className="aq-expanded-close" onClick={() => setRightOpen(false)}>
                Paneli kapat ×
              </button>
            )}
            {drawing && area ? (
              <>
                <b>{area.name} · Köşeler</b>
                <p>Yeni köşe seçili noktadan sonra eklenir.</p>
                {area.outline.map((pt, i) => (
                  <div className="aq-pt" key={i}>
                    <button aria-pressed={i === point} onClick={() => setPoint(i)}>
                      {i + 1}
                    </button>
                    {(['x', 'z'] as const).map((axis) => (
                      <input
                        type="number"
                        key={axis}
                        aria-label={'Köşe ' + (i + 1) + ' ' + axis}
                        value={pt[axis]}
                        onChange={(e) => adjust((a) => (a[i][axis] = +e.target.value), i)}
                      />
                    ))}
                  </div>
                ))}
                <button onClick={() => insert()}>+ Köşe ekle</button>
                <button disabled={area.outline.length <= 3} onClick={() => changeCorner()}>
                  Köşeyi kaldır
                </button>
              </>
            ) : (
              <>
                {layoutMode && rack && !tank && (
                  <div className="aq-shelves">
                    <div className="aq-row">
                      <h3>Raflar</h3>
                      <button
                        disabled={rack.shelfHeights.length >= 12}
                        onClick={() => change((p) => appendShelf(p, rack.id, newId), rack.id, 'front')}
                      >
                        + Raf ekle
                      </button>
                    </div>
                    {rack.shelfHeights
                      .map((_, i) => {
                        const row = tankList.filter((t) => t.level === i).sort((a, b) => a.x - b.x);
                        const remaining = rackRemainingWidth(plan, rack, i);
                        const nextBase = rack.shelfHeights[i + 1];
                        const clearance =
                          nextBase -
                          (rack.shelfRule?.board ?? 3) -
                          rack.shelfHeights[i] -
                          Math.max(0, ...row.map((t) => t.h));
                        return (
                          <section className="aq-shelf" key={i}>
                            <div className="aq-row">
                              <b>
                                {i + 1}. raf · yerden {rack.shelfHeights[i]} cm
                              </b>
                              <small>
                                {row.length} tank · {+remaining.toFixed(2)} cm en boş
                                {row.length > 0 && nextBase != null && <> · Üst boşluk {+clearance.toFixed(2)} cm</>}
                              </small>
                            </div>
                            <button
                              className="aq-primary"
                              disabled={remaining < 1}
                              onClick={() => addTankAt(i)}
                              aria-label={`${i + 1}. rafa akvaryum ekle`}
                            >
                              + Akvaryum ekle
                            </button>
                            <button
                              disabled={rack.shelfHeights.length >= 12}
                              onClick={() => change((p) => appendShelf(p, rack.id, newId, i), rack.id, 'front')}
                              aria-label={i + 1 + '. rafı çoğalt'}
                            >
                              Rafı çoğalt
                            </button>
                            <div className="aq-mini">
                              {row.map((t) => (
                                <button key={t.id} onClick={() => setSel(focus(plan, t.id, 'front'))}>
                                  {t.code} · {t.w} cm
                                </button>
                              ))}
                            </div>
                          </section>
                        );
                      })
                      .reverse()}
                  </div>
                )}
                {layoutMode && rack && tank && (
                  <div className="aq-mini">
                    <button onClick={() => setSel(focus(plan, rack.id, 'front'))}>Sete dön</button>
                    <button
                      disabled={rackRemainingWidth(plan, rack, tank.level) < 1}
                      onClick={() => addTankAt(tank.level)}
                    >
                      + Aynı rafa akvaryum
                    </button>
                  </div>
                )}
                <div hidden={!layoutMode}>{inspector}</div>
                {layoutMode && inspectorKind === 'floor' && floor && (
                  <>
                    <button onClick={() => begin('floor')}>Kat sınırını düzenle</button>
                    <button className="aq-danger" onClick={() => remove('floor')}>
                      Katı kaldır
                    </button>
                  </>
                )}
                {layoutMode && inspectorKind === 'room' && room && (
                  <>
                    <button className="aq-danger" onClick={() => remove('room')}>
                      Odayı kaldır
                    </button>
                    <button onClick={() => begin('room')}>Köşeleri düzenle</button>
                    <div className="aq-row">
                      <b>Kapılar · {room.doors.length}</b>
                      <button
                        onClick={() => {
                          setSel(focus(plan, room.id, 'plan'));
                          edit('door');
                        }}
                      >
                        + Kapı ekle
                      </button>
                    </div>
                    {room.doors.map((d) => (
                      <div className="aq-row" key={d.id}>
                        <button
                          onClick={() => {
                            setSel(focus(plan, room.id, 'plan'));
                            edit('door', true, d.id);
                          }}
                        >
                          {d.edge + 1}. duvar · {d.width} cm
                        </button>
                        <button
                          aria-label="Kapıyı kaldır"
                          onClick={() =>
                            change((p) => {
                              const r = p.rooms.find((r) => r.id === room.id)!;
                              r.doors = r.doors.filter((a) => a.id !== d.id);
                            })
                          }
                        >
                          ×
                        </button>
                      </div>
                    ))}
                    {view === 'floor' && (
                      <button className="aq-primary" onClick={() => setSel(focus(plan, room.id, 'plan'))}>
                        Odayı aç
                      </button>
                    )}
                  </>
                )}
                {layoutMode && rack && !tank && (
                  <>
                    <button className="aq-danger" onClick={() => remove('rack')}>
                      Seti kaldır
                    </button>
                    <button onClick={() => setSel(focus(plan, rack.id, 'front'))}>Önden göster</button>
                  </>
                )}
                {!layoutMode && tank && rack && (
                  <>
                    <div className="aq-tank-heading">
                      <div>
                        <h3>{ref ? locationName(ref, section.id) : tank.code} · Balıklar</h3>
                        <small>
                          {tank.w} × {tank.d} × {tank.h} cm{tank.provisionalDimensions?.length ? ' · temsili' : ''}
                        </small>
                      </div>
                      <div className="aq-tank-heading-actions">
                        <TankRiskPanel
                          geometry={tank}
                          stocks={[
                            ...groupRows,
                            ...fryOccupancy(batches).filter(inSection),
                            ...pairOccupancy(pairs).filter(inSection),
                          ]}
                          share={section.share / 10000}
                          iconOnly
                          details={
                            tank.sourceCode
                              ? 'Dosya etiketi: ' +
                                tank.sourceCode +
                                ' · Ölçü kaynağı: ' +
                                (tank.measurementStatus || '—')
                              : undefined
                          }
                        />
                        <button
                          type="button"
                          className="aq-danger"
                          title="Akvaryumu plandan kaldır"
                          aria-label="Akvaryumu plandan kaldır"
                          disabled={
                            editing ||
                            dirty ||
                            conflict ||
                            busy ||
                            !inventoryReady ||
                            !!liveError ||
                            !base ||
                            plan.tanks.length <= 1
                          }
                          onClick={() => remove('tank')}
                        >
                          <DeleteOutline fontSize="small" />
                        </button>
                      </div>
                    </div>
                    {!!indicators[tank.id + '|' + section.id]?.length && (
                      <div className="aq-row" style={{ flexWrap: 'wrap', justifyContent: 'flex-start' }}>
                        {indicators[tank.id + '|' + section.id].map((badge) => (
                          <span
                            key={badge.text}
                            style={{
                              background: indicatorColors[badge.color][0],
                              color: indicatorColors[badge.color][1],
                              padding: '3px 7px',
                              borderRadius: 5,
                              fontSize: 11,
                            }}
                          >
                            {badge.text}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="aq-stock-actions">
                      <button className="aq-primary" onClick={() => fishTask('add')} disabled={!ref || editing}>
                        + Balık ekle
                      </button>
                      <button
                        disabled={editing || !!splitHint || (!ref && (!inventoryReady || !!liveError || conflict))}
                        onClick={() =>
                          ref ? fishTask('split') : setDraftCount(Math.max(2, tank.initialCompartments || 1))
                        }
                      >
                        Akvaryumu böl
                      </button>
                    </div>
                    {!ref ? (
                      <div className="aq-note">Stok işlemleri için planı uygula.</div>
                    ) : (
                      <>
                        <div className="aq-mini">
                          {parts.map((p, i) => (
                            <button
                              key={p.id}
                              aria-pressed={section.id === p.id}
                              onClick={() => {
                                setSel({ ...sel, slot: p.id });
                              }}
                            >
                              {parts.length === 1 ? 'Tek alan' : String.fromCharCode(65 + i)} ·{' '}
                              {+((tank.w * p.share) / 10000).toFixed(1)} cm
                            </button>
                          ))}
                        </div>
                        {parts.indexOf(section) > 0 && (
                          <button onClick={() => fishTask('join', undefined, parts[parts.indexOf(section) - 1].id)}>
                            Soldaki ayırıcıyı kaldır
                          </button>
                        )}
                        {parts.indexOf(section) < parts.length - 1 && (
                          <button onClick={() => fishTask('join')}>Sağdaki ayırıcıyı kaldır</button>
                        )}

                        {carry && !layoutMode && (
                          <button className="aq-primary" onClick={() => fishTask('move', carry)}>
                            Buraya taşı
                          </button>
                        )}
                        {(() => {
                          const rows = visibleStock.filter((s) => inSection(s) && (s.quantity > 0 || s.unknown));
                          const net = rows
                            .filter((s) => !s.estimated && !s.unknown)
                            .reduce((n, s) => n + s.quantity, 0);
                          const approx = rows
                            .filter((s) => s.estimated && !s.unknown)
                            .reduce((n, s) => n + s.quantity, 0);
                          const unknown = rows.filter((s) => s.unknown).length;
                          return (
                            <div className="aq-stock-summary">
                              <div>
                                <small>Net adet</small>
                                <b>{net.toLocaleString('tr-TR')}</b>
                              </div>
                              <div>
                                <small>Tahmini adet</small>
                                <b>{approx ? '≈ ' + approx.toLocaleString('tr-TR') : '—'}</b>
                              </div>
                              {unknown > 0 && (
                                <div>
                                  <small>Sayılmadı</small>
                                  <b>{unknown} grup</b>
                                </div>
                              )}
                            </div>
                          );
                        })()}
                        {!visibleStock.some((s) => inSection(s) && (s.quantity > 0 || s.unknown)) && (
                          <small>Bu alanda balık yok.</small>
                        )}
                        {groupRows.map((s) => (
                          <div className="aq-group aq-stock-card" key={s.id}>
                            <div className="aq-stock-card-heading">
                              <div>
                                <strong>{s.fishTypeName}</strong>
                                <div className="aq-stock-tags">
                                  <span>
                                    {gradeLabel(s.grade) ||
                                      { small: 'Küçük', medium: 'Orta', large: 'Büyük' }[s.size || 'medium']}
                                  </span>
                                  {s.purpose === 'breeding' && (
                                    <span className="aq-breeding-tag">{s.colony ? 'Koloni' : 'Üretim'}</span>
                                  )}
                                  <span>{s.origin === 'purchase' || s.unitCost ? 'Alış' : 'Kendi üretim'}</span>
                                </div>
                              </div>
                              <div className="aq-stock-quantity">
                                <b>{portion(s)}</b>
                                <small>{s.unknown ? '' : s.estimated ? 'tahmini adet' : 'net adet'}</small>
                              </div>
                            </div>
                            {s.fryAgeFrom && (
                              <small>
                                Bilinen serbest yüzüş tarihleri: {s.fryAgeFrom} – {s.fryAgeThrough || s.fryAgeFrom}
                                {s.ageUncertain ? ' · bazı kaynak yaşları bilinmiyor' : ''}
                              </small>
                            )}
                            <div className="aq-tools">
                              <button onClick={() => fishTask('count', s)}>Sayım</button>
                              <button
                                title="Başka akvaryuma yeni stok olarak kopyala"
                                aria-label={s.fishTypeName + ' stok bilgilerini kopyala'}
                                onClick={() => fishTask('add', s)}
                              >
                                <ContentCopy fontSize="small" />
                              </button>
                              <button
                                className="aq-danger"
                                aria-label={s.fishTypeName + ' stok kaydını düzelt'}
                                title="Yanlış stok kaydını düzelt"
                                onClick={() => fishTask('remove', s)}
                              >
                                <DeleteOutline fontSize="small" />
                              </button>
                              <button onClick={() => setPurposeStock(s)}>Kullanım amacı</button>
                              {!s.unknown && (
                                <>
                                  <button onClick={() => fishTask('regrade', s)}>Boy değiştir</button>
                                  <button onClick={() => setCarry(s)}>Planda taşı</button>
                                  <button onClick={() => fishTask('move', s)}>Hedef seç</button>
                                  {s.colony && s.quantity >= 2 && (
                                    <button onClick={() => fishTask('pair', s)}>Çift ayır</button>
                                  )}
                                  <button
                                    disabled={!s.id || s.quantity <= cart.reserved(s.id)}
                                    onClick={() => cart.openStock(s.id!)}
                                  >
                                    Sat{cart.reserved(s.id || '') > 0 ? ' · Sepette ' + cart.reserved(s.id || '') : ''}
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        ))}
                        <button disabled={!data.stocks.some((s) => s.quantity > 0)} onClick={() => fishTask('grade')}>
                          Toplu boylama
                        </button>
                        {pairs
                          .filter((p) => p.isActive && inSection(p))
                          .map((p) => (
                            <div className="aq-group aq-stock-card" key={p.id}>
                              <div className="aq-stock-card-heading">
                                <div>
                                  <strong>
                                    {p.maleFishName === p.femaleFishName
                                      ? p.maleFishName
                                      : p.maleFishName + ' / ' + p.femaleFishName}
                                  </strong>
                                  <div className="aq-stock-tags">
                                    <span className="aq-breeding-tag">{trialStatus(p) || 'Çift'}</span>
                                  </div>
                                </div>
                                <div className="aq-stock-quantity">
                                  <b>2</b>
                                  <small>net adet</small>
                                </div>
                              </div>
                              <div className="aq-tools">
                                <button
                                  className="aq-primary"
                                  disabled={!inventoryReady || !batchesReady || !pairsReady || !fish.length}
                                  onClick={() => setProduction({ mode: 'spawn', id: breedingService.newId(), pair: p })}
                                >
                                  Yavru al
                                </button>
                                {(!p.trialStartedOn || isTrial(p)) && (
                                  <button onClick={() => setTrialPair(p)}>
                                    {isTrial(p) ? 'Üretime al' : 'Deneme başlat'}
                                  </button>
                                )}
                                <button
                                  onClick={() => navigate('/breeding-pairs', { state: { pairCode: p.pairCode } })}
                                >
                                  Çifti aç
                                </button>
                                <button
                                  className="aq-danger"
                                  title="Yanlış çift kaydını kaldır"
                                  aria-label={p.pairCode + ' çift kaydını kaldır'}
                                  onClick={() => {
                                    setPairRemovalError('');
                                    setPairRemoval(p);
                                  }}
                                >
                                  <DeleteOutline fontSize="small" />
                                </button>
                              </div>
                            </div>
                          ))}
                        {batches
                          .filter((b) => b.stage !== 'closed' && inSection(b))
                          .map((b) => (
                            <div className="aq-group aq-stock-card" key={b.id}>
                              <div className="aq-stock-card-heading">
                                <div>
                                  <strong>{b.fishTypeName}</strong>
                                  <div className="aq-stock-tags">
                                    <span>
                                      {b.stage === 'eggs'
                                        ? b.eggSite === 'aquarium'
                                          ? 'Akvaryumda yumurta'
                                          : 'Fayansta yumurta'
                                        : 'Yavru'}
                                    </span>
                                    <span>
                                      {b.sourceTankLabel || b.pairCode || 'Çiftsiz'} · {b.eggCollectedOn || 'Tarih yok'}{' '}
                                      · {b.id.slice(-5)}
                                    </span>
                                  </div>
                                </div>
                                <div className="aq-stock-quantity">
                                  <b>
                                    {b.stage === 'eggs'
                                      ? (b.eggQuantity ?? '—')
                                      : b.countKind === 'unknown'
                                        ? '—'
                                        : (b.countKind === 'estimated' ? '≈ ' : '') + (b.quantity ?? '—')}
                                  </b>
                                  <small>{b.stage === 'eggs' ? 'yumurta' : 'adet'}</small>
                                </div>
                              </div>
                              <div className="aq-tools">
                                {!b.firstCheck &&
                                  !b.parentBatchId &&
                                  !b.sourceBatchIds?.length &&
                                  !b.productionReleased &&
                                  !b.growoutCheckpoint && (
                                    <button
                                      className="aq-primary"
                                      onClick={() =>
                                        setProduction({ mode: 'check', id: breedingService.newId(), batch: b })
                                      }
                                    >
                                      Çıktı / çıkmadı
                                    </button>
                                  )}
                                <button
                                  disabled={!inventoryReady || !pairsReady}
                                  onClick={() =>
                                    setProduction({ mode: 'transfer', id: breedingService.newId(), batch: b })
                                  }
                                >
                                  Yavru taşı
                                </button>
                                <button onClick={() => navigate('/fry-batches')}>Yavruları aç</button>
                              </div>
                            </div>
                          ))}
                      </>
                    )}
                  </>
                )}
                {!room && (
                  <div className="aq-note">
                    Kat ve oda ekledikten sonra setleri düzenleyebilirsin. Eski tank kayıtların korunur.
                  </div>
                )}
              </>
            )}
          </aside>
        </fieldset>
      )}
      {carry && !layoutMode && (
        <div className="aq-carry">
          <strong>
            {carry.fishTypeName} · {portion(carry)}
          </strong>{' '}
          {carry.tankName} {carry.sectionName} → Hedef tankı veya bölmeyi seç{' '}
          <button onClick={() => fishTask('move', carry)} disabled={!ref}>
            Hedef seç
          </button>
          <button onClick={() => setCarry(undefined)}>Vazgeç</button>
        </div>
      )}
      {form && layoutForm}
      {purposeStock && (
        <StockPurposeDialog
          stock={purposeStock}
          close={() => setPurposeStock(undefined)}
          done={() => {
            setPurposeStock(undefined);
            setToast('Kullanım amacı kaydedildi.');
          }}
        />
      )}
      {tank && draftCount !== undefined && (
        <Dialog open onClose={() => setDraftCount(undefined)} fullWidth maxWidth="xs">
          <DialogTitle>{tank.code} · Taslak bölmeleri</DialogTitle>
          <DialogContent>
            <TextField
              select
              fullWidth
              margin="normal"
              label="Eşit bölme sayısı"
              SelectProps={{ native: true }}
              value={draftCount}
              onChange={(event) => setDraftCount(Number(event.target.value))}
            >
              {Array.from({ length: 20 }, (_, index) => (
                <option key={index} value={index + 1}>
                  {index === 0 ? 'Tek alan' : index + 1}
                </option>
              ))}
            </TextField>
            <div style={{ display: 'flex', gap: 2 }} aria-hidden>
              {Array.from({ length: draftCount }, (_, index) => (
                <div key={index} style={{ flex: 1, height: 52, background: '#bde8f2' }} />
              ))}
            </div>
            <p>
              {draftCount} alan · Her biri yaklaşık{' '}
              {(tank.w / draftCount).toLocaleString('tr-TR', { maximumFractionDigits: 2 })} cm
            </p>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setDraftCount(undefined)}>Vazgeç</Button>
            <Button
              variant="contained"
              disabled={!!ref || !inventoryReady || !!liveError || conflict}
              onClick={() => {
                change(
                  (p) => {
                    p.tanks.find((item) => item.id === tank.id)!.initialCompartments = draftCount;
                  },
                  tank.id,
                  view,
                );
                setDraftCount(undefined);
              }}
            >
              Taslağa uygula
            </Button>
          </DialogActions>
        </Dialog>
      )}
      {action && (
        <StockDialog
          occupancy={[...fryOccupancy(batches), ...pairOccupancy(pairs)]}
          task={action}
          geometry={plan.tanks}
          author={author}
          stocks={data.stocks}
          tanks={active}
          fishes={fish}
          close={() => setAction(undefined)}
          done={(msg, id, slot) => {
            if (action.kind === 'move') setCarry(undefined);
            if (plan.tanks.some((t) => t.id === id)) setSel(focus(plan, id, view, slot));
            setAction(undefined);
            setToast(msg);
            fishService.getAllFishes().then(setFish).catch(report);
          }}
        />
      )}

      {production && (
        <BreedingEditor
          key={production.id}
          editor={production}
          data={{
            pairs,
            batches,
            events: [],
            tanks: data.tanks,
            availableTanks: active.filter(
              (t) =>
                !data.published ||
                (t.inventoryId === data.published.inventoryId && data.published.plan.tanks.some((x) => x.id === t.id)),
            ),
            openBatches: batches,
            fishes: fish,
            stocks: data.stocks,
            taskStates: [],
          }}
          close={() => setProduction(undefined)}
          done={() => setProduction(undefined)}
        />
      )}
      {trialPair && (
        <PairTrialDialog
          pair={trialPair}
          close={() => setTrialPair(undefined)}
          done={() => {
            setTrialPair(undefined);
            setToast('Deneme durumu kaydedildi.');
          }}
        />
      )}
      {namingOpen && current && room && (
        <TankGroupingDialog
          published={current}
          tanks={active}
          room={room}
          author={author}
          close={() => setNamingOpen(false)}
          done={(message) => {
            setNamingOpen(false);
            setToast(message);
          }}
        />
      )}
      <Dialog
        open={!!pairRemoval}
        onClose={() => !pairRemovalBusy && setPairRemoval(undefined)}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>{pairRemoval?.pairCode} çift kaydı kaldırılsın mı?</DialogTitle>
        <DialogContent>
          <small>Yavru, yumurta veya eşleşme geçmişi olan çiftler silinemez. Akvaryum ve diğer balıklar korunur.</small>
          {pairRemovalError && (
            <Alert severity="error" sx={{ mt: 1 }}>
              {pairRemovalError}
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button disabled={pairRemovalBusy} onClick={() => setPairRemoval(undefined)}>
            İptal
          </Button>
          <Button
            color="error"
            variant="contained"
            disabled={pairRemovalBusy}
            onClick={async () => {
              if (!pairRemoval?.id) return;
              setPairRemovalBusy(true);
              setPairRemovalError('');
              try {
                const failures = await deleteRecords('pair', [pairRemoval.id]);
                if (failures.size) throw Error(failures.get(pairRemoval.id));
                setPairRemoval(undefined);
                setToast('Yanlış çift kaydı kaldırıldı.');
              } catch (e) {
                setPairRemovalError(text(e));
              } finally {
                setPairRemovalBusy(false);
              }
            }}
          >
            {pairRemovalBusy ? 'Kaldırılıyor…' : 'Çifti kaldır'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!importIssue} onClose={() => setImportIssue(undefined)} fullWidth maxWidth="sm">
        <DialogTitle>Kroki açılamadı</DialogTitle>
        <DialogContent>
          <p>{importIssue?.name}</p>
          <Alert severity="error">{importIssue?.message}</Alert>
          <p>Mevcut plan değiştirilmedi. Bu işlem balık veya stok doluluğundan dolayı engellenmez.</p>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setImportIssue(undefined)}>Kapat</Button>
        </DialogActions>
      </Dialog>
      <Dialog open={!!importCandidate} onClose={() => !busy && setImportCandidate(undefined)} fullWidth maxWidth="md">
        <DialogTitle>
          {importCandidate?.freshId ? 'Yeni test envanteri başlatılsın mı?' : 'Krokiyi taslakta aç'}
        </DialogTitle>
        <DialogContent>
          <p>{importCandidate?.name}</p>
          <p>
            {importCandidate?.plan.floors.length} kat · {importCandidate?.plan.rooms.length} alan ·{' '}
            {importCandidate?.plan.racks.length} set · {importCandidate?.plan.tanks.length} fiziksel akvaryum
          </p>
          {importCandidate?.plan.importNotes?.map((note, i) => (
            <Alert severity="warning" key={i} sx={{ mb: 1 }}>
              {note}
            </Alert>
          ))}
          {importCandidate?.freshId ? (
            <Alert severity="warning">
              Bu test ortamındaki tüm kullanıcılar için {active.length} aktif tank arşive alınacak. Dosyadaki{' '}
              {importCandidate.plan.tanks.length} tank yeni kodlarla 1’den başlayacak. Mevcut taslağın yerine dosyadaki
              plan geçecek. Eski stoklar ve satış geçmişi korunur. Stoklar, çiftler ve yavru partileri yeni tanklara
              aktarılmaz.
              {importCandidate.plan.tanks.length > 400 && <p>Dosya tek seferde 400 yeni tank sınırını aşıyor.</p>}
              {(!pairsReady || !batchesReady) && <p>Üretim kayıtları doğrulanmayı bekliyor.</p>}
              {hasStock && <p>Aktif stok var. Bu stoklar arşivde kalır ve stok listesinden çıkar.</p>}
              {linkedProduction && (
                <p>Aktif çift veya açık parti var. Üretim listelerinde eski tanklarına bağlı kalırlar.</p>
              )}
              {(hasStock || linkedProduction) && (
                <FormControlLabel
                  label="Anladım, yine de başlat"
                  control={
                    <Checkbox
                      checked={!!importCandidate.accepted}
                      onChange={(e) => setImportCandidate({ ...importCandidate, accepted: e.target.checked })}
                    />
                  }
                />
              )}
            </Alert>
          ) : (
            <Alert severity="info">
              Planı uygularsan {importCandidate?.plan.tanks.length} yeni tank eklenir. Mevcut {active.length} tank
              yerleştirilmemiş olarak kalır. Kodlar son numaradan devam eder.
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={() => setImportCandidate(undefined)}>
            Vazgeç
          </Button>
          {importCandidate?.freshId ? (
            <Button
              color="warning"
              variant="contained"
              disabled={
                busy ||
                conflict ||
                !inventoryReady ||
                !!liveError ||
                !pairsReady ||
                !batchesReady ||
                ((hasStock || linkedProduction) && !importCandidate.accepted) ||
                !importCandidate.plan.tanks.length ||
                importCandidate.plan.tanks.length > 400
              }
              onClick={() =>
                importCandidate.freshId && save(true, { plan: importCandidate.plan, freshId: importCandidate.freshId })
              }
            >
              Arşivle ve başlat
            </Button>
          ) : (
            <Button
              variant="contained"
              onClick={() => {
                if (!importCandidate) return;
                commit(importCandidate.plan);
                setSel(focus(importCandidate.plan));
                setForm(undefined);
                setImportCandidate(undefined);
                setToast('Kroki taslakta açıldı. Planı uygulamadan ortak kayıt değişmez.');
              }}
            >
              Taslakta aç
            </Button>
          )}
        </DialogActions>
      </Dialog>
      <Dialog open={!!removal} onClose={() => !busy && setRemoval(undefined)} fullWidth maxWidth="xs">
        <DialogTitle>{removal?.name} plandan kaldırılsın mı?</DialogTitle>
        <DialogContent>
          {removedPlan && (
            <p>
              {plan.rooms.length - removedPlan.rooms.length} alan, {plan.racks.length - removedPlan.racks.length} set,{' '}
              {plan.tanks.length - removedPlan.tanks.length} akvaryum çizimden kaldırılacak.
            </p>
          )}
          <Alert severity="info">
            Kayıtlı akvaryumlar, balıklar ve satışlar silinmez.{' '}
            {layoutMode
              ? 'Plan uygulandığında bu tanklar yerleştirilmemiş olarak kalır. Uygulamadan önce Geri al ile çizimi geri getirebilirsin.'
              : 'Onayladığında plan güncellenir, tank yerleştirilmemiş olarak kalır.'}
          </Alert>
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={() => setRemoval(undefined)}>
            Vazgeç
          </Button>
          <Button disabled={busy} color="error" variant="contained" onClick={confirmRemoval}>
            {busy ? 'Kaldırılıyor…' : 'Plandan kaldır'}
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        className="bom-editor"
        open={confirming}
        onClose={() => !busy && setConfirming(false)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>Planı uygula · Sürüm {base + 1}</DialogTitle>
        <DialogContent>
          <p>
            {plan.floors.length} kat, {plan.rooms.length} alan, {plan.racks.length} set
          </p>
          <p>
            <b>{added.length} yeni tank</b> · {assigned.length} mevcut konum · {free.length} yerleştirilmemiş
          </p>
          <p>{added.map((t) => t.code).join(', ')}</p>
          {!base && (
            <Alert severity="warning">
              İlk geçişte {oldActive.length} aktif eski tank ve bunların stokları yeni işlemlerde görünmeyecek. Eski
              tanklar arşivde kalır. Satışlar ve ödemeler korunur. Yeni tanklara stok aktarılmaz.
              <p>
                Bağlı aktif çift {pairs.filter((s) => s.isActive && s.tankId).length} · Tankta açık parti{' '}
                {batches.filter((s) => s.stage !== 'closed' && s.tankId).length}
              </p>
            </Alert>
          )}
          {base > 0 && (
            <Alert severity="info">
              Ölçü ve konum değişiklikleri canlı stokları veya bölmeleri değiştirmez. Kaldırılan akvaryumlar
              Yerleştirilmemiş bölümüne geçer.
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={() => setConfirming(false)}>
            Vazgeç
          </Button>
          <Button disabled={busy} variant="contained" onClick={() => save(true)}>
            {base ? 'Değişiklikleri uygula' : 'Yeni envanteri başlat'}
          </Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={!!toast} autoHideDuration={3500} onClose={() => setToast('')} message={toast} />
    </div>
  );
}
