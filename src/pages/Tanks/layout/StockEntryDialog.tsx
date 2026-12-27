import { useState, FormEvent } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton } from '@mui/material';
import { Add, DeleteOutline, ExpandMore, ExpandLess } from '@mui/icons-material';
import SearchSelect from '../../../components/shared/SearchSelect';
import { gradePrice } from '../../../utils/saleSuggestions';
import { purposeLabels } from '../../../utils/stockPurpose';
import { destination, grades, locationName, locations, resolveSection, sectionName } from '../../../utils/partitions';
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
  };
}
export function StockEntryDialog({ task, geometry, occupancy, stocks, tanks, fishes, close, done }: StockDialogProps) {
  const [op] = useState(newId);
  const [rows, setRows] = useState<Row[]>(() => [freshRow()]);
  const [expanded, setExpanded] = useState<string | null>(rows[0].id);
  const [targetKey, setTargetKey] = useState(task.target.id + '|' + task.slot);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const dest = destination(targetKey);
  const target = tanks.find((t) => t.id === dest.tankId);
  const section = resolveSection(target, dest.sectionId);
  const pairCode = [target?.code || target?.name, sectionName(target, dest.sectionId)].filter(Boolean).join('-');
  const options = locations(tanks);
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
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setError('');
    const groups: EntryGroup[] = [];
    let pair: PairInput | undefined;
    if (!target || !section) return setError('Hedef akvaryum seçin.');
    for (const [i, r] of rows.entries()) {
      try {
        const fish = fishes.find((f) => f.id === r.fishId);
        if (!fish?.id) throw Error('Balık türü seçin.');
        if (r.mode === 'pair') {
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
          };
        } else {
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
        setError(i + 1 + '. grup: ' + (e as Error).message);
        return;
      }
    }
    setBusy(true);
    try {
      await receiveMany(groups, op, pair);
      done(
        rows.length === 1
          ? pair
            ? 'Üretim çifti kaydedildi.'
            : 'Stok eklendi.'
          : rows.length + ' balık grubu kaydedildi.',
        dest.tankId,
        dest.sectionId,
      );
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <Dialog className="bom-editor" open fullWidth maxWidth="sm" onClose={busy ? undefined : close}>
      <form onSubmit={save} noValidate>
        <DialogTitle>Balık ekle · {locationName(target || task.target, dest.sectionId)}</DialogTitle>
        <DialogContent>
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
                            {r.mode === 'pair' ? 'Çift' : r.grade + (r.mode === 'colony' ? ' · Koloni' : '')} ·{' '}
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
                      <label className="span">
                        Giriş şekli
                        <select
                          value={r.mode}
                          onChange={(e) => {
                            const mode = e.target.value as Row['mode'];
                            update(r.id, {
                              mode,
                              purpose: mode === 'stock' ? 'sale' : 'breeding',
                              grade: mode === 'stock' ? 'Satış' : 'Damızlık',
                              count: mode === 'stock' ? 'estimated' : 'exact',
                              priceOverride: null,
                              rememberPrice: false,
                            });
                          }}
                        >
                          <option value="stock">Mevcut yavru / balık stoku</option>
                          <option value="pair" disabled={rows.some((x) => x.id !== r.id && x.mode === 'pair')}>
                            Üretim çifti (2 balık)
                          </option>
                          <option value="colony">Üretim kolonisi</option>
                        </select>
                      </label>
                      <SearchSelect
                        label="Balık kategorisi"
                        options={categories}
                        value={r.category}
                        disabled={busy}
                        required
                        onChange={(id) => update(r.id, { category: id, fishId: '', femaleId: '', priceOverride: null })}
                      />
                      <SearchSelect
                        label={r.mode === 'pair' ? 'Erkek türü' : 'Balık türü'}
                        options={fishes
                          .filter((f) => (f.categoryId || 'uncategorized') === r.category)
                          .map((f) => ({ id: f.id!, name: f.name }))}
                        value={r.fishId}
                        disabled={!r.category || busy}
                        required
                        onChange={(id) => update(r.id, { fishId: id, femaleId: '', priceOverride: null })}
                      />
                      {r.mode === 'pair' ? (
                        <>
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
                        </>
                      ) : (
                        <>
                          <label>
                            Boy grubu
                            <select
                              value={r.grade}
                              onChange={(e) => update(r.id, { grade: e.target.value, priceOverride: null })}
                            >
                              {grades.map((g) => (
                                <option key={g}>{g}</option>
                              ))}
                            </select>
                          </label>
                          {r.mode === 'stock' && (
                            <label>
                              Kullanım amacı
                              <select
                                value={r.purpose}
                                onChange={(e) => update(r.id, { purpose: e.target.value as StockPurpose })}
                              >
                                {Object.entries(purposeLabels).map(([id, label]) => (
                                  <option key={id} value={id}>
                                    {label}
                                  </option>
                                ))}
                              </select>
                            </label>
                          )}
                          <label>
                            Sayım
                            <select
                              value={r.count}
                              onChange={(e) => update(r.id, { count: e.target.value as Row['count'] })}
                            >
                              <option value="estimated">Tahmini</option>
                              <option value="exact">Net</option>
                              <option value="unknown">Sayılmadı</option>
                            </select>
                          </label>
                          {r.count !== 'unknown' && (
                            <label>
                              Eklenecek adet
                              <input
                                type="number"
                                min="1"
                                value={r.qty}
                                onChange={(e) => update(r.id, { qty: e.target.value })}
                              />
                            </label>
                          )}
                          <label>
                            Kaynak
                            <select
                              value={r.origin}
                              onChange={(e) => update(r.id, { origin: e.target.value as Row['origin'] })}
                            >
                              <option value="own">Kendi üretim</option>
                              <option value="purchase">Alış · açılış stoku</option>
                            </select>
                          </label>
                          {r.origin === 'purchase' && (
                            <label>
                              Alış birim maliyeti · TL
                              <input
                                type="number"
                                min="0"
                                step=".01"
                                value={r.cost}
                                onChange={(e) => update(r.id, { cost: e.target.value })}
                              />
                            </label>
                          )}
                          {r.mode === 'stock' && r.purpose === 'sale' && (
                            <>
                              <label>
                                Tahmini fiyat · TL
                                <input
                                  type="number"
                                  min="0"
                                  step=".01"
                                  value={price(r)}
                                  onChange={(e) => update(r.id, { priceOverride: e.target.value })}
                                />
                              </label>
                              <label className="span">
                                <input
                                  type="checkbox"
                                  checked={r.rememberPrice}
                                  onChange={(e) => update(r.id, { rememberPrice: e.target.checked })}
                                />{' '}
                                Varsayılan tür/boy fiyatı olarak hatırla
                              </label>
                            </>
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
          {error && (
            <Alert severity="error" sx={{ mt: 1 }}>
              {error}
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          {rows.length > 1 && (
            <small className="aq-entry-total">
              {rows.length} grup · {net} net{estimated > 0 ? ' · ≈ ' + estimated + ' tahmini' : ''}
            </small>
          )}
          <Button onClick={close} disabled={busy}>
            İptal
          </Button>
          <Button type="submit" variant="contained" disabled={busy}>
            {busy ? 'Kaydediliyor…' : rows.length > 1 ? 'Tümünü kaydet' : 'Kaydet'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
