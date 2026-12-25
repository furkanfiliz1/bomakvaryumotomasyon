import { locations, destination, locationKey, locationName, stockLabel, resolveSection } from '../../utils/partitions';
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
import { useNavigate } from 'react-router-dom';
import { Form } from '@components';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import yup from '@validation';
import * as fields from 'src/components/common/Form/schemas/_common';
import { SchemaInputType } from 'src/components/common/Form/enums';
import { FilterBar, Summary, Workspace, group, matchesSearch, usePeriod } from 'src/components/Workspace';
import { RecordActions, RecordTable } from 'src/components/shared/RecordTable';
import { breedingService, BatchAction, MovementInput } from 'src/services/breedingService';
import { fishService } from 'src/services/fishService';
import { tankService } from 'src/services/tankService';
import { BreedingPair, CountKind, FryBatch, FryMovement, SpawnEvent } from 'src/types/breeding';
import { Fish } from 'src/types/fish';
import { Tank, TankStock } from 'src/types/tank';
import { batchCount, countLabels, daysSince } from 'src/utils/breeding';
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
};
type Mode = 'pair' | 'spawn' | BatchAction;
type Editor = { mode: Mode; pair?: BreedingPair; batch?: FryBatch; id: string };
type Data = {
  pairs: BreedingPair[];
  batches: FryBatch[];
  movements: FryMovement[];
  events: SpawnEvent[];
  tanks: Tank[];
  fishes: Fish[];
  stocks: TankStock[];
};
const empty: Data = { pairs: [], batches: [], movements: [], events: [], tanks: [], fishes: [], stocks: [] };
const stageName = (batch: FryBatch) => stages[batch.stage] || 'Bilinmeyen';
function age(day: string | null | undefined) {
  const n = daysSince(day);
  return n == null ? '—' : n + ' gün';
}
export default function BreedingPage({ view }: { view: 'pairs' | 'fry' }) {
  const [data, setData] = useState<Data>(empty);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [editor, setEditor] = useState<Editor | null>(null);
  const { period } = usePeriod();
  const navigate = useNavigate();
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [pairs, batches, movements, events, tanks, fishes, stocks] = await Promise.all([
        breedingService.getPairs(),
        breedingService.getBatches(),
        breedingService.getMovements(),
        breedingService.getEvents(),
        tankService.getAllTanks(),
        fishService.getAllFishes(),
        tankService.getAllTankStocks(),
      ]);
      setData({ pairs, batches, movements, events, tanks, fishes, stocks });
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Üretim kayıtları yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    setQuery('');
    setStatus('');
    setEditor(null);
  }, [view]);
  const pairs = data.pairs
    .filter(
      (p) =>
        inPeriod(p.createdAt, period) &&
        matchesSearch(query, p.pairCode, p.maleFishName, p.femaleFishName) &&
        (!status || (p.isActive ? 'active' : 'inactive') === status),
    )
    .sort((a, b) => a.pairCode.localeCompare(b.pairCode, 'tr', { numeric: true }));
  const batches = data.batches
    .filter(
      (b) =>
        b.schemaVersion === 1 &&
        inPeriod(b.eggCollectedOn, period) &&
        matchesSearch(query, b.pairCode, b.fishTypeName, b.id) &&
        (!status || b.stage === status),
    )
    .sort((a, b) => b.eggCollectedOn.localeCompare(a.eggCollectedOn));
  const listed = batches.filter((b) => b.stage !== 'closed');
  const tankName = (id?: string | null, slot?: string) =>
    id
      ? locationName(
          data.tanks.find((t) => t.id === id),
          slot,
        )
      : 'Atanmadı';
  const lastEgg = (pairId: string) =>
    data.events
      .filter((e) => e.schemaVersion === 1 && e.pairId === pairId && e.eggCollectedOn)
      .map((e) => e.eggCollectedOn!)
      .sort()
      .slice(-1)[0];
  const open = (mode: Mode, pair?: BreedingPair, batch?: FryBatch) =>
    setEditor({ mode, pair, batch, id: breedingService.newId() });
  const legacyEvents = data.events.filter((e) => e.schemaVersion !== 1).length;
  return (
    <Box sx={{ p: 3 }}>
      {error && (
        <Alert severity="error" action={<Button onClick={load}>Tekrar dene</Button>}>
          {error}
        </Alert>
      )}
      <Workspace
        title={view === 'pairs' ? 'Damızlık çiftler' : 'Yavru takibi'}
        label={view === 'pairs' ? 'Çift kayıt tarihi' : 'Yumurta alma tarihi'}
        loading={loading}
        count={view === 'pairs' ? pairs.length : batches.length}
        action={
          view === 'pairs' ? (
            <Button variant="contained" startIcon={<Add />} onClick={() => open('pair')}>
              Yeni çift
            </Button>
          ) : (
            <Button variant="contained" onClick={() => navigate('/breeding-pairs')}>
              Çiftten yumurta kaydet
            </Button>
          )
        }
        filters={
          <FilterBar query={query} setQuery={setQuery} active={Number(!!status)} clear={() => setStatus('')}>
            <TextField
              select
              size="small"
              label="Durum"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              sx={{ minWidth: 170 }}
            >
              <MenuItem value="">Tümü</MenuItem>
              {view === 'pairs'
                ? [
                    <MenuItem key="a" value="active">
                      Aktif
                    </MenuItem>,
                    <MenuItem key="p" value="inactive">
                      Pasif
                    </MenuItem>,
                  ]
                : Object.entries(stages).map(([key, label]) => (
                    <MenuItem key={key} value={key}>
                      {label}
                    </MenuItem>
                  ))}
            </TextField>
          </FilterBar>
        }
        summary={
          <Summary
            items={
              view === 'pairs'
                ? [
                    ['Çift', pairs.length],
                    ['Aktif', pairs.filter((p) => p.isActive).length],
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
                group('Çift durumu', pairs, (p) => (p.isActive ? 'Aktif' : 'Pasif')),
                group('Erkek türü', pairs, (p) => p.maleFishName),
              ]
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
            {legacyEvents} eski yavrulama kaydı mevcut. Alanları doğrulanana kadar yeni parti ve yaş hesaplarına dahil
            edilmiyor.
          </Alert>
        )}
        {view === 'pairs' ? (
          <RecordTable
            rows={pairs}
            columns={[
              ['Çift', (p) => p.pairCode, (p) => p.pairCode],
              ['Erkek', (p) => p.maleFishName],
              ['Dişi', (p) => p.femaleFishName],
              ['Tank', (p) => tankName(p.tankId, p.sectionId)],
              ['Son yumurta', (p) => displayDate(lastEgg(p.id))],
              ['Durum', (p) => (p.isActive ? 'Aktif' : 'Pasif')],
            ]}
            actions={(p) => (
              <>
                <IconButton
                  aria-label={'Çift ' + p.pairCode + ' yumurta kaydı'}
                  title="Yumurta aldım"
                  disabled={!p.isActive}
                  onClick={() => open('spawn', p)}
                >
                  <Add />
                </IconButton>
                <RecordActions edit={() => open('pair', p)} />
              </>
            )}
            detail={(p) => (
              <>
                <p>{p.notes || 'Not yok.'}</p>
                <Button
                  onClick={() => {
                    navigate('/fry-batches');
                  }}
                >
                  Yavru takibine git
                </Button>
              </>
            )}
          />
        ) : (
          <RecordTable
            rows={batches}
            columns={[
              ['Parti', (b) => b.id.slice(0, 8)],
              ['Çift', (b) => b.pairCode, (b) => b.pairCode],
              ['Tür', (b) => b.fishTypeName],
              ['Yumurta alımı', (b) => displayDate(b.eggCollectedOn), (b) => b.eggCollectedOn],
              ['Yumurta alımından beri', (b) => (b.mixedAges ? 'Karışık yaş' : age(b.eggCollectedOn))],
              ['Serbest yüzüş yaşı', (b) => (b.mixedAges ? 'Karışık yaş' : age(b.freeSwimmingOn))],
              ['Adet', batchCount, (b) => b.quantity ?? -1],
              ['Sayım', (b) => countLabels[b.countKind]],
              ['Tank', (b) => tankName(b.tankId, b.sectionId)],
              ['Aşama', stageName],
            ]}
            actions={(b) => (
              <Button size="small" disabled={b.stage === 'closed'} onClick={() => open('count', undefined, b)}>
                İşlem
              </Button>
            )}
            detail={(b) => (
              <>
                <p>{b.notes || 'Not yok.'}</p>
                {b.sourceBatchIds && <p>Kaynak partiler · {b.sourceBatchIds.join(', ')}</p>}
                {b.eggQuantity != null && (
                  <p>
                    İlk yumurta sayımı · {b.eggCountKind === 'estimated' ? '≈ ' : ''}
                    {b.eggQuantity}
                  </p>
                )}
                {b.parentBatchId && <p>Ana parti · {b.parentBatchId}</p>}
                {data.movements
                  .filter((m) => m.batchId === b.id)
                  .sort((a, c) => c.date.localeCompare(a.date))
                  .map((m) => (
                    <p key={m.id}>
                      {displayDate(m.date)} ·{' '}
                      {m.type === 'start' ? 'Yumurta kaydı' : actions[m.type as BatchAction] || m.type}
                      {m.quantity !== undefined ? ' · ' + m.quantity + ' adet' : ''}
                      {m.note && ' · ' + m.note}
                    </p>
                  ))}
              </>
            )}
          />
        )}
        <Alert severity="info" sx={{ mt: 2 }}>
          Yavru partileri satış stokundan ayrı izlenir. Satış stokuna aktarım, parti adedini azaltır. Yumurta sayısı ve
          yavru sayısı aynı aşamanın ölçümü değildir.
        </Alert>
      </Workspace>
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

function BreedingEditor({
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
  const select = (options: { id: string; name: string }[], label: string, visible: boolean) =>
    fields.select(options, 'string', ['id', 'name']).label(label).meta({ visible });
  const schema = yup.object({
    pairCode: fields.text.label('Çift kodu').meta({ visible: mode === 'pair' }),
    maleFishId: select(
      data.fishes.map((f) => ({ id: f.id!, name: f.name })),
      'Erkek türü',
      mode === 'pair',
    ),
    femaleFishId: select(
      data.fishes.map((f) => ({ id: f.id!, name: f.name })),
      'Dişi türü',
      mode === 'pair',
    ),
    active: select(
      [
        { id: 'yes', name: 'Aktif' },
        { id: 'no', name: 'Pasif' },
      ],
      'Durum',
      mode === 'pair',
    ),
    fishTypeId: select(
      data.fishes.map((f) => ({ id: f.id!, name: f.name })),
      'Yavru türü',
      mode === 'spawn',
    ),
    date: fields.text
      .label(mode === 'spawn' ? 'Yumurtayı aldığım gün' : 'Serbest yüzüş başlangıcı')
      .meta({ type: SchemaInputType.date, visible: mode === 'spawn' || mode === 'swim' }),
    tankId: select(locations(data.tanks), 'Tank', ['pair', 'spawn', 'transfer', 'split'].includes(mode)),
    quantity: fields.number
      .nullable()
      .label(
        mode === 'spawn' ? 'Yumurta adedi (isteğe bağlı)' : mode === 'count' ? 'Güncel toplam yavru adedi' : 'Adet',
      )
      .meta({ visible: ['spawn', 'count', 'loss', 'split', 'stock'].includes(mode) }),
    countKind: select(
      Object.entries(countLabels)
        .filter(([key]) => mode === 'spawn' || key !== 'unknown')
        .map(([id, name]) => ({ id, name })),
      'Sayım türü',
      mode === 'spawn' || mode === 'count',
    ),
    stockId: select(
      data.stocks
        .filter(
          (s) =>
            s.fishTypeId === batch?.fishTypeId &&
            !s.estimated &&
            !s.unknown &&
            s.origin !== 'purchase' &&
            s.unitCost === 0,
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
            b.freeSwimmingOn != null &&
            batch.freeSwimmingOn != null &&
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
    notes: fields.textarea.label('Not').meta({ maxRows: 3 }),
  });
  type Values = yup.InferType<typeof schema>;
  const form = useForm<Values>({
    resolver: yupResolver(schema),
    defaultValues: {
      pairCode: pair?.pairCode || '',
      maleFishId: pair?.maleFishId || '',
      femaleFishId: pair?.femaleFishId || '',
      active: pair?.isActive === false ? 'no' : 'yes',
      fishTypeId: pair?.maleFishId || '',
      date: calendarDay(new Date()),
      tankId:
        mode === 'pair'
          ? locationKey(
              data.tanks.find((t) => t.id === pair?.tankId),
              pair?.sectionId,
            )
          : '',
      quantity: batch?.quantity ?? null,
      countKind: batch?.countKind === 'exact' ? 'exact' : mode === 'spawn' ? 'unknown' : 'estimated',
      stockId: '',
      targetBatchId: '',
      notes: mode === 'pair' ? pair?.notes || '' : '',
    },
  });
  async function save(v: Values) {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setError('');
    try {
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
      } else if (mode === 'spawn') {
        await breedingService.startBatch(editor.id, {
          pairId: pair!.id,
          fishTypeId: String(v.fishTypeId || ''),
          eggCollectedOn: v.date,
          countKind: v.countKind as CountKind,
          quantity: v.quantity ?? null,
          ...(v.tankId ? destination(String(v.tankId)) : { tankId: null }),
          notes: v.notes,
        });
      } else {
        const input: MovementInput = {
          type: mode,
          date: mode === 'swim' ? v.date : calendarDay(new Date()),
          note: v.notes,
          ...(v.quantity != null ? { quantity: v.quantity } : {}),
          countKind: v.countKind as CountKind,
          ...destination(String(v.tankId || '')),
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
        {mode === 'pair'
          ? pair
            ? 'Çifti düzenle'
            : 'Yeni çift'
          : mode === 'spawn'
            ? 'Çift ' + pair!.pairCode + ' · Yumurta aldım'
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
              Çift {batch.pairCode} · {batch.fishTypeName} · {batchCount(batch)}
            </p>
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
                form.setValue('quantity', null);
                form.setValue('tankId', '');
                form.setValue('targetBatchId', '');
                form.setValue('stockId', '');
                form.setValue('notes', '');
              }}
              sx={{ my: 2 }}
            >
              {Object.entries(actions).map(([id, name]) => (
                <MenuItem key={id} value={id}>
                  {name}
                </MenuItem>
              ))}
            </TextField>
          </>
        )}
        {mode === 'spawn' && (
          <Alert severity="info" sx={{ mb: 2 }}>
            Bu tarih yumurta alma günüdür. Adet ve tankı daha sonra girebilirsin. Melez çiftlerde yavru türünü kontrol
            et.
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
            Girilen adet partiden düşülerek seçtiğin satış stokuna eklenir. Önce net sayım yapıp partiyi satışa hazır
            işaretle. Hedef kaydı Stok Yönetimi üzerinden oluşturabilirsin.
          </Alert>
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
