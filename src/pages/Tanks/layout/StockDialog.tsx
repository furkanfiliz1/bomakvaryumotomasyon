import SearchSelect from '../../../components/shared/SearchSelect';
import { breedingService } from '../../../services/breedingService';
import { gradePrice } from '../../../utils/saleSuggestions';
import { TankRiskPanel } from './TankRiskPanel';
import type { Placement } from '../../../types/layout';
import { purposeLabels } from '../../../utils/stockPurpose';
import type { StockPurpose } from '../../../types/tank';
import { useState, FormEvent } from 'react';
import { Dialog, DialogTitle, DialogActions, DialogContent, Button, Alert } from '@mui/material';
import { newId, changeDivider } from '../../../services/layoutService';
import { distribute, receive, recount, validateDistribution } from '../../../services/stockMovementService';
import {
  destination,
  locations,
  grades,
  partitions,
  sectionName,
  resolveSection,
  portion,
  stockLabel,
  locationName,
} from '../../../utils/partitions';
import type { TankStock, Tank } from '../../../types/tank';
import type { Fish } from '../../../types/fish';

export type FishTask = {
  kind: 'add' | 'count' | 'split' | 'join' | 'move' | 'grade';
  source?: TankStock;
  target: Tank;
  slot: string;
  width: number;
};
const titles = {
  add: 'Balık ekle',
  count: 'Sayım ve kayıp',
  split: 'Akvaryumu böl',
  join: 'Ayırıcıyı kaldır',
  move: 'Balık taşı',
  grade: 'Toplu boylama',
};
export function StockDialog({
  task,
  geometry,
  occupancy,
  close,
  stocks,
  tanks,
  fishes,
  author,
  done,
}: {
  task: FishTask;
  geometry: Placement[];
  occupancy: TankStock[];
  close: () => void;
  stocks: TankStock[];
  tanks: Tank[];
  fishes: Fish[];
  author: string;
  done: (text: string, id: string, slot: string) => void;
}) {
  const { kind, source, target, slot, width } = task;
  const [op] = useState(newId),
    [partId] = useState(newId);
  const options = locations(tanks),
    parts = partitions(target),
    idx = parts.findIndex((p) => p.id === slot),
    part = parts[idx],
    next = parts[idx + 1];
  const cm = (width * part.share) / 10000;
  const [left, setLeft] = useState(String(Math.round(cm * 50) / 100));
  const [keep, setKeep] = useState<'left' | 'right'>('left');
  const [purpose, setPurpose] = useState<StockPurpose>('sale');
  const [entryMode, setEntryMode] = useState<'stock' | 'pair' | 'colony'>('stock');
  const [category, setCategory] = useState('');
  const [fishId, setFishId] = useState('');
  const [femaleId, setFemaleId] = useState('');
  const [grade, setGrade] = useState('Satış');
  const [priceOverride, setPriceOverride] = useState<string | null>(null);
  const [rememberPrice, setRememberPrice] = useState(false);
  const [splitCount, setSplitCount] = useState(2);
  const [keepIndex, setKeepIndex] = useState(0);
  const catalogFish = fishes.find((f) => f.id === fishId);
  const price = priceOverride ?? String(gradePrice(catalogFish, grade));
  const categories = [
    ...new Map(fishes.map((f) => [f.categoryId || 'uncategorized', f.categoryName || 'Kategorisiz'])).entries(),
  ].map(([id, name]) => ({ id, name }));
  const fishOptions = fishes
    .filter((f) => (f.categoryId || 'uncategorized') === category)
    .map((f) => ({ id: f.id!, name: f.name }));
  const allFishOptions = fishes.map((f) => ({ id: f.id!, name: [f.categoryName, f.name].filter(Boolean).join(' · ') }));
  const [count, setCount] = useState('estimated');
  const [sources, setSources] = useState<TankStock[]>([]);
  const [lines, setLines] = useState(
    [2, 3, 4, 7].map((n) => ({ grade: grades[n], key: '', qty: '', estimated: false })),
  );
  const [preview, setPreview] = useState({
    qty: '',
    fishId: '',
    grade: 'Satış',
    loss: '0',
    precision: source?.estimated ? 'estimated' : 'exact',
  });
  const [key, setKey] = useState(target.id + '|' + slot);
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const groups = (id: string) =>
    stocks.filter(
      (s) => s.tankId === target.id && resolveSection(target, s.sectionId)?.id === id && (s.unknown || s.quantity > 0),
    );
  const affected = [
    ...groups(slot),
    ...(kind === 'join' && next ? groups(next.id) : []),
    ...occupancy.filter(
      (s) =>
        s.tankId === target.id &&
        (part.slots.includes(s.sectionId || 'main') ||
          (kind === 'join' && next?.slots.includes(s.sectionId || 'main'))),
    ),
  ];
  const destinationRows = stocks.filter(
    (s) =>
      s.tankId === destination(key).tankId &&
      resolveSection(
        tanks.find((t) => t.id === s.tankId),
        s.sectionId,
      )?.id === destination(key).sectionId &&
      (s.unknown || s.quantity > 0),
  );
  const gradeOptions = grades.map((g) => <option key={g}>{g}</option>);
  const sum = sources.reduce((n, s) => n + s.quantity, 0);
  const out = lines.reduce((n, l) => n + Number(l.qty), 0);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    const data = new FormData(e.currentTarget),
      str = (f: string) => String(data.get(f) || ''),
      num = (f: string) => Number(str(f));
    const dest = destination(key);
    try {
      if (kind === 'split' || kind === 'join') {
        if (kind === 'split' && (splitCount === 2 ? +left < 1 || cm - Number(left) < 1 : cm / splitCount < 1))
          throw Error('İki bölüm için de en az 1 cm bırakın.');
        await changeDivider(
          target,
          kind === 'split'
            ? splitCount === 2
              ? { type: 'split', id: slot, newId: partId, leftPercent: (100 * Number(left)) / cm, keep }
              : {
                  type: 'split-many',
                  id: slot,
                  newIds: Array.from({ length: splitCount - 1 }, (_, i) => partId + '-' + i),
                  keepIndex,
                }
            : { type: 'join', id: slot },
          op,
          author,
        );
      } else if (kind === 'add') {
        const fish = catalogFish;
        if (!fish?.id) throw Error('Balık türü seçin.');
        if (!dest.tankId) throw Error('Hedef seçin.');
        if (entryMode === 'pair') {
          if (
            occupancy.some(
              (s) =>
                s.id?.startsWith('pair:') &&
                s.tankId === dest.tankId &&
                resolveSection(
                  tanks.find((t) => t.id === s.tankId),
                  s.sectionId,
                )?.id === dest.sectionId,
            )
          )
            throw Error('Bu bölümde zaten aktif çift var.');
          await breedingService.savePair(
            op,
            {
              ...dest,
              pairCode: str('pairCode'),
              maleFishId: fish.id,
              femaleFishId: femaleId || fish.id,
              isActive: true,
              notes: 'Açılış / yerleşim girişi',
            },
            true,
          );
        } else
          await receive(
            {
              ...dest,
              fishTypeId: fish.id,
              categoryName: fish.categoryName || '',
              grade,
              purpose: entryMode === 'colony' ? 'breeding' : purpose,
              colony: entryMode === 'colony',
              estimated: count === 'estimated',
              unknown: count === 'unknown',
              quantity: num('qty'),
              origin: str('origin') === 'purchase' ? 'purchase' : 'own',
              unitCost: str('origin') === 'purchase' ? num('cost') : 0,
              estimatedPrice: purpose === 'breeding' || entryMode === 'colony' ? 0 : Number(price),
            },
            op,
            rememberPrice,
          );
      } else if (kind === 'count' && source)
        await recount(
          source,
          num('qty'),
          num('loss'),
          str('precision') === 'estimated',
          source.estimatedPrice || 0,
          op,
        );
      else if (kind === 'move' && source)
        await distribute(
          [source],
          [{ ...dest, grade: source.grade || '', quantity: num('qty'), estimated: !!source.estimated }],
          0,
          op,
          true,
        );
      else if (kind === 'grade') {
        const outputs = lines
          .filter((l) => Number(l.qty) > 0)
          .map((l) => ({ ...destination(l.key), grade: l.grade, quantity: Number(l.qty), estimated: l.estimated }));
        if (outputs.some((o) => !o.tankId)) throw Error('Her dolu satıra hedef seçin.');
        validateDistribution(sources, outputs, num('loss'), false, str('note'));
        if (
          !confirm(
            'Dağıtım\n' +
              outputs
                .map(
                  (o, i) =>
                    options.find((t) => t.id === lines.filter((l) => Number(l.qty) > 0)[i].key)?.name +
                    ' · ' +
                    o.grade +
                    ' · ' +
                    o.quantity,
                )
                .join('\n') +
              '\nKayıp ' +
              num('loss') +
              ' · Tek işlem olarak kaydedilsin mi?',
          )
        ) {
          setBusy(false);
          return;
        }
        await distribute(sources, outputs, num('loss'), op, false, str('note'));
      }
      done(
        kind === 'split'
          ? 'Ayırıcı eklendi. Mevcut gruplar seçtiğiniz tarafta.'
          : kind === 'join'
            ? 'Ayırıcı kaldırıldı. Gruplar ve bakiyeler korundu.'
            : kind === 'add' && entryMode === 'pair'
              ? 'Üretim çifti kaydedildi.'
              : 'Stok işlemi kaydedildi.',
        dest.tankId,
        dest.sectionId,
      );
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <Dialog
      className="bom-editor"
      open
      fullWidth
      maxWidth={kind === 'grade' ? 'md' : 'sm'}
      onClose={busy ? undefined : close}
    >
      <form
        onSubmit={save}
        onChange={(e) => {
          const f = new FormData(e.currentTarget);
          setPreview({
            qty: String(f.get('qty') || ''),
            fishId,
            grade,
            loss: String(f.get('loss') || '0'),
            precision: String(f.get('precision') || 'estimated'),
          });
        }}
      >
        <DialogTitle>
          {titles[kind]} · {locationName(target, slot)}
        </DialogTitle>
        <DialogContent>
          {['add', 'move', 'count'].includes(kind) &&
            (() => {
              const dest =
                kind === 'count' && source
                  ? { tankId: source.tankId, sectionId: source.sectionId || 'main' }
                  : destination(key);
              const tank = tanks.find((t) => t.id === dest.tankId);
              const p = resolveSection(tank, dest.sectionId);
              const rows = [...stocks, ...occupancy]
                .filter((s) => s.tankId === dest.tankId && p?.slots.includes(s.sectionId || 'main'))
                .map((s) => ({ ...s }));
              const qty =
                kind === 'add' && entryMode === 'pair'
                  ? fishId
                    ? 2
                    : 0
                  : Math.max(
                      0,
                      Number(preview.qty || (kind === 'count' ? source?.quantity : 0)) -
                        (kind === 'count' ? Number(preview.loss) : 0),
                    );
              if (kind === 'count' && source) {
                const i = rows.findIndex((s) => s.id === source.id);
                if (i >= 0)
                  rows[i] = { ...rows[i], quantity: qty, estimated: preview.precision === 'estimated', unknown: false };
              } else if (qty > 0 || (kind === 'add' && count === 'unknown' && fishId)) {
                if (kind === 'move' && source) {
                  const i = rows.findIndex((s) => s.id === source.id);
                  if (i >= 0) rows[i].quantity = Math.max(0, rows[i].quantity - qty);
                }
                const fish = fishes.find((f) => f.id === fishId);
                rows.push({
                  ...(source || {
                    fishTypeId: fish?.id || 'pending',
                    fishTypeName: fish?.name || '',
                    grade,
                    purpose,
                  }),
                  tankId: dest.tankId,
                  quantity: qty,
                  estimated: kind === 'add' ? count === 'estimated' : !!source?.estimated,
                  unknown: kind === 'add' && entryMode !== 'pair' && count === 'unknown',
                });
              }
              return (
                <TankRiskPanel
                  title="İşlem sonrası yerleşim ön kontrolü"
                  geometry={geometry.find((g) => g.id === dest.tankId)}
                  stocks={rows}
                  share={(p?.share || 10000) / 10000}
                />
              );
            })()}
          <div className="aq-fields">
            {(kind === 'split' || kind === 'join') && (
              <>
                <div className="span aq-bands">
                  {parts.map((p, i) => (
                    <span
                      key={p.id}
                      style={{
                        flex: p.share,
                        background: i === idx || (i === idx + 1 && kind === 'join') ? '#ffebce' : '#e3f4fc',
                      }}
                    >
                      {String.fromCharCode(65 + i)} · {+((width * p.share) / 10000).toFixed(2)} cm
                    </span>
                  ))}
                </div>
                {kind === 'split' ? (
                  <>
                    <label className="span">
                      Seçili alan kaç parçaya bölünsün?
                      <select
                        value={splitCount}
                        onChange={(e) => {
                          setSplitCount(Number(e.target.value));
                          setKeepIndex(0);
                        }}
                      >
                        {Array.from({ length: Math.max(0, 12 - parts.length) }, (_, i) => i + 2).map((n) => (
                          <option key={n} value={n}>
                            {n} bölüm
                          </option>
                        ))}
                      </select>
                    </label>
                    {splitCount === 2 ? (
                      <>
                        <label>
                          Sol bölüm · cm
                          <input
                            required
                            type="number"
                            step="any"
                            min="1"
                            max={cm - 1}
                            value={left}
                            onChange={(e) => setLeft(e.target.value)}
                          />
                        </label>
                        <label>
                          Sağ bölüm · cm<output>{+(cm - Number(left)).toFixed(2)}</output>
                        </label>
                        <label className="span">
                          Mevcut balıklar, çift ve yavrular
                          <select value={keep} onChange={(e) => setKeep(e.target.value as 'left' | 'right')}>
                            <option value="left">Solda kalsın</option>
                            <option value="right">Sağda kalsın</option>
                          </select>
                        </label>
                      </>
                    ) : (
                      <>
                        <output className="span">
                          {splitCount} eşit bölüm · yaklaşık {(cm / splitCount).toFixed(2)} cm
                        </output>
                        <label className="span">
                          Mevcut balıklar, çift ve yavrular
                          <select value={keepIndex} onChange={(e) => setKeepIndex(Number(e.target.value))}>
                            {Array.from({ length: splitCount }, (_, i) => (
                              <option key={i} value={i}>
                                {i + 1}. bölümde kalsın
                              </option>
                            ))}
                          </select>
                        </label>
                      </>
                    )}
                    <small className="span">
                      Diğer taraf boş açılır. Bir kısmını ayırmak için sonrasında Taşı’yı kullan.
                    </small>
                  </>
                ) : (
                  <div className="span">
                    Bölme {sectionName(target, slot)} ve {sectionName(target, next?.id)} tek alan olur. Satış geçmişi ve
                    her grubun maliyeti ayrı korunur. Çift ve yavrular da ortak alanda görünür.
                  </div>
                )}
                <strong className="span">Etkilenen stoklar · {affected.length} grup</strong>
                {affected.map((s) => (
                  <div className="span" key={s.id}>
                    {s.sectionName} {s.fishTypeName} · {stockLabel(s)} · {portion(s)}
                  </div>
                ))}
              </>
            )}
            {kind === 'add' && (
              <>
                <div className="span">
                  <SearchSelect label="Hedef akvaryum" options={options} value={key} onChange={setKey} required />
                </div>
                <label className="span">
                  Giriş şekli
                  <select
                    value={entryMode}
                    onChange={(e) => {
                      const mode = e.target.value as typeof entryMode;
                      setEntryMode(mode);
                      setPurpose(mode === 'stock' ? 'sale' : 'breeding');
                      setGrade(mode === 'stock' ? 'Satış' : 'Damızlık');
                      setCount(mode === 'stock' ? 'estimated' : 'exact');
                      setPriceOverride(null);
                    }}
                  >
                    <option value="stock">Mevcut yavru / balık stoku</option>
                    <option value="pair">Üretim çifti (2 balık)</option>
                    <option value="colony">Üretim kolonisi</option>
                  </select>
                </label>
                <SearchSelect
                  label="Balık kategorisi"
                  options={categories}
                  value={category}
                  required
                  onChange={(id) => {
                    setCategory(id);
                    setFishId('');
                    setFemaleId('');
                    setPriceOverride(null);
                  }}
                />
                <SearchSelect
                  label={entryMode === 'pair' ? 'Erkek türü' : 'Balık türü'}
                  options={fishOptions}
                  value={fishId}
                  disabled={!category}
                  required
                  onChange={(id) => {
                    setFishId(id);
                    setFemaleId('');
                    setPriceOverride(null);
                  }}
                />
                {entryMode === 'pair' ? (
                  <>
                    <SearchSelect
                      label="Dişi türü (aynıysa değiştirme)"
                      options={allFishOptions}
                      value={femaleId || fishId}
                      onChange={setFemaleId}
                    />
                    <label>
                      Çift kodu
                      <input
                        name="pairCode"
                        required
                        defaultValue={[target.code, sectionName(target, slot)].filter(Boolean).join('-')}
                      />
                    </label>
                    <small className="span">
                      Çiftler ekranında aktif çift olarak kaydedilir. Ayrı bir stok oluşturulmaz.
                    </small>
                  </>
                ) : (
                  <>
                    <label>
                      Boy grubu
                      <select
                        name="grade"
                        value={grade}
                        onChange={(e) => {
                          setGrade(e.target.value);
                          setPriceOverride(null);
                        }}
                      >
                        {gradeOptions}
                      </select>
                    </label>
                    {entryMode === 'stock' && (
                      <label>
                        Kullanım amacı
                        <select value={purpose} onChange={(e) => setPurpose(e.target.value as StockPurpose)}>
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
                      <select value={count} onChange={(e) => setCount(e.target.value)}>
                        <option value="estimated">Tahmini</option>
                        <option value="exact">Net</option>
                        <option value="unknown">Sayılmadı</option>
                      </select>
                    </label>
                    {count !== 'unknown' && (
                      <label>
                        Eklenecek adet
                        <input type="number" name="qty" min="1" required />
                      </label>
                    )}
                    <label>
                      Kaynak
                      <select name="origin">
                        <option value="own">Kendi üretim</option>
                        <option value="purchase">Alış · açılış stoku</option>
                      </select>
                    </label>
                    <label>
                      Alış birim maliyeti · TL
                      <input type="number" name="cost" step=".01" min="0" defaultValue="0" />
                    </label>
                    {purpose === 'sale' && entryMode === 'stock' && (
                      <>
                        <label>
                          Tahmini fiyat · TL
                          <input
                            type="number"
                            name="price"
                            step=".01"
                            min="0"
                            required
                            value={price}
                            onChange={(e) => setPriceOverride(e.target.value)}
                          />
                        </label>
                        <label className="span">
                          <input
                            type="checkbox"
                            checked={rememberPrice}
                            onChange={(e) => setRememberPrice(e.target.checked)}
                          />{' '}
                          Bu tür ve boy grubunun varsayılan satış fiyatı olarak kaydet
                        </label>
                      </>
                    )}
                  </>
                )}
              </>
            )}
            {kind === 'count' && source && (
              <>
                <strong className="span">
                  {source.fishTypeName} · {portion(source)}
                </strong>
                <label>
                  Kayıp öncesi toplam
                  <input
                    type="number"
                    name="qty"
                    min="0"
                    defaultValue={source.unknown ? '' : source.quantity}
                    required
                  />
                </label>
                <label>
                  Yeni kayıp
                  <input type="number" name="loss" min="0" defaultValue="0" required />
                </label>
                <label>
                  Sayım
                  <select name="precision" defaultValue={source.estimated ? 'estimated' : 'exact'}>
                    <option value="exact">Net</option>
                    <option value="estimated">Tahmini</option>
                  </select>
                </label>
              </>
            )}
            {kind === 'move' && source && (
              <>
                <strong className="span">
                  {source.tankName} {source.sectionName} → {source.fishTypeName} · {stockLabel(source)} ·{' '}
                  {portion(source)}
                </strong>
                <label>
                  Hedef tank ve bölüm
                  <SearchSelect label="Hedef tank ve bölüm" options={options} value={key} onChange={setKey} required />
                </label>
                <label>
                  Taşınacak adet
                  <input
                    type="number"
                    name="qty"
                    required
                    min="1"
                    max={source.quantity}
                    defaultValue={source.quantity}
                  />
                </label>
                <div className="span">
                  <b>Hedefteki balıklar</b>
                  {!destinationRows.length
                    ? ' · Boş'
                    : destinationRows.map((s) => (
                        <div key={s.id}>
                          {s.fishTypeName} · {stockLabel(s)} · {portion(s)}
                        </div>
                      ))}
                </div>
                <small className="span">
                  Hedefteki diğer gruplar korunur. Aynı tür ve uygun boy mevcutsa o gruba eklenir.
                </small>
              </>
            )}
            {kind === 'grade' && (
              <>
                <div className="span aq-sources">
                  {stocks
                    .filter((s) => !s.unknown && s.quantity > 0)
                    .map((s) => (
                      <label key={s.id}>
                        <input
                          type="checkbox"
                          checked={sources.some((v) => v.id === s.id)}
                          disabled={
                            !!sources.length &&
                            (s.fishTypeId !== sources[0].fishTypeId || s.origin !== sources[0].origin)
                          }
                          onChange={(e) =>
                            setSources(e.target.checked ? [...sources, s] : sources.filter((x) => x.id !== s.id))
                          }
                        />
                        {s.tankName} {s.sectionName} · {s.fishTypeName} · {stockLabel(s)} · {portion(s)}
                      </label>
                    ))}
                </div>
                <strong className="span">
                  {sources.length} kaynak · {sum} adet · Dağıtılan {out}
                </strong>
                {lines.map((l, i) => {
                  const update = (diff: Partial<typeof l>) =>
                    setLines(lines.map((v, j) => (i === j ? { ...v, ...diff } : v)));
                  return (
                    <div className="span aq-output" key={i}>
                      <select aria-label="Boy" value={l.grade} onChange={(e) => update({ grade: e.target.value })}>
                        {gradeOptions}
                      </select>
                      <input
                        aria-label="Adet"
                        placeholder="Adet"
                        type="number"
                        min="0"
                        value={l.qty}
                        onChange={(e) => update({ qty: e.target.value })}
                      />
                      <SearchSelect label="Hedef" options={options} value={l.key} onChange={(key) => update({ key })} />
                      <label>
                        <input
                          type="checkbox"
                          checked={l.estimated}
                          onChange={(e) => update({ estimated: e.target.checked })}
                        />{' '}
                        Tahmini
                      </label>
                    </div>
                  );
                })}
                {sources.length > 0 &&
                  [...new Set(lines.filter((l) => l.key && Number(l.qty) > 0).map((l) => l.key))].map((targetKey) => {
                    const dest = destination(targetKey);
                    const tank = tanks.find((t) => t.id === dest.tankId);
                    const section = resolveSection(tank, dest.sectionId);
                    const rows = [...stocks, ...occupancy].filter(
                      (s) =>
                        s.tankId === dest.tankId &&
                        section?.slots.includes(s.sectionId || 'main') &&
                        !sources.some((v) => v.id === s.id),
                    );
                    const outputs = lines
                      .filter((l) => l.key === targetKey && Number(l.qty) > 0)
                      .map((l) => ({
                        ...sources[0],
                        id: undefined,
                        ...dest,
                        grade: l.grade,
                        quantity: Number(l.qty),
                        estimated: l.estimated || sources.some((s) => s.estimated),
                        unknown: false,
                      }));
                    return (
                      <div className="span" key={targetKey}>
                        <TankRiskPanel
                          title={locationName(tank, dest.sectionId) + ' · boylama sonrası'}
                          geometry={geometry.find((g) => g.id === dest.tankId)}
                          stocks={[...rows, ...outputs]}
                          share={(section?.share || 10000) / 10000}
                        />
                      </div>
                    );
                  })}
                <Button
                  type="button"
                  disabled={lines.length >= 12}
                  onClick={() => setLines([...lines, { grade: 'Satış', key: '', qty: '', estimated: false }])}
                >
                  + Satır
                </Button>
                <label>
                  Kayıp
                  <input type="number" name="loss" min="0" defaultValue="0" required />
                </label>
                <label className="span">
                  Sayım farkı açıklaması
                  <input name="note" maxLength={250} />
                </label>
              </>
            )}
          </div>
          {error && <Alert severity="error">{error}</Alert>}
        </DialogContent>
        <DialogActions>
          <Button onClick={close} disabled={busy}>
            İptal
          </Button>
          <Button variant="contained" type="submit" disabled={busy}>
            {busy
              ? 'Kaydediliyor…'
              : kind === 'join'
                ? 'Ayırıcıyı kaldır'
                : kind === 'split'
                  ? 'Bölmeyi uygula'
                  : kind === 'grade'
                    ? 'Dağıtımı kontrol et'
                    : 'Kaydet'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
