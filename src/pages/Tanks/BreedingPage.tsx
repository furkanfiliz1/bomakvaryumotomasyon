import { ColonyReturnDialog } from './ColonyReturnDialog';
import { VisualTarget } from '../../components/shared/VisualTarget';
import { useMediaQuery } from '@mui/material';
import { UnassignedFryDialog } from './UnassignedFryDialog';
import { PairTrialDialog } from './PairTrialDialog';
import type { QueryDocumentSnapshot } from 'firebase/firestore';
import { productionTaskService } from '../../services/productionTaskService';
import { ProductionTaskDialog } from './ProductionTaskDialog';
import type { ProductionTaskState } from '../../types/breeding';
import type { ProductionTask } from '../../utils/breeding';
import { includedInSaleValue } from '../../utils/stockPurpose';
import {
  locations,
  fryTankOptions,
  destination,
  locationKey,
  locationName,
  stockLabel,
  resolveSection,
  grades,
  gradeLabel,
} from '../../utils/partitions';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  TextField,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import { useNavigate, useLocation } from 'react-router-dom';
import { Form } from '@components';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import yup from '@validation';
import * as fields from 'src/components/common/Form/schemas/_common';
import { SchemaInputType } from 'src/components/common/Form/enums';
import { FilterBar, Summary, Workspace, group, matchesSearch, usePeriod } from 'src/components/Workspace';
import { RecordActions, RecordTable, RowActionMenu } from 'src/components/shared/RecordTable';
import { useBulkDelete, useDeleteBlocks } from 'src/hooks/useDelete';
import { deleteRecords } from 'src/services/deleteService';
import { breedingService, BatchAction, MovementInput } from 'src/services/breedingService';
import { fishService } from 'src/services/fishService';
import { tankService } from 'src/services/tankService';
import {
  BreedingPair,
  CountKind,
  FryBatch,
  FryMovement,
  SpawnEvent,
  PairLifecycleEvent,
  PairEndReason,
  FryCheck,
} from 'src/types/breeding';
import { Fish } from 'src/types/fish';
import { Tank, TankStock } from 'src/types/tank';
import {
  batchCount,
  matchesPairTank,
  pairFryHistory,
  legacyFryRows,
  PairTankFilter,
  countLabels,
  daysSince,
  pairPerformance,
  isTrial,
  trialStatus,
  pairEndLabels,
  productionTasks,
  visibleProductionTasks,
  effectiveFirstCheck,
  effectiveGrowout,
} from 'src/utils/breeding';
import { calendarDay, displayDate, inPeriod } from 'src/utils/reportPeriod';

