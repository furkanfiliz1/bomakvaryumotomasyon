import { useState, FormEvent } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton } from '@mui/material';
import { Add, DeleteOutline, ExpandMore, ExpandLess } from '@mui/icons-material';
import SearchSelect from '../../../components/shared/SearchSelect';
import { calendarDay } from '../../../utils/reportPeriod';
import { validDay } from '../../../utils/breeding';
import { gradePrice } from '../../../utils/saleSuggestions';
import {
  destination,
  grades,
  gradeLabel,
  locationName,
  locations,
  resolveSection,
  sectionName,
} from '../../../utils/partitions';
import { stockPurpose } from '../../../utils/stockPurpose';
import { receiveMany, EntryGroup } from '../../../services/stockMovementService';
import { newId } from '../../../services/layoutService';
import type { PairInput } from '../../../services/breedingService';
import type { StockPurpose, TankStock } from '../../../types/tank';
import type { StockDialogProps } from './StockDialog';
import { TankRiskPanel } from './TankRiskPanel';

type Row = {
  id: string;
  mode: 'stock' | 'pair' | 'colony';
  category: string;
  fishId: string;
  femaleId: string;
  grade: string;
  purpose: StockPurpose;
  count: 'estimated' | 'exact' | 'unknown';
  qty: string;
  origin: 'own' | 'purchase';
  cost: string;
  priceOverride: string | null;
  rememberPrice: boolean;
  pairCode: string;
  detailsOpen: boolean;
  fishSearch: string;
  trial: boolean;
  trialDate: string;
  size?: TankStock['size'];
};
function freshRow(category = ''): Row {
  return {
    id: newId(),
    mode: 'stock',
    category,
    fishId: '',
    femaleId: '',
    grade: 'Satış',
    purpose: 'sale',
    count: 'estimated',
    qty: '',
    origin: 'own',
    cost: '0',
    priceOverride: null,
    rememberPrice: false,
    pairCode: '',
    detailsOpen: false,
    fishSearch: '',
    trial: false,
    trialDate: calendarDay(new Date()),
  };
}
type Choice = { id: string; name: string; disabled?: boolean };
function Choices({
  label,
  options,
  value,
  onChange,
  three = false,
  compact = false,
  search,
}: {
  label: string;
  options: Choice[];
  value: string;
  onChange: (id: string) => void;
  three?: boolean;
  compact?: boolean;
  search?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.id === value);
  const collapsed = compact && !!selected && !open;
  return (
    <div className="aq-choice-field" role="group" aria-label={label}>
      {collapsed ? (
        <button type="button" className="aq-choice-summary" aria-expanded={false} onClick={() => setOpen(true)}>
          <span>{label}</span>
          <b>{selected.name}</b>
          <ExpandMore fontSize="small" />
        </button>
      ) : (
        <>
          <span className="aq-choice-label">{label}</span>
          {search}
          <div className={three ? 'aq-choice-grid three' : 'aq-choice-grid'}>
            {options.map((option) => (
              <button
                type="button"
                key={option.id}
                aria-pressed={value === option.id}
                disabled={option.disabled}
                onClick={() => {
                  onChange(option.id);
                  if (compact) setOpen(false);
                }}
              >
                {option.name}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
const counts = [
  { id: 'estimated', name: 'Tahmini' },
  { id: 'exact', name: 'Net' },
  { id: 'unknown', name: 'Sayılmadı' },
];
const purposes = [
  { id: 'sale', name: 'Satış' },
  { id: 'breeding', name: 'Üretim' },
];
const origins = [
  { id: 'own', name: 'Kendi üretim' },
  { id: 'purchase', name: 'Alış' },
];
export function StockEntryDialog({ task, geometry, occupancy, stocks, tanks, fishes, close, done }: StockDialogProps) {
  const [op, setOp] = useState(newId);
  // A saved stock row is a data-entry template only, never a source for a physical transfer.
  const copy = task.kind === 'add' ? task.source : undefined;
  const [rows, setRows] = useState<Row[]>(() => {
    if (!copy) return [freshRow()];
    const fish = fishes.find((f) => f.id === copy.fishTypeId);
    return [
      {
        ...freshRow(fish?.categoryId || 'uncategorized'),
        mode: copy.colony ? 'colony' : 'stock',
        fishId: copy.fishTypeId,
        grade: grades.includes(copy.grade || '') ? copy.grade! : '',
        size: copy.size,
        purpose: stockPurpose(copy),
        count: copy.unknown ? 'unknown' : copy.estimated ? 'estimated' : 'exact',
        qty: copy.unknown ? '' : String(copy.quantity),
        origin: copy.origin || (copy.unitCost ? 'purchase' : 'own'),
        cost: String(copy.unitCost || 0),
        priceOverride: copy.estimatedPrice == null ? null : String(copy.estimatedPrice),
      },
    ];
  });
  const [expanded, setExpanded] = useState<string | null>(rows[0].id);
  const [targetKey, setTargetKey] = useState(copy ? '' : task.target.id + '|' + task.slot);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const dest = destination(targetKey);
  const target = tanks.find((t) => t.id === dest.tankId);
  const section = resolveSection(target, dest.sectionId);
  const pairCode = [target?.code || target?.name, sectionName(target, dest.sectionId)].filter(Boolean).join('-');
  const sourceKey = copy
    ? copy.tankId +
      '|' +
      (resolveSection(
        tanks.find((t) => t.id === copy.tankId),
        copy.sectionId,
      )?.id || task.slot)
    : '';
  const options = locations(tanks).filter((o) => o.id !== sourceKey);
  const ordered = [...options].sort((a, b) => a.name.localeCompare(b.name, 'tr', { numeric: true }));
  const currentIndex = ordered.findIndex((o) => o.id === targetKey);
  const nextTarget = currentIndex >= 0 ? ordered[currentIndex + 1] : undefined;
  const categories = [
    ...new Map(fishes.map((f) => [f.categoryId || 'uncategorized', f.categoryName || 'Kategorisiz'])).entries(),
  ].map(([id, name]) => ({ id, name }));
  const allFishOptions = fishes.map((f) => ({ id: f.id!, name: [f.categoryName, f.name].filter(Boolean).join(' · ') }));
  const price = (r: Row) =>
    r.priceOverride ??
    String(
      gradePrice(
        fishes.find((f) => f.id === r.fishId),
        r.grade,
      ),
    );
  const qty = (r: Row) => (r.mode === 'pair' ? 2 : r.count === 'unknown' ? 0 : Math.max(0, Number(r.qty) || 0));
  const update = (id: string, patch: Partial<Row>) =>
    setRows((old) => old.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const addRow = () => {
    const row = freshRow(rows[rows.length - 1]?.category);
    setRows((old) => [...old, row]);
    setExpanded(row.id);
  };
  const removeRow = (id: string) => {
    const next = rows.filter((r) => r.id !== id);
    setRows(next);
    if (expanded === id) setExpanded(next[next.length - 1]?.id || null);
  };
  const net = rows
    .filter((r) => r.mode === 'pair' || r.count === 'exact')
    .reduce((n, r) => n + (r.fishId ? qty(r) : 0), 0);
  const estimated = rows
    .filter((r) => r.mode !== 'pair' && r.count === 'estimated')
    .reduce((n, r) => n + (r.fishId ? qty(r) : 0), 0);
  const preview: TankStock[] = [
    ...[...stocks, ...occupancy].filter(
      (s) => s.tankId === dest.tankId && section?.slots.includes(s.sectionId || 'main'),
    ),
    ...rows
      .filter((r) => r.fishId)
      .map((r) => ({
        ...dest,
        fishTypeId: r.fishId,
        fishTypeName: fishes.find((f) => f.id === r.fishId)?.name,
        grade: r.mode === 'pair' ? 'Damızlık' : r.grade,
        purpose: r.mode === 'stock' ? r.purpose : ('breeding' as const),
        quantity: qty(r),
        estimated: r.mode !== 'pair' && r.count === 'estimated',
        unknown: r.mode !== 'pair' && r.count === 'unknown',
      })),
  ];
  async function save(e?: FormEvent<HTMLFormElement>, advance = false) {
    e?.preventDefault();
    if (busy) return;
    setError('');
    setNotice('');
    const groups: EntryGroup[] = [];
    let pair: PairInput | undefined;
    if (!target || !section || !options.some((o) => o.id === targetKey)) return setError('Hedef akvaryum seçin.');
    for (const [i, r] of rows.entries()) {
      try {
        const fish = fishes.find((f) => f.id === r.fishId);
        if (!fish?.id) throw Error('Balık türü seçin.');
        if (r.mode === 'pair') {
          if (r.trial && !validDay(r.trialDate)) throw Error('Geçerli deneme başlangıcı girin.');
          if (pair) throw Error('Bir bölümde yalnızca bir üretim çifti seçilebilir.');
          if (
            occupancy.some(
              (s) =>
                s.id?.startsWith('pair:') && s.tankId === dest.tankId && section.slots.includes(s.sectionId || 'main'),
            )
          )
            throw Error('Bu bölümde zaten aktif çift var.');
          pair = {
            ...dest,
            pairCode: r.pairCode.trim() || pairCode,
            maleFishId: fish.id,
            femaleFishId: r.femaleId || fish.id,
            isActive: true,
            notes: 'Açılış / yerleşim girişi',
            ...(r.trial ? { trialStartedOn: r.trialDate } : {}),
          };
        } else {
          if (!grades.includes(r.grade)) throw Error('Boy grubu seçin.');
          const quantity = r.count === 'unknown' ? 0 : Number(r.qty);
          if (r.count !== 'unknown' && (!Number.isSafeInteger(quantity) || quantity < 1))
            throw Error('Geçerli adet girin.');
          const purpose = r.mode === 'colony' ? 'breeding' : r.purpose;
          const unitCost = r.origin === 'purchase' ? Number(r.cost) : 0;
          const estimatedPrice = purpose === 'sale' ? Number(price(r)) : 0;
          if (![unitCost, estimatedPrice].every((value) => Number.isFinite(value) && value >= 0))
            throw Error('Geçerli fiyat girin.');
          groups.push({
            input: {
              ...dest,
              fishTypeId: fish.id,
              categoryName: fish.categoryName || '',
              grade: r.grade,
              ...(r.size ? { size: r.size } : {}),
              purpose,
              colony: r.mode === 'colony',
              estimated: r.count === 'estimated',
              unknown: r.count === 'unknown',
              quantity,
              origin: r.origin,
              unitCost,
              estimatedPrice,
            },
            rememberGradePrice: purpose === 'sale' && r.rememberPrice,
          });
        }
      } catch (e) {
        setExpanded(r.id);
        if ((e as Error).message.includes('fiyat')) update(r.id, { detailsOpen: true });
        setError(i + 1 + '. grup: ' + (e as Error).message);
        return;
      }
    }
    setBusy(true);
    try {
      await receiveMany(groups, op, pair);
      const message =
        rows.length === 1
          ? pair
            ? 'Üretim çifti kaydedildi.'
            : 'Stok eklendi.'
          : rows.length + ' balık grubu kaydedildi.';
      if (advance && nextTarget) {
        const row =
          rows.length === 1
            ? {
                ...rows[0],
                id: newId(),
                qty: copy ? rows[0].qty : '',
                pairCode: '',
                rememberPrice: false,
                priceOverride: copy ? rows[0].priceOverride : null,
                fishSearch: '',
              }
            : freshRow(rows[0].category);
        setRows([row]);
        setExpanded(row.id);
        setTargetKey(nextTarget.id);
        setOp(newId());
        setNotice(locationName(target, dest.sectionId) + ' · ' + message);
        setBusy(false);
      } else {
        done(message, dest.tankId, dest.sectionId);
      }
    } catch (e) {
      const message = (e as Error).message;
      if (pair && message.toLocaleLowerCase('tr-TR').includes('çift kodu')) {
        const row = rows.find((r) => r.mode === 'pair');
        if (row) {
          update(row.id, { detailsOpen: true });
          setExpanded(row.id);
        }
      }
      setError(message);
      setBusy(false);
    }
  }
  return (
    <Dialog className="bom-editor" open fullWidth maxWidth="sm" onClose={busy ? undefined : close}>
      <form onSubmit={save} noValidate>
        <DialogTitle>
          {copy
            ? 'Yeni stok · ' + locationName(task.target, task.slot) + ' kopyası'
            : 'Balık ekle · ' + locationName(target || task.target, dest.sectionId)}
        </DialogTitle>
        <DialogContent>
          {copy && (
            <small className="aq-entry-notice">Kaynak stok değişmez. Başka akvaryum seçip yeni kayıt oluştur.</small>
          )}
          <div className="aq-entry-target">
            <SearchSelect
              label="Hedef akvaryum"
              options={options}
              value={targetKey}
              onChange={setTargetKey}
              disabled={busy}
              required
            />
            <TankRiskPanel
              iconOnly
              title="İşlem sonrası yerleşim bilgisi"
              geometry={geometry.find((g) => g.id === dest.tankId)}
              stocks={preview}
              share={(section?.share || 10000) / 10000}
            />
          </div>
          <div className="aq-entry-groups">
            {rows.map((r, i) => {
              const isOpen = expanded === r.id;
              const fish = fishes.find((f) => f.id === r.fishId);
              const fishOptions = fishes
                .filter((f) => (f.categoryId || 'uncategorized') === r.category)
                .map((f) => ({ id: f.id!, name: f.name }));
              const query = r.fishSearch.trim().toLocaleLowerCase('tr');
              const visibleFish = fishOptions.filter(
                (f) => f.id === r.fishId || f.name.toLocaleLowerCase('tr').includes(query),
              );
              const adjust = (delta: number) => {
                const next = Math.max(1, Math.min(Number.MAX_SAFE_INTEGER, Math.trunc(Number(r.qty) || 0) + delta));
                update(r.id, { qty: String(next) });
              };
              return (
                <section className="aq-entry-group" key={r.id}>
                  <div className="aq-entry-heading">
                    <button
                      className="aq-entry-toggle"
                      type="button"
                      aria-expanded={isOpen}
                      disabled={busy}
                      onClick={() => setExpanded(isOpen ? null : r.id)}
                    >
                      <span>
                        <b>{fish?.name || i + 1 + '. balık grubu'}</b>
                        {fish && (
                          <small>
                            {r.mode === 'pair'
                              ? r.trial
                                ? 'Deneme çifti'
                                : 'Çift'
                              : gradeLabel(r.grade) + (r.mode === 'colony' ? ' · Koloni' : '')}{' '}
                            ·{' '}
                            {r.mode !== 'pair' && r.count === 'unknown'
                              ? 'Sayılmadı'
                              : (r.mode !== 'pair' && r.count === 'estimated' ? '≈ ' : '') + qty(r) + ' adet'}
                          </small>
                        )}
                      </span>
                      {isOpen ? <ExpandLess fontSize="small" /> : <ExpandMore fontSize="small" />}
                    </button>
                    {rows.length > 1 && (
                      <IconButton
                        size="small"
                        color="error"
                        disabled={busy}
                        onClick={() => removeRow(r.id)}
                        aria-label={i + 1 + '. grubu kaldır'}
                      >
                        <DeleteOutline fontSize="small" />
                      </IconButton>
                    )}
                  </div>
                  {isOpen && (
                    <fieldset className="aq-fields aq-entry-fields" disabled={busy}>
                      <Choices
                        label="Giriş şekli"
                        three
                        value={r.mode}
                        options={[
                          { id: 'stock', name: 'Stok' },
                          {
                            id: 'pair',
                            name: 'Çift',
                            disabled: !!copy || rows.some((x) => x.id !== r.id && x.mode === 'pair'),
                          },
                          { id: 'colony', name: 'Koloni' },
                        ]}
                        onChange={(id) => {
                          const mode = id as Row['mode'];
                          update(r.id, {
                            mode,
                            purpose: mode === 'stock' ? 'sale' : 'breeding',
                            grade: mode === 'stock' ? 'Satış' : 'Damızlık',
                            count: mode === 'stock' ? 'estimated' : 'exact',
                            priceOverride: null,
                            rememberPrice: false,
                          });
                        }}
                      />
                      {categories.length > 12 ? (
                        <SearchSelect
                          label="Balık kategorisi"
                          options={categories}
                          value={r.category}
                          disabled={busy}
                          required
                          onChange={(id) =>
                            update(r.id, {
                              category: id,
                              fishId: '',
                              femaleId: '',
                              priceOverride: null,
                              fishSearch: '',
                            })
                          }
                        />
                      ) : (
                        <Choices
                          label="Balık kategorisi"
                          compact
                          options={categories}
                          value={r.category}
                          onChange={(id) =>
                            update(r.id, {
                              category: id,
                              fishId: '',
                              femaleId: '',
                              priceOverride: null,
                              fishSearch: '',
                            })
                          }
                        />
                      )}
                      {r.category && (
                        <Choices
                          label={r.mode === 'pair' ? 'Erkek türü' : 'Balık türü'}
                          three
                          compact
                          options={visibleFish}
                          value={r.fishId}
                          search={
                            fishOptions.length > 12 ? (
                              <input
                                type="search"
                                aria-label="Balık türü ara"
                                placeholder="Tür ara…"
                                value={r.fishSearch}
                                onChange={(e) => update(r.id, { fishSearch: e.target.value })}
                              />
                            ) : undefined
                          }
                          onChange={(id) =>
                            update(r.id, { fishId: id, femaleId: '', priceOverride: null, fishSearch: '' })
                          }
                        />
                      )}
                      {r.mode === 'pair' ? (
                        <>
                          <Choices
                            label="Çift durumu"
                            value={r.trial ? 'trial' : 'normal'}
                            options={[
                              { id: 'normal', name: 'Üretim çifti' },
                              { id: 'trial', name: 'Deneme çifti · 40 gün' },
                            ]}
                            onChange={(id) => update(r.id, { trial: id === 'trial' })}
                          />
                          {r.trial && (
                            <label>
                              Deneme başlangıcı
                              <input
                                type="date"
                                value={r.trialDate}
                                max={calendarDay(new Date())}
                                onChange={(e) => update(r.id, { trialDate: e.target.value })}
                              />
                            </label>
                          )}
                          <button
                            type="button"
                            className="aq-entry-details-toggle"
                            aria-expanded={r.detailsOpen}
                            onClick={() => update(r.id, { detailsOpen: !r.detailsOpen })}
                          >
                            <span>
                              Dişi: {fishes.find((f) => f.id === (r.femaleId || r.fishId))?.name || 'Aynı tür'} · Kod:{' '}
                              {r.pairCode || pairCode}
                            </span>
                            {r.detailsOpen ? <ExpandLess fontSize="small" /> : <ExpandMore fontSize="small" />}
                          </button>
                          {r.detailsOpen && (
                            <div className="aq-entry-details">
                              <SearchSelect
                                label="Dişi türü"
                                options={allFishOptions}
                                value={r.femaleId || r.fishId}
                                disabled={busy}
                                onChange={(id) => update(r.id, { femaleId: id })}
                              />
                              <label>
                                Çift kodu
                                <input
                                  value={r.pairCode || pairCode}
                                  onChange={(e) => update(r.id, { pairCode: e.target.value })}
                                />
                              </label>
                            </div>
                          )}
                        </>
                      ) : (
                        <>
                          <Choices
                            label="Boy grubu"
                            three
                            options={grades.map((g) => ({ id: g, name: gradeLabel(g) }))}
                            value={r.grade}
                            onChange={(id) => update(r.id, { grade: id, priceOverride: null })}
                          />
                          <div
                            className={
                              r.mode === 'stock' && r.purpose === 'sale' && r.count !== 'unknown'
                                ? 'aq-entry-qty-price two'
                                : 'aq-entry-qty-price'
                            }
                          >
                            {r.count !== 'unknown' && (
                              <div className="aq-entry-quantity">
                                <label htmlFor={'qty-' + r.id}>Eklenecek adet</label>
                                <div className="aq-quantity-stepper">
                                  <button
                                    type="button"
                                    aria-label="Bir azalt"
                                    disabled={Number(r.qty) <= 1 || !r.qty}
                                    onClick={() => adjust(-1)}
                                  >
                                    −
                                  </button>
                                  <input
                                    id={'qty-' + r.id}
                                    type="number"
                                    inputMode="numeric"
                                    min="1"
                                    step="1"
                                    placeholder="0"
                                    value={r.qty}
                                    onChange={(e) => update(r.id, { qty: e.target.value })}
                                  />
                                  <button type="button" aria-label="Bir artır" onClick={() => adjust(1)}>
                                    +
                                  </button>
                                </div>
                                <div className="aq-quantity-shortcuts">
                                  {[10, 50, 100].map((n) => (
                                    <button key={n} type="button" onClick={() => adjust(n)}>
                                      +{n}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}
                            {r.mode === 'stock' && r.purpose === 'sale' && (
                              <label>
                                Tahmini fiyat · TL
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  min="0"
                                  step=".01"
                                  value={price(r)}
                                  onChange={(e) => update(r.id, { priceOverride: e.target.value })}
                                />
                              </label>
                            )}
                          </div>
                          <button
                            type="button"
                            className="aq-entry-details-toggle"
                            aria-expanded={r.detailsOpen}
                            onClick={() => update(r.id, { detailsOpen: !r.detailsOpen })}
                          >
                            <span>
                              {counts.find((c) => c.id === r.count)?.name} ·{' '}
                              {r.mode === 'colony' ? 'Üretim' : purposes.find((c) => c.id === r.purpose)?.name} ·{' '}
                              {origins.find((c) => c.id === r.origin)?.name}
                            </span>
                            {r.detailsOpen ? <ExpandLess fontSize="small" /> : <ExpandMore fontSize="small" />}
                          </button>
                          {r.detailsOpen && (
                            <div className="aq-entry-details">
                              <Choices
                                label="Sayım"
                                three
                                options={counts}
                                value={r.count}
                                onChange={(id) => update(r.id, { count: id as Row['count'] })}
                              />
                              {r.mode === 'stock' && (
                                <Choices
                                  label="Kullanım amacı"
                                  options={purposes}
                                  value={r.purpose}
                                  onChange={(id) => update(r.id, { purpose: id as StockPurpose })}
                                />
                              )}
                              <Choices
                                label="Kaynak"
                                options={origins}
                                value={r.origin}
                                onChange={(id) => update(r.id, { origin: id as Row['origin'] })}
                              />
                              {r.origin === 'purchase' && (
                                <label>
                                  Alış birim maliyeti · TL
                                  <input
                                    type="number"
                                    inputMode="decimal"
                                    min="0"
                                    step=".01"
                                    value={r.cost}
                                    onChange={(e) => update(r.id, { cost: e.target.value })}
                                  />
                                </label>
                              )}
                              {r.mode === 'stock' && r.purpose === 'sale' && (
                                <label>
                                  <input
                                    type="checkbox"
                                    checked={r.rememberPrice}
                                    onChange={(e) => update(r.id, { rememberPrice: e.target.checked })}
                                  />{' '}
                                  Varsayılan tür/boy fiyatı olarak hatırla
                                </label>
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </fieldset>
                  )}
                </section>
              );
            })}
          </div>
          <Button
            startIcon={<Add />}
            type="button"
            fullWidth
            variant="outlined"
            disabled={busy || rows.length >= 20}
            onClick={addRow}
          >
            Balık grubu ekle
          </Button>
          {notice && (
            <small className="aq-entry-notice" role="status">
              {notice}
            </small>
          )}
          {error && (
            <Alert severity="error" sx={{ mt: 1 }}>
              {error}
            </Alert>
          )}
        </DialogContent>
        <DialogActions className="aq-entry-actions">
          {rows.length > 1 && (
            <small className="aq-entry-total">
              {rows.length} grup · {net} net{estimated > 0 ? ' · ≈ ' + estimated + ' tahmini' : ''}
            </small>
          )}
          <Button onClick={close} disabled={busy}>
            İptal
          </Button>
          {nextTarget && (
            <Button type="button" disabled={busy} variant="outlined" onClick={() => void save(undefined, true)}>
              Kaydet ve sonraki tanka geç
            </Button>
          )}
          <Button type="submit" variant="contained" disabled={busy || !targetKey}>
            {busy ? 'Kaydediliyor…' : rows.length > 1 ? 'Tümünü kaydet' : 'Kaydet'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
