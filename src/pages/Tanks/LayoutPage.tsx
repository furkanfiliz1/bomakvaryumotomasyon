import { refreshShelves } from '../../utils/shelves';
import { fryOccupancy } from '../../utils/tankRisk';
import { TankRiskPanel } from './layout/TankRiskPanel';
import { StockPurposeDialog } from './layout/StockPurposeDialog';
import { useMemo, useRef, useState, useEffect, lazy, Suspense } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Alert,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Snackbar,
  LinearProgress,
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
import { fishService } from '../../services/fishService';
import { breedingService } from '../../services/breedingService';
import { watchInventory, InventoryView } from '../../services/tankService';
import { getDraft, getLayout, publishPlan, saveDraft, newId } from '../../services/layoutService';
import {
  emptyPlan,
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
import { partitions, resolveSection, portion, stockLabel, sectionName } from '../../utils/partitions';
import type { Draft, Plan, Point } from '../../types/layout';
import type { BreedingPair, FryBatch } from '../../types/breeding';
import type { Fish } from '../../types/fish';
import type { TankStock } from '../../types/tank';
import PlanCanvas, { View } from './layout/PlanCanvas';
import { LayoutForm, Edit } from './layout/LayoutForm';
import { StockDialog, FishTask } from './layout/StockDialog';
import './layout/layout.css';
const Scene = lazy(() => import('./layout/Scene'));
type Selection = {
  floor?: string;
  room?: string;
  rack?: string;
  tank?: string;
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
  const author = useAppSelector((s) => s.auth.user?.userName) || 'local';
  const key = 'bom-layout-draft-' + encodeURIComponent(author);
  const navigate = useNavigate(),
    location = useLocation();
  const initial = useRef(location.state?.tank as string | undefined);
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
  const [importCandidate, setImportCandidate] = useState<{ plan: Plan; name: string }>();
  const [importIssue, setImportIssue] = useState<{ name: string; message: string }>();
  const [purposeStock, setPurposeStock] = useState<TankStock>();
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
  const publishedPlan = useRef<Plan>(emptyPlan());
  const original = useRef<Plan>(),
    undo = useRef<Plan[]>([]),
    redo = useRef<Plan[]>([]),
    publishId = useRef(''),
    file = useRef<HTMLInputElement>(null),
    inspectorPanel = useRef<HTMLElement>(null);
  const [liveError, setLiveError] = useState('');
  const [inventoryReady, setInventoryReady] = useState(false);
  const [recovery, setRecovery] = useState<Plan>();
  const { view } = sel;
  const floor = plan.floors.find((f) => f.id === sel.floor);
  const room = plan.rooms.find((q) => q.id === sel.room && q.floorId === floor?.id);
  const rack = plan.racks.find((q) => q.id === sel.rack && q.roomId === room?.id);
  const tank = plan.tanks.find((q) => q.id === sel.tank && q.rackId === rack?.id);
  const active = useMemo(() => data.tanks.filter((t) => t.isActive), [data.tanks]);
  const free = active.filter((t) => t.inventoryId && !plan.tanks.some((a) => a.id === t.id));
  const ref = active.find((t) => t.id === tank?.id && !!t.inventoryId);
  const parts = partitions(ref),
    section = resolveSection(ref, sel.slot) || parts[0];
  const groupRows = data.stocks.filter(
    (s) => s.tankId === ref?.id && section.slots.includes(s.sectionId || 'main') && (s.unknown || s.quantity > 0),
  );
  const oldActive = data.tanks.filter((t) => !t.inventoryId && t.isActive);
  const existing = new Set(active.map((t) => t.id));
  const added = plan.tanks.filter((t) => !existing.has(t.id));
  const current = data.published;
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
  const editing = !!form || !!action || !!purposeStock || !!confirming || !!removal;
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
        setSel(focus(model, initial.current));
        setReady(true);
      })
      .catch(report);
    fishService.getAllFishes().then(setFish).catch(report);
    breedingService.getPairs().then(setPairs).catch(report);
    const stopBatches = breedingService.watchOpenBatches(setBatches, report);
    return () => {
      disposed = true;
      stop();
      stopBatches();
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
      commit(removedPlan);
      setSel(focus(removedPlan, parent));
      setRemoval(undefined);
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
  function copy() {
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
  async function save(publish = false) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (publish) {
        const live = await publishPlan(plan, base, author, (publishId.current ||= newId()), version);
        publishedPlan.current = plan;
        setBase(live.revision);
        setVersion(0);
        setDirty(false);
        setSaved(false);
        setConfirming(false);
        undo.current = [];
        redo.current = [];
        publishId.current = '';
        try {
          localStorage.removeItem(key);
        } catch {
          /* server copy remains authoritative */
        }
        setToast('Plan uygulandı. Akvaryumlar stok işlemlerine hazır.');
      } else {
        const v = await saveDraft(author, { plan, base, version });
        setVersion(v);
        setSaved(true);
        setToast('Taslak hesabına kaydedildi.');
      }
    } catch (e) {
      setConfirming(false);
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
  const navigation = (
    <>
      {' '}
      {(['floor', 'plan', 'front', 'three'] as const).map((v, i) => (
        <button
          key={v}
          disabled={!!drawing || (!room && v !== 'floor') || (!setList.length && v === 'front')}
          aria-pressed={v === view}
          onClick={() => {
            if (v === 'front') setSel(focus(plan, tank?.id || rack?.id || setList[0]?.id, v, section.id));
            else if (v === 'three') setSel(focus(plan, tank?.id || rack?.id || room?.id, v, section.id));
            else setSel(focus(plan, v === 'plan' ? rack?.id || room?.id : floor?.id, v));
          }}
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
    <div className="aq" aria-busy={busy}>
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
          <button hidden={!layoutMode} disabled={!ready || !!drawing || busy} onClick={() => file.current?.click()}>
            Kroki aç
          </button>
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
                const p = importGeometry(await f.text(), newId, plan.counters);
                setImportCandidate({ plan: p, name: f.name });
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
      {!!plan.importNotes?.length && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          <strong>Geçici ölçü yerleşimi</strong>
          <details>
            <summary>Yerleşim ve eksik ölçü notları</summary>
            {plan.importNotes.map((note, i) => (
              <p key={i}>{note}</p>
            ))}
          </details>
        </Alert>
      )}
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
                  {q.name}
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
            <div className="aq-row">
              <strong>
                {floor?.name || 'Yeni yerleşim'}
                {room && view !== 'floor' ? ' / ' + room.name : ''}
                {rack && view === 'front' ? ' / ' + rack.name : ''}
              </strong>
              <fieldset className="aq-switch">{navigation}</fieldset>
            </div>
            <fieldset className="aq-tools aq-edit-tools">
              {!layoutMode ? (
                <>
                  {rack && <button onClick={() => setSel(focus(plan, room?.id, 'plan'))}>Odaya dön</button>}
                  <button className="aq-primary" onClick={() => fishTask('add')} disabled={!ref}>
                    + Balık ekle
                  </button>
                  {!tank && <small>Stok, taşıma ve satış işlemleri için bir akvaryum seç.</small>}
                </>
              ) : drawing ? (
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
                  <button disabled={!object} onClick={copy} title="Çoğalt · Ctrl+D">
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
                  stocks={data.stocks}
                  select={(id, slot) => pick(id, false, slot)}
                  pause={editing}
                />
              </Suspense>
            ) : (
              <PlanCanvas
                key={[
                  view,
                  floor?.id,
                  view !== 'floor' ? room?.id : '',
                  view === 'front' ? rack?.id : '',
                  drawing,
                ].join('/')}
                {...refs}
                readOnly={!layoutMode}
                plan={plan}
                view={view}
                live={active}
                stocks={data.stocks}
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
              <small>
                {layoutMode ? 'Oklar 1 cm · Shift 10 cm · R · Delete · Ctrl+C/V' : 'Akvaryum seç · Stok · Taşı · Sat'}
              </small>
            </div>
          </section>
          <aside className="aq-info" id="aq-inspector" hidden={!showInspector} ref={inspectorPanel}>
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
                    <h3>Raflar</h3>
                    {rack.shelfHeights
                      .map((_, i) => {
                        const row = tankList.filter((t) => t.level === i).sort((a, b) => a.x - b.x);
                        const remaining = rackRemainingWidth(plan, rack, i);
                        return (
                          <section className="aq-shelf" key={i}>
                            <div className="aq-row">
                              <b>
                                {i + 1}. raf · yerden {rack.shelfHeights[i]} cm
                              </b>
                              <small>
                                {row.length} tank · {+remaining.toFixed(2)} cm boş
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
                    <small>
                      {tank.w} × {tank.d} × {tank.h} cm ·{' '}
                      {tank.provisionalDimensions?.length
                        ? 'Temsili ölçü · litre hesaplanmaz'
                        : +((tank.w * tank.d * tank.h) / 1000).toFixed(1) + ' L brüt'}
                    </small>
                    <h3>{tank.code} · Balıklar</h3>
                    {tank.sourceCode && (
                      <small>
                        Dosya etiketi: {tank.sourceCode} · Ölçü kaynağı: {tank.measurementStatus}
                      </small>
                    )}
                    <TankRiskPanel
                      geometry={tank}
                      stocks={[...groupRows, ...fryOccupancy(batches).filter(inSection)]}
                      share={section.share / 10000}
                    />
                    {!ref ? (
                      <div className="aq-note">Taslak akvaryum. Bölme ve stok işlemleri için önce planı uygula.</div>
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
                        <button onClick={() => fishTask('split')} disabled={parts.length >= 12}>
                          Akvaryumu böl
                        </button>
                        {parts.indexOf(section) > 0 && (
                          <button onClick={() => fishTask('join', undefined, parts[parts.indexOf(section) - 1].id)}>
                            Soldaki ayırıcıyı kaldır
                          </button>
                        )}
                        {parts.indexOf(section) < parts.length - 1 && (
                          <button onClick={() => fishTask('join')}>Sağdaki ayırıcıyı kaldır</button>
                        )}
                        <div className="aq-row">
                          <b>Stok {sectionName(ref, section.id)}</b>
                          <button onClick={() => fishTask('add')}>+ Balık</button>
                        </div>
                        {carry && !layoutMode && (
                          <button className="aq-primary" onClick={() => fishTask('move', carry)}>
                            Buraya taşı
                          </button>
                        )}
                        {!groupRows.length && <small>Bu alanda stok yok.</small>}
                        {groupRows.length > 1 && (
                          <small>
                            Net{' '}
                            {groupRows.filter((s) => !s.estimated && !s.unknown).reduce((n, s) => n + s.quantity, 0)} ·
                            Tahmini {groupRows.filter((s) => s.estimated).reduce((n, s) => n + s.quantity, 0)} ·
                            Sayılmadı {groupRows.filter((s) => s.unknown).length} grup
                          </small>
                        )}
                        {groupRows.map((s) => (
                          <div className="aq-group" key={s.id}>
                            <strong>
                              {s.fishTypeName} · {portion(s)}
                            </strong>
                            <small>{stockLabel(s)}</small>
                            {s.fryAgeFrom && (
                              <small>
                                Bilinen serbest yüzüş tarihleri: {s.fryAgeFrom} – {s.fryAgeThrough || s.fryAgeFrom}
                                {s.ageUncertain ? ' · bazı kaynak yaşları bilinmiyor' : ''}
                              </small>
                            )}
                            <div className="aq-tools">
                              <button onClick={() => fishTask('count', s)}>Sayım</button>
                              <button onClick={() => setPurposeStock(s)}>Kullanım amacı</button>
                              {!s.unknown && (
                                <>
                                  <button onClick={() => setCarry(s)}>Taşı</button>
                                  <button
                                    onClick={() =>
                                      navigate('/sales', {
                                        state: { bomCreate: true, layoutTank: ref.id, layoutStock: s.id },
                                      })
                                    }
                                  >
                                    Sat
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        ))}
                        <button disabled={!data.stocks.some((s) => s.quantity > 0)} onClick={() => fishTask('grade')}>
                          Toplu boylama
                        </button>
                        <button onClick={() => navigate('/breeding-pairs')}>
                          Çiftler ·{' '}
                          {pairs
                            .filter((s) => s.isActive && inSection(s))
                            .map((s) => s.pairCode)
                            .join(', ') || '0'}
                        </button>
                        <button onClick={() => navigate('/fry-batches')}>
                          Açık yavru partileri · {batches.filter((s) => s.stage !== 'closed' && inSection(s)).length}
                        </button>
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
      {action && (
        <StockDialog
          occupancy={fryOccupancy(batches)}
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
          }}
        />
      )}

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
      <Dialog open={!!importCandidate} onClose={() => setImportCandidate(undefined)} fullWidth maxWidth="md">
        <DialogTitle>Krokiyi taslakta aç</DialogTitle>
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
          <Alert severity="info">
            Mevcut çizimin yerini alır; balık, stok ve satışlar silinmez veya taşınmaz. Yeni tank kimlikleri ve devam
            eden numaralar kullanılır. Dosya etiketleri ayrıca korunur. Ortak plana geçmek için sonra Planı uygula
            kullanılır.
          </Alert>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setImportCandidate(undefined)}>Vazgeç</Button>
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
        </DialogActions>
      </Dialog>
      <Dialog open={!!removal} onClose={() => setRemoval(undefined)} fullWidth maxWidth="xs">
        <DialogTitle>{removal?.name} plandan kaldırılsın mı?</DialogTitle>
        <DialogContent>
          {removedPlan && (
            <p>
              {plan.rooms.length - removedPlan.rooms.length} alan, {plan.racks.length - removedPlan.racks.length} set,{' '}
              {plan.tanks.length - removedPlan.tanks.length} akvaryum çizimden kaldırılacak.
            </p>
          )}
          <Alert severity="info">
            Kayıtlı akvaryumlar, balıklar ve satışlar silinmez. Plan uygulandığında bu tanklar yerleştirilmemiş olarak
            kalır. Uygulamadan önce Geri al ile çizimi geri getirebilirsin.
          </Alert>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRemoval(undefined)}>Vazgeç</Button>
          <Button color="error" variant="contained" onClick={confirmRemoval}>
            Plandan kaldır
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