const stages = { eggs: 'Yumurta', growing: 'Büyütme', ready: 'Satışa hazır', closed: 'Kapalı' };
const actions: Record<BatchAction, string> = {
  count: 'Sayım',
  loss: 'Kayıp',
  transfer: 'Tank değiştir',
  swim: 'Serbest yüzüş',
  ready: 'Satışa hazır',
  close: 'Partiyi kapat',
  split: 'Boylama / böl',
  stock: 'Satış stokuna aktar',
  merge: 'Partileri birleştir',
  check: 'İlk kontrol sonucu',
  growout: 'İlk büyütmeye çıkış',
  correctCheck: 'İlk kontrol sayımını düzelt',
  correctGrowout: 'Büyütmeye çıkış sayımını düzelt',
};
type Mode = 'pair' | 'spawn' | 'endPair' | 'replaceMale' | 'replaceFemale' | BatchAction;
export type Editor = { mode: Mode; pair?: BreedingPair; batch?: FryBatch; id: string };
type Data = {
  pairs: BreedingPair[];
  batches: FryBatch[];
  events: SpawnEvent[];
  tanks: Tank[];
  availableTanks: Tank[];
  openBatches: FryBatch[];
  fishes: Fish[];
  stocks: TankStock[];
  taskStates: ProductionTaskState[];
};
const empty: Data = {
  pairs: [],
  batches: [],
  events: [],
  tanks: [],
  availableTanks: [],
  openBatches: [],
  fishes: [],
  stocks: [],
  taskStates: [],
};
const stageName = (batch: FryBatch) => stages[batch.stage] || 'Bilinmeyen';
function legacyDisplayDate(value: unknown) {
  if (typeof value === 'string' || value instanceof Date) return displayDate(value);
  if (value && typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function') {
    try {
      return displayDate(value.toDate());
    } catch {
      return '—';
    }
  }
  return '—';
}
function age(day: string | null | undefined) {
  const n = daysSince(day);
  return n == null ? '—' : n + ' gün';
}
export default function BreedingPage({ view }: { view: 'pairs' | 'fry' | 'work' }) {
  const narrow = useMediaQuery('(max-width: 760px)');
  const [fullPairs, setFullPairs] = useState(false);
  const compact = view === 'pairs' && narrow && !fullPairs;
  const [data, setData] = useState<Data>(empty);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navState = useLocation().state;
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [tankFilter, setTankFilter] = useState<PairTankFilter>('');
  const [intakeOpen, setIntakeOpen] = useState(false);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [trialPair, setTrialPair] = useState<BreedingPair>();
  const [returnPair, setReturnPair] = useState<BreedingPair>();
  const [taskEditor, setTaskEditor] = useState<{ task: ProductionTask; status: ProductionTaskState['status'] }>();
  const [showHandled, setShowHandled] = useState(false);
  const { period } = usePeriod();
  const pageCursor = useRef<QueryDocumentSnapshot>();
  const generation = useRef(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const navigate = useNavigate();
  const load = useCallback(async () => {
    const request = ++generation.current;
    setLoading(true);
    setLoadingMore(false);
    try {
      const [pairs, batchPage, events, inventory, fishes, openBatches, taskStates] = await Promise.all([
        breedingService.getPairs(),
        view === 'fry'
          ? Promise.all([breedingService.getBatchesPage(period), breedingService.getUndatedBatches()]).then(
              ([page, undated]) => ({
                ...page,
                rows: [...new Map([...undated, ...page.rows].map((b) => [b.id, b])).values()],
              }),
            )
          : breedingService.getBatches().then((rows) => ({ rows, cursor: undefined, hasMore: false })),
        breedingService.getEvents(),
        tankService.getInventoryView(),
        fishService.getAllFishes(),
        breedingService.getOpenBatches(),
        view === 'work' ? productionTaskService.getStates() : Promise.resolve([]),
      ]);
      if (request !== generation.current) return;
      pageCursor.current = batchPage.cursor;
      setHasMore(batchPage.hasMore);
      const { tanks, stocks, published } = inventory;
      const planned = published ? new Set(published.plan.tanks.map((t) => t.id)) : undefined;
      const availableTanks = tanks.filter((t) => t.isActive && (!planned || planned.has(t.id!)));
      setData({
        pairs,
        batches: batchPage.rows,
        events,
        tanks,
        availableTanks,
        openBatches,
        fishes,
        stocks,
        taskStates,
      });
      setError('');
    } catch (e) {
      if (request === generation.current) setError(e instanceof Error ? e.message : 'Üretim kayıtları yüklenemedi.');
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }, [view, period]);
  const pairReason = useDeleteBlocks('pair', data.pairs);
  const batchReason = useDeleteBlocks('batch', data.batches);
  const legacyReason = useDeleteBlocks('spawn', data.events);
  const pairDelete = useBulkDelete<BreedingPair>(
    (p) => 'Çift ' + p.pairCode,
    (ids) => deleteRecords('pair', ids),
    load,
  );
  const batchDelete = useBulkDelete<FryBatch>(
    (b) => b.pairCode + ' · ' + b.fishTypeName,
    (ids) => deleteRecords('batch', ids),
    load,
  );
  const legacyDelete = useBulkDelete<SpawnEvent>(
    (e) => 'Eski yumurta kaydı ' + e.id.slice(0, 8),
    (ids) => deleteRecords('spawn', ids),
    load,
  );
  async function moreBatches() {
    if (loadingMore || loading || !hasMore) return;
    const request = generation.current;
    setLoadingMore(true);
    try {
      const page = await breedingService.getBatchesPage(period, pageCursor.current);
      if (request !== generation.current) return;
      pageCursor.current = page.cursor;
      setHasMore(page.hasMore);
      setData((old) => ({
        ...old,
        batches: [...new Map([...old.batches, ...page.rows].map((b) => [b.id, b])).values()],
      }));
      setError('');
    } catch (e) {
      if (request === generation.current) setError(e instanceof Error ? e.message : 'Sonraki sayfa yüklenemedi.');
    } finally {
      if (request === generation.current) setLoadingMore(false);
    }
  }
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    setQuery(view !== 'work' ? navState?.pairCode || '' : '');
    setStatus('');
    setTankFilter('');
    setEditor(null);
  }, [view, navState?.pairCode]);
  const tankName = (id?: string | null, slot?: string) =>
    id
      ? locationName(
          data.tanks.find((t) => t.id === id),
          slot,
        )
      : 'Atanmadı';
  const pairTankName = (p: BreedingPair) => tankName(p.tankId, p.sectionId);
  const sourceName = (b: FryBatch) =>
    b.sourceTankLabel || (b.sourceBatchIds?.length ? 'Karışık / bilinmiyor' : 'Bilinmiyor');
  const routeName = (b: FryBatch) => sourceName(b) + ' → ' + tankName(b.tankId, b.sectionId);
  const taskLocation = (t: ProductionTask) => {
    const b = data.batches.find((b) => b.id === t.batchId);
    const p = data.pairs.find((p) => p.id === t.pairId);
    return b ? routeName(b) : p ? pairTankName(p) : '—';
  };
  const pairs = data.pairs
    .filter(
      (p) =>
        matchesSearch(
          query,
          p.pairCode,
          p.maleFishName,
          p.femaleFishName,
          locationName(
            data.tanks.find((t) => t.id === p.tankId),
            p.sectionId,
          ),
        ) &&
        (!status || (p.isActive ? 'active' : 'inactive') === status) &&
        matchesPairTank(p, tankFilter),
    )
    .sort(
      (a, b) =>
        Number(!a.tankId) - Number(!b.tankId) ||
        pairTankName(a).localeCompare(pairTankName(b), 'tr', { numeric: true }) ||
        a.pairCode.localeCompare(b.pairCode, 'tr', { numeric: true }),
    );
  const batches = data.batches
    .filter(
      (b) =>
        b.schemaVersion === 1 &&
        inPeriod(b.eggCollectedOn || b.intakeOn, period) &&
        matchesSearch(
          query,
          b.pairCode,
          b.fishTypeName,
          b.id,
          sourceName(b),
          tankName(b.tankId, b.sectionId),
          routeName(b),
        ) &&
        (!status || b.stage === status),
    )
    .sort((a, b) => (b.eggCollectedOn || b.intakeOn || '').localeCompare(a.eggCollectedOn || a.intakeOn || ''));
  const listed = batches.filter((b) => b.stage !== 'closed');
  const lastEgg = (pairId: string) =>
    data.events
      .filter((e) => e.schemaVersion === 1 && e.pairId === pairId && e.eggCollectedOn)
      .map((e) => e.eggCollectedOn!)
      .sort()
      .slice(-1)[0];
  const open = (mode: Mode, pair?: BreedingPair, batch?: FryBatch) =>
    setEditor({ mode, pair, batch, id: breedingService.newId() });
  const legacyEvents = data.events.filter((e) => e.schemaVersion !== 1).length;
  const legacyRows = legacyFryRows(data.events, data.pairs, query, period, status === 'legacy' ? tankFilter : '');
  const legacyOnly = view === 'fry' && status === 'legacy';
  if (view === 'work') {
    const rawTasks = productionTasks(data.batches, data.pairs);
    const tasks = (showHandled ? rawTasks : visibleProductionTasks(rawTasks, data.taskStates)).filter((t) =>
      matchesSearch(query, t.pairCode, t.label, taskLocation(t)),
    );
    return (
      <Box sx={{ p: 3 }}>
        <h1>İş takibi</h1>
        <p>Yavru kontrolü 4–7 gün; deneme çiftlerinde 20, 30 ve 40. gün. Sonuç girilmeyen kayıt başarısız sayılmaz.</p>
        {error && <Alert severity="error">{error}</Alert>}
        <Button disabled={loading} onClick={load}>
          Yenile
        </Button>
        <Box sx={{ display: 'flex', gap: 1, my: 2, flexWrap: 'wrap' }}>
          <TextField label="İşlerde ara" size="small" value={query} onChange={(e) => setQuery(e.target.value)} />
          <Button aria-pressed={showHandled} onClick={() => setShowHandled((v) => !v)}>
            {showHandled ? 'Yalnız bekleyenler' : 'Ertelenen / tamamlanan işleri göster'}
          </Button>
        </Box>
        <RecordTable
          rows={tasks}
          columns={[
            ['İş', (t) => t.label],
            ['Tank', taskLocation],
            ['Son işlem notu', (t) => data.taskStates.find((s) => s.taskId === t.id)?.note || '—'],
            ['Geçen süre', (t) => (t.age == null ? '—' : `${t.age} gün`)],
            [
              'Durum',
              (t) => {
                const state = data.taskStates.find((s) => s.taskId === t.id);
                if (t.trialDay === 40) return 'Karar gerekli';
                return state?.status === 'done'
                  ? 'İnceleme tamamlandı'
                  : state?.status === 'snoozed'
                    ? 'Ertelendi · ' + displayDate(state.until)
                    : t.overdue
                      ? 'Kontrol bekliyor'
                      : 'Kontrol zamanı';
              },
            ],
          ]}
          actions={(t) => (
            <>
              <Button
                onClick={() =>
                  t.kind === 'check'
                    ? open(
                        'check',
                        undefined,
                        data.batches.find((b) => b.id === t.batchId),
                      )
                    : navigate('/breeding-pairs', { state: { pairCode: t.pairCode } })
                }
              >
                {t.kind === 'check' ? 'Sonucu gir' : 'Çiftlere git'}
              </Button>
              {t.trialDay !== 40 && (
                <Button onClick={() => setTaskEditor({ task: t, status: 'snoozed' })}>Ertele</Button>
              )}
              {t.kind === 'review' && t.trialDay !== 40 && (
                <Button onClick={() => setTaskEditor({ task: t, status: 'done' })}>İncelemeyi tamamla</Button>
              )}
              {data.taskStates.some((s) => s.taskId === t.id && s.status !== 'open') && (
                <Button onClick={() => setTaskEditor({ task: t, status: 'open' })}>Yeniden aç</Button>
              )}
            </>
          )}
        />
        {!loading && !tasks.length && !error && (
          <Alert severity="success">{query ? 'Aramana uyan bekleyen iş yok.' : 'Bekleyen üretim kontrolü yok.'}</Alert>
        )}
        {taskEditor && (
          <ProductionTaskDialog
            {...taskEditor}
            close={() => setTaskEditor(undefined)}
            done={() => {
              setTaskEditor(undefined);
              void load();
            }}
          />
        )}
        {editor && (
          <BreedingEditor
            key={editor.id}
            editor={editor}
            data={data}
            close={() => setEditor(null)}
            done={() => {
              setEditor(null);
              void load();
            }}
          />
        )}
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      {error && (
        <Alert severity="error" action={<Button onClick={load}>Tekrar dene</Button>}>
          {error}
        </Alert>
      )}
      {view === 'fry' && !legacyOnly && (
        <Alert severity="info" sx={{ mb: 2 }}>
          {data.batches.length} parti yüklendi. Arama, liste ve analiz yalnız yüklenen kayıtları kapsar.
          {hasMore ? (
            <Button disabled={loadingMore || loading} onClick={moreBatches}>
              {loadingMore ? 'Yükleniyor…' : 'Sonraki 50 partiyi yükle'}
            </Button>
          ) : (
            ' Seçilen dönemin tüm partileri yüklendi.'
          )}
        </Alert>
      )}
      <Workspace
        title={view === 'pairs' ? 'Damızlık çiftler' : 'Yavru takibi'}
        label={view === 'pairs' ? 'Üretim dönemi' : legacyOnly ? 'Eski kayıt tarihi' : 'Yumurta alma tarihi'}
        loading={loading}
        count={view === 'pairs' ? pairs.length : batches.length + (legacyOnly || !status ? legacyRows.length : 0)}
        action={
          view === 'pairs' ? (
            <Button variant="contained" startIcon={<Add />} onClick={() => open('pair')}>
              Yeni çift
            </Button>
          ) : (
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              <Button variant="outlined" onClick={() => navigate('/breeding-pairs')}>
                Çiftten yumurta kaydet
              </Button>
              <Button variant="contained" startIcon={<Add />} onClick={() => setIntakeOpen(true)}>
                Yavru / kuluçka ekle
              </Button>
            </Box>
          )
        }
        filters={
          compact ? (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <TextField
                fullWidth
                size="small"
                type="search"
                label="Tank veya tür ara"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <Button onClick={() => setFullPairs(true)}>Detaylı</Button>
            </Box>
          ) : (
            <FilterBar
              singleRow
              query={query}
              setQuery={setQuery}
              active={Number(!!status) + Number((view === 'pairs' || legacyOnly) && !!tankFilter)}
              clear={() => {
                setStatus('');
                setTankFilter('');
              }}
            >
              {view === 'pairs' && narrow && (
                <Button
                  onClick={() => {
                    setStatus('');
                    setTankFilter('');
                    setFullPairs(false);
                  }}
                >
                  Tek satır
                </Button>
              )}
              <select
                aria-label="Durum"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  if (view === 'fry') setTankFilter('');
                }}
              >
                <option value="">Tüm durumlar</option>
                {view === 'pairs'
                  ? [
                      <option key="a" value="active">
                        Aktif
                      </option>,
                      <option key="p" value="inactive">
                        Pasif
                      </option>,
                    ]
                  : [
                      ...Object.entries(stages).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      )),
                      ...(legacyEvents
                        ? [
                            <option key="legacy" value="legacy">
                              Eski yavrulama kayıtları ({legacyEvents})
                            </option>,
                          ]
                        : []),
                    ]}
              </select>
              {(view === 'pairs' || legacyOnly) && (
                <select
                  aria-label="Tank durumu"
                  value={tankFilter}
                  onChange={(e) => setTankFilter(e.target.value as PairTankFilter)}
                >
                  <option value="">Tüm tank durumları</option>
                  <option value="assigned">Tankı atanmış çiftler</option>
                  <option value="unassigned">
                    Tankı atanmamış çiftler ({data.pairs.filter((p) => matchesPairTank(p, 'unassigned')).length})
                  </option>
                </select>
              )}
            </FilterBar>
          )
        }
        summary={
          <Summary
            items={
              view === 'pairs'
                ? [
                    ['Çift', pairs.length],
                    ['Aktif', pairs.filter((p) => p.isActive && !isTrial(p)).length],
                    ['Deneme', pairs.filter((p) => p.isActive && isTrial(p)).length],
                  ]
                : legacyOnly
                  ? [
                      ['Eski kayıt', legacyRows.length],
                      ['Silinebilir', legacyRows.filter((r) => !legacyReason(r.event)).length],
                    ]
                  : [
                      ['Açık parti', listed.length],
                      [
                        'Net adet',
                        listed
                          .filter((b) => b.countKind === 'exact')
                          .reduce((n, b) => n + (b.quantity || 0), 0)
                          .toLocaleString('tr-TR'),
                      ],
                      [
                        'Tahmini adet',
                        '≈ ' +
                          listed
                            .filter((b) => b.countKind === 'estimated')
                            .reduce((n, b) => n + (b.quantity || 0), 0)
                            .toLocaleString('tr-TR'),
                      ],
                      ['Sayılmamış parti', listed.filter((b) => b.countKind === 'unknown').length],
                    ]
            }
          />
        }
        series={
          view === 'pairs'
            ? [
                group('Çift durumu', pairs, (p) => (p.isActive ? (isTrial(p) ? 'Deneme' : 'Aktif') : 'Pasif')),
                group('Erkek türü', pairs, (p) => p.maleFishName),
                group(
                  'Serbest yüzüş gözlenen yumurtalar',
                  pairs.filter((p) => !isTrial(p)),
                  (p) => pairTankName(p) + ' · ' + p.pairCode,
                  (p) => pairPerformance(p.id, data.batches, period, p).swimming,
                  false,
                ),
                group(
                  'Büyütmeye çıkan · net',
                  pairs.filter((p) => !isTrial(p)),
                  (p) => pairTankName(p) + ' · ' + p.pairCode,
                  (p) => pairPerformance(p.id, data.batches, period, p).exact,
                  false,
                ),
                group(
                  'Büyütmeye çıkan · tahmini',
                  pairs.filter((p) => !isTrial(p)),
                  (p) => pairTankName(p) + ' · ' + p.pairCode,
                  (p) => pairPerformance(p.id, data.batches, period, p).estimated,
                  false,
                ),
              ]
            : legacyOnly
              ? [group('Eski kayıt · çift', legacyRows, (row) => row.pair?.pairCode || 'Bilinmiyor')]
              : [
                  group('Aşama · parti sayısı', batches, stageName),
                  group(
                    'Net yavru · tür',
                    listed.filter((b) => b.countKind === 'exact'),
                    (b) => b.fishTypeName,
                    (b) => b.quantity || 0,
                    false,
                  ),
                  group(
                    'Tahmini yavru · tür',
                    listed.filter((b) => b.countKind === 'estimated'),
                    (b) => b.fishTypeName,
                    (b) => b.quantity || 0,
                    false,
                  ),
                ]
        }
      >
        {!!legacyEvents && (
          <Alert severity="info" sx={{ mb: 2 }}>
            {legacyEvents} eski yavrulama kaydı mevcut.
            {view === 'fry' && !legacyOnly && (
              <Button
                size="small"
                onClick={() => {
                  setStatus('legacy');
                  setTankFilter('');
                }}
              >
                Eski kayıtları göster
              </Button>
            )}
          </Alert>
        )}
        {compact ? (
          <Box>
            {pairs.map((p) => (
              <Box
                key={p.id}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  borderBottom: '1px solid',
                  borderColor: 'divider',
                  gap: 1,
                  minHeight: 48,
                }}
              >
                <Button
                  sx={{ minWidth: 0, flex: 1, justifyContent: 'flex-start', gap: 1 }}
                  onClick={() => open('pair', p)}
                >
                  <b>{pairTankName(p)}</b>
                  <Box
                    component="span"
                    sx={{ color: 'text.secondary', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                  >
                    {p.isActive ? '' : 'Pasif · '}
                    {p.maleFishName === p.femaleFishName ? p.maleFishName : p.maleFishName + ' / ' + p.femaleFishName}
                  </Box>
                </Button>
                <Button disabled={!p.isActive} onClick={() => open('spawn', p)}>
                  + Yavru al
                </Button>
              </Box>
            ))}
            {!loading && !pairs.length && 'Eşleşen çift yok.'}
          </Box>
        ) : view === 'pairs' ? (
          <RecordTable
            key={JSON.stringify(['pairs', query, status, tankFilter])}
            rows={pairs}
            columns={[
              ['Tank', (p) => <b>{pairTankName(p)}</b>, pairTankName],
              ['Erkek', (p) => p.maleFishName],
              ['Dişi', (p) => p.femaleFishName],
              ['Son yumurta', (p) => displayDate(lastEgg(p.id))],
              [
                'Durum',
                (p) => (p.isActive ? trialStatus(p) || 'Aktif' : p.endReason ? pairEndLabels[p.endReason] : 'Pasif'),
              ],
              [
                'İlk kontrol',
                (p) => {
                  if (isTrial(p)) return 'Deneme dönemi';
                  const m = pairPerformance(p.id, data.batches, period, p);
                  return `${m.swimming}/${m.checked} serbest yüzüş · ${m.pending} sonuç bekliyor`;
                },
              ],
              [
                'Büyütmeye çıkan',
                (p) => {
                  if (isTrial(p)) return 'Deneme dönemi';
                  const m = pairPerformance(p.id, data.batches, period, p);
                  return `${m.exact.toLocaleString('tr-TR')} net · ≈ ${m.estimated.toLocaleString('tr-TR')}`;
                },
              ],
            ]}
            actions={(p) => (
              <>
                <IconButton
                  aria-label={pairTankName(p) + ' yumurta kaydı'}
                  title="Yumurta aldım"
                  disabled={!p.isActive}
                  onClick={() => open('spawn', p)}
                >
                  <Add />
                </IconButton>
                {p.isActive && (!p.trialStartedOn || isTrial(p)) && (
                  <RowActionMenu
                    items={[{ label: isTrial(p) ? 'Üretime al' : 'Deneme başlat', onClick: () => setTrialPair(p) }]}
                  />
                )}
                <RecordActions
                  edit={() => open('pair', p)}
                  remove={() => pairDelete.remove([p])}
                  removeReason={pairReason(p)}
                />
              </>
            )}
            bulk={{ ...pairDelete, reason: pairReason }}
            detail={(p) => (
              <>
                <p>
                  Çift kodu: {p.pairCode}
                  {p.notes ? ' · ' + p.notes : ''}
                </p>
                {p.trialStartedOn && (
                  <p>
                    Deneme: {displayDate(p.trialStartedOn)}
                    {p.trialConfirmedOn
                      ? ' · Üretime alındı: ' + displayDate(p.trialConfirmedOn)
                      : ' · ' + trialStatus(p)}
                    {p.trialNote ? ' · ' + p.trialNote : ''}
                  </p>
                )}
                {(() => {
                  const m = pairPerformance(p.id, data.batches, period, p);
                  return (
                    <p>
                      {m.checked}/{m.total} kaynak partide kontrol sonucu · {m.growoutCount} çıkış ölçümü · Serbest
                      yüzüşten büyütmeye {m.minAge == null ? '—' : `${m.minAge}–${m.maxAge} gün`}. Net ve tahmini
                      adetler ayrıdır; karışım sonrası kayıplar bu çifte yazılmaz.
                    </p>
                  );
                })()}
                {p.previousPairId && (
                  <p>
                    Önceki eşleşme · {data.pairs.find((x) => x.id === p.previousPairId)?.pairCode || p.previousPairId}
                  </p>
                )}
                {p.nextPairId && (
                  <p>Sonraki eşleşme · {data.pairs.find((x) => x.id === p.nextPairId)?.pairCode || p.nextPairId}</p>
                )}
                <PairHistory pair={p} />
                {(() => {
                  const history = pairFryHistory(p.id, data.batches, data.events);
                  return (
                    <Box sx={{ mt: 1, mb: 2 }}>
                      <strong>Yumurta ve yavru geçmişi · {history.batches.length + history.events.length}</strong>
                      {!history.batches.length && !history.events.length && <p>Kayıt yok.</p>}
                      {history.batches.map((b) => (
                        <Box key={b.id} sx={{ borderBottom: '1px solid #d4e1e9', py: 1 }}>
                          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
                            <span>
                              {displayDate(b.eggCollectedOn)} · {b.fishTypeName} · {stageName(b)} · {batchCount(b)}
                            </span>
                            {b.eggQuantity != null && (
                              <small>
                                Yumurta: {b.eggCountKind === 'estimated' ? '≈ ' : ''}
                                {b.eggQuantity}
                              </small>
                            )}
                            <strong>{routeName(b)}</strong>
                            <Button
                              size="small"
                              disabled={
                                b.schemaVersion !== 1 || (b.stage === 'closed' && !b.growoutCheckpoint && !b.firstCheck)
                              }
                              onClick={() =>
                                open(
                                  b.stage === 'closed'
                                    ? b.growoutCheckpoint
                                      ? 'correctGrowout'
                                      : 'correctCheck'
                                    : 'count',
                                  undefined,
                                  b,
                                )
                              }
                            >
                              İşlem
                            </Button>
                            <RecordActions remove={() => batchDelete.remove([b])} removeReason={batchReason(b)} />
                          </Box>
                          <LazyBatchHistory batch={b} tanks={data.tanks} />
                        </Box>
                      ))}
                      {history.events.map((e) => (
                        <Box
                          key={e.id}
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 1,
                            flexWrap: 'wrap',
                            py: 1,
                            borderBottom: '1px solid #d4e1e9',
                          }}
                        >
                          <span>
                            {e.schemaVersion === 1 ? 'Yumurta kaydı' : 'Eski yavrulama kaydı'} ·{' '}
                            {e.eggCollectedOn ? legacyDisplayDate(e.eggCollectedOn) : 'Tarih doğrulanmadı'} ·{' '}
                            {e.id.slice(0, 8)}
                            {e.createdAt && ' · Oluşturma: ' + legacyDisplayDate(e.createdAt)}
                            {e.date && ' · Eski tarih: ' + legacyDisplayDate(e.date)}
                            {typeof e.quantity === 'number' && ' · Eski adet: ' + e.quantity}
                          </span>
                          <RecordActions remove={() => legacyDelete.remove([e])} removeReason={legacyReason(e)} />
                        </Box>
                      ))}
                    </Box>
                  );
                })()}
                {p.isActive && (
                  <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 1 }}>
                    {p.sourceColonyStockId && <Button onClick={() => setReturnPair(p)}>Koloniye geri aktar</Button>}
                    <Button onClick={() => open('replaceMale', p)}>Erkeği değiştir</Button>
                    <Button onClick={() => open('replaceFemale', p)}>Dişiyi değiştir</Button>
                    <Button color="warning" onClick={() => open('endPair', p)}>
                      Eşleşmeyi kapat
                    </Button>
                  </Box>
                )}

                <Button
                  onClick={() => {
                    navigate('/fry-batches', { state: { pairCode: p.pairCode } });
                  }}
                >
                  Yavru takibine git
                </Button>
              </>
            )}
          />
        ) : legacyOnly ? null : (
          <RecordTable
            key={JSON.stringify(['batches', query, status, period])}
            rows={batches}
            columns={[
              ['Parti', (b) => b.id.slice(0, 8)],
              ['Kaynak → Güncel tank', routeName, routeName],
              ['Tür', (b) => b.fishTypeName],
              [
                'Yumurta alımı',
                (b) => (b.eggCollectedOn ? displayDate(b.eggCollectedOn) : 'Bilinmiyor'),
                (b) => b.eggCollectedOn,
              ],
              ['Geçen süre', (b) => (b.mixedAges ? 'Karışık yaş' : age(b.eggCollectedOn))],
              ['Serbest yüzüş yaşı', (b) => (b.mixedAges ? 'Karışık yaş' : age(b.freeSwimmingOn))],
              ['Adet', batchCount, (b) => b.quantity ?? -1],
              ['Sayım', (b) => countLabels[b.countKind]],
              ['Aşama', stageName],
            ]}
            actions={(b) => (
              <>
                <Button
                  size="small"
                  disabled={b.stage === 'closed' && !b.growoutCheckpoint && !b.firstCheck}
                  onClick={() =>
                    open(
                      b.stage === 'closed' ? (b.growoutCheckpoint ? 'correctGrowout' : 'correctCheck') : 'count',
                      undefined,
                      b,
                    )
                  }
                >
                  İşlem
                </Button>
                <RecordActions remove={() => batchDelete.remove([b])} removeReason={batchReason(b)} />
              </>
            )}
            bulk={{ ...batchDelete, reason: batchReason }}
            detail={(b) => (
              <>
                <p>
                  Çift kodu: {b.pairCode}
                  {b.notes ? ' · ' + b.notes : ''}
                </p>
                {effectiveFirstCheck(b) && (
                  <p>
                    {b.parentBatchId ? 'Kaynak partinin ilk kontrolü' : 'İlk kontrol'} ·{' '}
                    {displayDate(effectiveFirstCheck(b)!.date)} ·{' '}
                    {effectiveFirstCheck(b)!.outcome === 'swimming'
                      ? 'Serbest yüzüş gözlendi'
                      : 'Başarısız sonuç bildirildi'}{' '}
                    · {batchCount(effectiveFirstCheck(b)!)}
                  </p>
                )}
                {effectiveGrowout(b) && (
                  <p>
                    İlk büyütmeye çıkış · {displayDate(effectiveGrowout(b)!.date)} · {batchCount(effectiveGrowout(b)!)}
                  </p>
                )}
                {b.eggCollectedThrough && b.mixedAges && (
                  <p>
                    Kaynak yumurta tarih aralığı · {displayDate(b.eggCollectedOn)} –{' '}
                    {displayDate(b.eggCollectedThrough)}
                  </p>
                )}
                {b.sourceBatchIds && <p>Kaynak partiler · {b.sourceBatchIds.join(', ')}</p>}
                {b.eggQuantity != null && (
                  <p>
                    İlk yumurta sayımı · {b.eggCountKind === 'estimated' ? '≈ ' : ''}
                    {b.eggQuantity}
                  </p>
                )}
                {b.parentBatchId && <p>Ana parti · {b.parentBatchId}</p>}
                <BatchHistory batch={b} tanks={data.tanks} />
              </>
            )}
          />
        )}
        {view === 'fry' && (legacyOnly || (!status && legacyRows.length > 0)) && (
          <Box sx={{ mt: legacyOnly ? 0 : 3 }}>
            <h3>Eski yavrulama kayıtları · {legacyRows.length}</h3>
            {legacyOnly && period && (
              <small>Tarihi bilinmeyen kayıtları da görmek için dönem filtresini temizleyin.</small>
            )}
            <RecordTable
              key={JSON.stringify(['legacy', query, status, tankFilter, period])}
              rows={legacyRows}
              columns={[
                ['Çift', (r) => r.pair?.pairCode || 'Bilinmiyor', (r) => r.pair?.pairCode],
                ['Erkek', (r) => r.pair?.maleFishName || '—'],
                ['Dişi', (r) => r.pair?.femaleFishName || '—'],
                ['Çiftin tankı', (r) => (r.pair ? tankName(r.pair.tankId, r.pair.sectionId) : 'Bilinmiyor')],
                ['Kayıt tarihi', (r) => (r.day ? displayDate(r.day) : 'Bilinmiyor'), (r) => r.day],
                ['Eski adet', (r) => (typeof r.event.quantity === 'number' ? r.event.quantity : '—')],
                ['Kayıt', (r) => r.id.slice(0, 8)],
              ]}
              actions={(r) => (
                <RecordActions remove={() => legacyDelete.remove([r.event])} removeReason={legacyReason(r.event)} />
              )}
              bulk={{
                busy: legacyDelete.busy,
                remove: (rows) => legacyDelete.remove(rows.map((r) => r.event)),
                reason: (r) => legacyReason(r.event),
              }}
            />
          </Box>
        )}
        <Alert severity="info" sx={{ mt: 2 }}>
          Yavru partileri satış stokundan ayrı izlenir. Satış stokuna aktarım, parti adedini azaltır. Yumurta sayısı ve
          yavru sayısı aynı aşamanın ölçümü değildir. İlk kontrol uyarıları yeni oluşturulan partiler içindir; eski
          kayıtlara otomatik sonuç eklenmez.
        </Alert>
      </Workspace>
      {intakeOpen && (
        <UnassignedFryDialog
          tankOptions={fryTankOptions(data.availableTanks, data.stocks, data.pairs, data.openBatches)}
          fishes={data.fishes}
          close={() => setIntakeOpen(false)}
          done={() => {
            setIntakeOpen(false);
            setQuery('');
            setStatus('');
            void load();
          }}
        />
      )}
      {returnPair && (
        <ColonyReturnDialog
          pair={returnPair}
          close={() => setReturnPair(undefined)}
          done={() => {
            setReturnPair(undefined);
            void load();
          }}
        />
      )}
      {trialPair && (
        <PairTrialDialog
          pair={trialPair}
          tankLabel={pairTankName(trialPair)}
          close={() => setTrialPair(undefined)}
          done={() => {
            setTrialPair(undefined);
            void load();
          }}
        />
      )}
      {editor && (
        <BreedingEditor
          key={editor.id}
          editor={editor}
          data={data}
          close={() => setEditor(null)}
          done={() => {
            setEditor(null);
            void load();
          }}
        />
      )}
    </Box>
  );
}

export function BreedingEditor({
  editor,
  data,
  close,
  done,
}: {
  editor: Editor;
  data: Data;
  close: () => void;
  done: () => void;
}) {
  const [mode, setMode] = useState<Mode>(editor.mode);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const operation = useRef(editor.id);
  const [error, setError] = useState('');
  const pair = editor.pair,
    batch = editor.batch;
  const replacement = mode === 'replaceMale' || mode === 'replaceFemale';
  const lifecycle = replacement || mode === 'endPair';
  const pairFields = mode === 'pair' || replacement;
  const select = (options: { id: string; name: string }[], label: string, visible: boolean) =>
    fields.select(options, 'string', ['id', 'name']).label(label).meta({ visible });
  const schema = yup.object({
    pairCode: fields.text.label('Çift kodu').meta({ visible: pairFields }),
    maleFishId: select(
      data.fishes.map((f) => ({ id: f.id!, name: f.name })),
      'Erkek türü',
      pairFields,
    ),
    femaleFishId: select(
      data.fishes.map((f) => ({ id: f.id!, name: f.name })),
      'Dişi türü',
      pairFields,
    ),
    active: select(
      [
        { id: 'yes', name: 'Aktif' },
        { id: 'no', name: 'Pasif' },
      ],
      'Durum',
      mode === 'pair' && !pair,
    ),
    endReason: select(
      Object.entries(pairEndLabels)
        .filter(([id]) => !id.endsWith('replaced'))
        .map(([id, name]) => ({ id, name })),
      'Kapanış nedeni',
      mode === 'endPair',
    ),
    outcome: select(
      [
        { id: 'swimming', name: 'Çıktı · serbest yüzüş' },
        { id: 'pending', name: 'Henüz belli değil / tekrar kontrol' },
        { id: 'failed', name: 'Çıkmadı · partiyi kapat' },
      ],
      'Kontrol sonucu',
      mode === 'check',
    ),
    fishTypeId: select(
      data.fishes.map((f) => ({ id: f.id!, name: f.name })),
      'Yavru türü',
      mode === 'spawn',
    ),
    date: fields.text
      .label(
        mode === 'spawn'
          ? 'Yumurtayı aldığım gün'
          : lifecycle
            ? 'Değişim / kapanış günü'
            : mode === 'check'
              ? 'Kontrol günü'
              : mode === 'count'
                ? 'Sayım günü'
                : 'Serbest yüzüş başlangıcı',
      )
      .meta({
        type: SchemaInputType.date,
        visible: mode === 'spawn' || mode === 'swim' || lifecycle || mode === 'check' || mode === 'count',
      }),
    tankId: select(
      ['spawn', 'transfer', 'split', 'growout'].includes(mode)
        ? [
            ...(mode === 'spawn' && pair?.tankId
              ? [{ id: 'source-aquarium', name: 'Akvaryuma yumurtladı · kendi tankında' }]
              : []),
            ...fryTankOptions(data.availableTanks, data.stocks, data.pairs, data.openBatches),
          ]
        : locations(data.availableTanks),
      mode === 'spawn' ? 'Yumurta yeri / hedef tank' : 'Tank',
      pairFields || ['spawn', 'transfer', 'split', 'growout', 'stock'].includes(mode),
    ),
    quantity: fields.number
      .nullable()
      .label(
        mode === 'spawn' ? 'Yumurta adedi (isteğe bağlı)' : mode === 'count' ? 'Güncel toplam yavru adedi' : 'Adet',
      )
      .meta({
        visible: [
          'spawn',
          'count',
          'loss',
          'split',
          'stock',
          'check',
          'growout',
          'correctCheck',
          'correctGrowout',
        ].includes(mode),
      }),
    countKind: select(
      Object.entries(countLabels)
        .filter(([key]) => mode === 'spawn' || key !== 'unknown')
        .map(([id, name]) => ({ id, name })),
      'Sayım türü',
      ['spawn', 'count', 'check', 'growout', 'correctCheck', 'correctGrowout'].includes(mode),
    ),
    grade: select(
      grades.map((id) => ({ id, name: gradeLabel(id) })),
      'Boy grubu · yeni hedef',
      mode === 'stock',
    ),
    price: fields.number
      .nullable()
      .label('Tahmini satış fiyatı · TL (isteğe bağlı)')
      .meta({ visible: mode === 'stock' }),
    stockId: select(
      data.stocks
        .filter(
          (s) =>
            s.fishTypeId === batch?.fishTypeId &&
            !!s.estimated === (batch?.countKind === 'estimated') &&
            !s.unknown &&
            s.origin !== 'purchase' &&
            s.unitCost === 0 &&
            includedInSaleValue(s),
        )
        .map((s) => ({
          id: s.id!,
          name: (s.tankName || s.tankId) + ' · ' + stockLabel(s) + ' · ' + s.quantity + ' adet',
        })),
      'Hedef satış stoku',
      mode === 'stock',
    ),
    targetBatchId: select(
      data.batches
        .filter(
          (b) =>
            b.id !== batch?.id &&
            b.stage !== 'closed' &&
            b.fishTypeId === batch?.fishTypeId &&
            b.quantity != null &&
            batch.quantity != null &&
            b.countKind !== 'unknown' &&
            batch.countKind !== 'unknown' &&
            !!b.tankId &&
            b.tankId === batch.tankId &&
            data.tanks.some(
              (t) =>
                t.id === b.tankId &&
                t.isActive &&
                !!resolveSection(t, b.sectionId) &&
                resolveSection(t, b.sectionId)?.id === resolveSection(t, batch.sectionId)?.id,
            ),
        )
        .map((b) => ({ id: b.id, name: b.pairCode + ' · ' + b.id.slice(0, 8) + ' · ' + batchCount(b) })),
      'Hedef parti',
      mode === 'merge',
    ),
    notes: fields.textarea.label(mode.startsWith('correct') ? 'Düzeltme nedeni (zorunlu)' : 'Not').meta({ maxRows: 3 }),
  });
  type Values = yup.InferType<typeof schema>;
  const form = useForm<Values>({
    resolver: yupResolver(schema),
    defaultValues: {
      pairCode: replacement ? '' : pair?.pairCode || '',
      maleFishId: pair?.maleFishId || '',
      femaleFishId: pair?.femaleFishId || '',
      endReason: 'retired',
      outcome: batch?.freeSwimmingOn ? 'swimming' : 'pending',
      active: pair?.isActive === false ? 'no' : 'yes',
      fishTypeId: pair?.maleFishId || '',
      date: calendarDay(new Date()),
      tankId: pairFields
        ? locationKey(
            data.tanks.find((t) => t.id === pair?.tankId),
            pair?.sectionId,
          )
        : '',
      quantity:
        mode === 'correctCheck' && batch
          ? effectiveFirstCheck(batch)?.quantity
          : mode === 'correctGrowout' && batch
            ? effectiveGrowout(batch)?.quantity
            : mode === 'check'
              ? null
              : (batch?.quantity ?? null),
      countKind:
        mode === 'correctCheck' && batch
          ? effectiveFirstCheck(batch)?.countKind
          : mode === 'correctGrowout' && batch
            ? effectiveGrowout(batch)?.countKind
            : batch?.countKind === 'exact'
              ? 'exact'
              : mode === 'spawn'
                ? 'exact'
                : 'estimated',
      stockId: '',
      grade: 'Satış',
      price: null,
      targetBatchId: '',
      notes: pairFields ? pair?.notes || '' : '',
    },
  });
  const observationDate = form.watch('date');
  const timingWarning =
    batch &&
    ['count', 'check', 'swim'].includes(mode) &&
    observationDate &&
    ((batch.eggCollectedOn && observationDate < batch.eggCollectedOn) ||
      (batch.freeSwimmingOn && observationDate < batch.freeSwimmingOn));
  async function save(v: Values) {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setError('');
    try {
      if (
        mode === 'check' &&
        v.outcome === 'failed' &&
        !window.confirm('Bu parti çıkmadı olarak kapatılsın mı? Aynı tanktaki diğer kayıtlar korunur.')
      )
        return;
      if (mode === 'pair') {
        await breedingService.savePair(
          pair?.id || editor.id,
          {
            pairCode: v.pairCode,
            maleFishId: String(v.maleFishId || ''),
            femaleFishId: String(v.femaleFishId || ''),
            ...destination(String(v.tankId || '')),
            isActive: v.active === 'yes',
            notes: v.notes,
          },
          !pair,
        );
      } else if (lifecycle) {
        await breedingService.endPair(pair!.id, editor.id, {
          date: v.date,
          reason:
            mode === 'replaceMale'
              ? 'male_replaced'
              : mode === 'replaceFemale'
                ? 'female_replaced'
                : (v.endReason as PairEndReason),
          note: v.notes,
          ...(replacement
            ? {
                replacement: {
                  pairCode: v.pairCode,
                  maleFishId: String(v.maleFishId || ''),
                  femaleFishId: String(v.femaleFishId || ''),
                  ...destination(String(v.tankId || '')),
                  isActive: true,
                  notes: v.notes,
                },
              }
            : {}),
        });
      } else if (mode === 'spawn') {
        const eggQuantity = v.quantity ?? null;
        if (eggQuantity !== null && v.countKind === 'unknown')
          throw Error('Yumurta adedi girdiysen Net veya Tahmini sayım seç.');
        await breedingService.startBatch(editor.id, {
          pairId: pair!.id,
          fishTypeId: String(v.fishTypeId || ''),
          eggCollectedOn: v.date,
          countKind: eggQuantity === null ? 'unknown' : (v.countKind as CountKind),
          quantity: eggQuantity,
          ...(v.tankId === 'source-aquarium'
            ? { tankId: null, eggSite: 'aquarium' as const }
            : v.tankId
              ? destination(String(v.tankId))
              : { tankId: null }),
          notes: v.notes,
        });
      } else {
        const input: MovementInput = {
          type: mode as BatchAction,
          date: ['swim', 'check', 'count'].includes(mode) ? v.date || calendarDay(new Date()) : calendarDay(new Date()),
          note: v.notes,
          ...(mode === 'check' ? { outcome: v.outcome as FryCheck['outcome'] } : {}),
          ...(v.quantity != null && (mode !== 'check' || v.outcome === 'swimming') ? { quantity: v.quantity } : {}),
          countKind: v.countKind as CountKind,
          ...destination(String(v.tankId || '')),
          ...(mode === 'stock' ? { grade: String(v.grade || ''), ...(v.price != null ? { price: v.price } : {}) } : {}),
          stockId: String(v.stockId || ''),
          targetBatchId: String(v.targetBatchId || ''),
        };
        await breedingService.move(batch!.id, operation.current, input);
      }
      done();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Kayıt tamamlanamadı.');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }
  return (
    <Dialog
      className="bom-editor"
      open
      fullWidth
      maxWidth="sm"
      onClose={() => {
        if (!busy.current) close();
      }}
    >
      <DialogTitle>
        {lifecycle
          ? replacement
            ? 'Eşi değiştir · Yeni eşleşme'
            : 'Eşleşmeyi kapat'
          : mode === 'pair'
            ? pair
              ? 'Çifti düzenle'
              : 'Yeni çift'
            : mode === 'spawn'
              ? (pair!.tankId
                  ? locationName(
                      data.tanks.find((t) => t.id === pair!.tankId),
                      pair!.sectionId,
                    )
                  : 'Tanka atanmamış çift') + ' · Yumurta aldım'
              : 'Yavru partisi işlemi'}
      </DialogTitle>
      <DialogContent>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        {batch && (
          <>
            <p>
              {batch.sourceTankLabel || 'Kaynak bilinmiyor'} →{' '}
              {batch.tankId
                ? locationName(
                    data.tanks.find((t) => t.id === batch.tankId),
                    batch.sectionId,
                  )
                : 'Atanmadı'}{' '}
              · {batch.fishTypeName} · {batchCount(batch)}
            </p>
            {mode === 'count' && !batch.freeSwimmingOn && (
              <small>Serbest yüzüş tarihi bilinmiyorsa boş kalabilir; sayımı kaydedebilirsin.</small>
            )}
            <TextField
              select
              label="İşlem"
              fullWidth
              size="small"
              value={mode}
              disabled={saving}
              onChange={(e) => {
                setMode(e.target.value as Mode);
                setError('');
                operation.current = breedingService.newId();
                form.setValue(
                  'quantity',
                  e.target.value === 'correctCheck'
                    ? (effectiveFirstCheck(batch)?.quantity ?? null)
                    : e.target.value === 'correctGrowout'
                      ? (effectiveGrowout(batch)?.quantity ?? null)
                      : e.target.value === 'growout'
                        ? batch.quantity
                        : null,
                );
                form.setValue(
                  'countKind',
                  e.target.value === 'correctCheck'
                    ? effectiveFirstCheck(batch)?.countKind || 'estimated'
                    : e.target.value === 'correctGrowout'
                      ? effectiveGrowout(batch)?.countKind || 'estimated'
                      : batch.countKind === 'exact'
                        ? 'exact'
                        : 'estimated',
                );
                form.setValue('date', calendarDay(new Date()));
                form.setValue('tankId', '');
                form.setValue('targetBatchId', '');
                form.setValue('stockId', '');
                form.setValue('notes', '');
              }}
              sx={{ my: 2 }}
            >
              {Object.entries(actions)
                .filter(([id]) => batch.stage !== 'closed' || id.startsWith('correct'))
                .map(([id, name]) => (
                  <MenuItem
                    key={id}
                    value={id}
                    disabled={
                      id === 'correctCheck'
                        ? !batch.firstCheck || !!batch.parentBatchId || batch.firstCheck.outcome !== 'swimming'
                        : id === 'correctGrowout'
                          ? !batch.growoutCheckpoint
                          : false
                    }
                  >
                    {name}
                  </MenuItem>
                ))}
            </TextField>
          </>
        )}
        {timingWarning && (
          <Alert severity="warning" sx={{ mb: 1 }}>
            Tarih sırası farklı görünüyor. Kaydı yapabilirsin; yaşı doğrulanana kadar kontrol et.
          </Alert>
        )}
        {lifecycle && (
          <Alert severity="info" sx={{ mb: 2 }}>
            Eski eşleşme ve yavru geçmişi korunur. Eş değişiminde yeni ve farklı bir çift kodu gir. Aynı türde yeni eş
            de ayrı eşleşmedir; değişmeyen eşin türünü koru.
          </Alert>
        )}
        {mode === 'pair' && pair && (
          <Alert severity="info" sx={{ mb: 2 }}>
            Eş değişikliği için çift detayındaki Erkeği değiştir / Dişiyi değiştir işlemini kullan.
          </Alert>
        )}
        {mode.startsWith('correct') && (
          <Alert severity="info" sx={{ mb: 2 }}>
            Yalnız geçmiş ölçümün adet/sayım niteliği düzeltilir. İlk değer ve düzeltme nedeni geçmişte korunur. Güncel
            stok, tank, yumurta/serbest yüzüş tarihi ve gerçekleşmiş satışlar değişmez.
          </Alert>
        )}
        {mode === 'check' && (
          <Alert severity="info" sx={{ mb: 2 }}>
            Çıktıysa adet girebilirsin. Çıkmadı seçimi yalnız bu partiyi kapatır. Emin değilsen tekrar kontrolü seç.
          </Alert>
        )}
        {mode === 'growout' && (
          <Alert severity="info" sx={{ mb: 2 }}>
            Bu partinin tamamını ilk büyütmeye çıkarırken, karışımdan önce gözlediğin güncel adedi gir. Önceki tahminden
            fark otomatik kayıp değildir. Kısmi çıkışta önce partiyi böl; her bölümün çıkışını bir kez kaydet. Aynı
            tankta büyütmeye geçiyorsan mevcut tankı seçebilirsin.
          </Alert>
        )}
        {mode === 'spawn' && (
          <Alert severity="info" sx={{ mb: 2 }}>
            Yumurtalar çiftin akvaryumunda kalacaksa Akvaryuma yumurtladı seçeneğini seç. Melez çiftlerde yavru türünü
            kontrol et.
          </Alert>
        )}
        {mode === 'merge' && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            Aynı türde ve aynı tankta olan iki sayılmış parti birleştirilir. Kaynak parti kapanır, hedef partiye adet
            eklenir. Farklı yaşlar ve çiftler ayrı kaynak bağlantılarıyla korunur.
          </Alert>
        )}
        {mode === 'stock' && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            Girilen adet partiden düşer ve satış stokuna eklenir. Mevcut hedefi seçebilir veya hedefi boş bırakıp
            tank/bölme ve boy ile yeni stok açabilirsin. Net ve tahmini sayım niteliği korunur; yapay başlangıç adedi
            gerekmez.
          </Alert>
        )}
        {['transfer', 'split', 'growout', 'stock'].includes(mode) && (
          <VisualTarget
            tanks={data.availableTanks}
            options={
              mode === 'stock'
                ? locations(data.availableTanks)
                : fryTankOptions(data.availableTanks, data.stocks, data.pairs, data.openBatches)
            }
            value={String(form.watch('tankId') || '')}
            onChange={(id) => form.setValue('tankId', id, { shouldDirty: true, shouldValidate: true })}
            source={batch?.tankId ? batch.tankId + '|' + (batch.sectionId || 'main') : undefined}
          />
        )}
        <Form
          form={form}
          schema={schema}
          onSubmit={(e) => {
            e.preventDefault();
            void form.handleSubmit(save)();
          }}
        />
      </DialogContent>
      <DialogActions>
        <Button disabled={saving} onClick={close}>
          İptal
        </Button>
        <Button disabled={saving} variant="contained" onClick={form.handleSubmit(save)}>
          {saving ? 'Kaydediliyor…' : 'Kaydet'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function PairHistory({ pair }: { pair: BreedingPair }) {
  const [rows, setRows] = useState<PairLifecycleEvent[]>([]);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setError(false);
    breedingService
      .getPairHistory(pair.id)
      .then((value) => {
        if (active) setRows(value);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [pair, retry]);
  if (error)
    return (
      <Alert severity="warning">
        Eşleşme geçmişi yüklenemedi. <Button onClick={() => setRetry((n) => n + 1)}>Tekrar dene</Button>
      </Alert>
    );
  return (
    <>
      {rows
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((h) => (
          <p key={h.id}>
            {displayDate(h.date)} · {pairEndLabels[h.type]} · {h.note}
          </p>
        ))}
    </>
  );
}
function LazyBatchHistory({ batch, tanks }: { batch: FryBatch; tanks: Tank[] }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <details onToggle={(e) => setExpanded(e.currentTarget.open)}>
      <summary>Parti hareketleri</summary>
      {expanded && <BatchHistory batch={batch} tanks={tanks} />}
    </details>
  );
}
function BatchHistory({ batch, tanks }: { batch: FryBatch; tanks: Tank[] }) {
  const [rows, setRows] = useState<FryMovement[]>([]);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setError(false);
    breedingService
      .getMovements(batch.id)
      .then((value) => {
        if (active) setRows(value);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [batch, retry]);
  if (error)
    return (
      <Alert severity="warning">
        Parti geçmişi yüklenemedi. <Button onClick={() => setRetry((n) => n + 1)}>Tekrar dene</Button>
      </Alert>
    );
  return (
    <>
      {rows
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((m) => (
          <p key={m.id}>
            {displayDate(m.date)} · {m.type === 'start' ? 'Yumurta kaydı' : actions[m.type as BatchAction] || m.type}
            {m.quantity !== undefined ? ' · ' + (m.countKind === 'estimated' ? '≈ ' : '') + m.quantity + ' adet' : ''}
            {m.previousCheckpoint &&
              m.correctedCheckpoint &&
              ` · önce ${batchCount(m.previousCheckpoint)} → sonra ${batchCount(m.correctedCheckpoint)}`}
            {m.tankId &&
              ' · ' +
                locationName(
                  tanks.find((t) => t.id === m.tankId),
                  m.sectionId,
                )}
            {m.timingWarning && ' · Tarih sırası kontrol edilmeli'}
            {m.note && ' · ' + m.note}
          </p>
        ))}
    </>
  );
}
