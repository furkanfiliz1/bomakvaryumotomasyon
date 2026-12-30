import { ColonyPairDialog } from './ColonyPairDialog';
import { VisualTarget } from '../../../components/shared/VisualTarget';
import SearchSelect from '../../../components/shared/SearchSelect';
import { TankRiskPanel } from './TankRiskPanel';
import type { Placement } from '../../../types/layout';
import { useState, FormEvent } from 'react';
import { Dialog, DialogTitle, DialogActions, DialogContent, Button, Alert } from '@mui/material';
import { newId, changeDivider } from '../../../services/layoutService';
import { distribute, recount, removeStockQuantity, validateDistribution } from '../../../services/stockMovementService';
import {
  destination,
  locations,
  grades,
  gradeLabel,
  partitions,
  sectionName,
  resolveSection,
  portion,
  stockLabel,
  locationName,
} from '../../../utils/partitions';
import type { TankStock, Tank } from '../../../types/tank';
import type { Fish } from '../../../types/fish';
import { StockEntryDialog } from './StockEntryDialog';

export type FishTask = {
  kind: 'add' | 'count' | 'split' | 'join' | 'move' | 'regrade' | 'grade' | 'remove' | 'pair';
  source?: TankStock;
  target: Tank;
  slot: string;
  width: number;
};
const titles = {
  add: 'Balık ekle',
  count: 'Sayım ve kayıp',
  remove: 'Yanlış stok kaydını düzelt',
  split: 'Akvaryumu böl',
  join: 'Ayırıcıyı kaldır',
  move: 'Balık taşı',
  regrade: 'Boy değiştir',
  grade: 'Toplu boylama',
  pair: 'Koloniden çift ayır',
};
export type StockDialogProps = {
  task: FishTask;
  geometry: Placement[];
  occupancy: TankStock[];
  close: () => void;
  stocks: TankStock[];
  tanks: Tank[];
  fishes: Fish[];
  author: string;
  done: (text: string, id: string, slot: string) => void;
};
export function StockDialog(props: StockDialogProps) {
  if (props.task.kind === 'pair' && props.task.source)
    return <ColonyPairDialog source={props.task.source} tanks={props.tanks} occupancy={[...props.stocks, ...props.occupancy]} close={props.close} done={props.done} />;
  return props.task.kind === 'add' ? <StockEntryDialog {...props} /> : <StockOperationDialog {...props} />;
}
function StockOperationDialog({ task, geometry, occupancy, close, stocks, tanks, author, done }: StockDialogProps) {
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
  const [splitCount, setSplitCount] = useState(2);
  const [keepIndex, setKeepIndex] = useState(0);
  const [sources, setSources] = useState<TankStock[]>([]);
  const [lines, setLines] = useState(
    ['Satış üstü', 'Satış', 'Satış altı', 'Piç'].map((grade) => ({ grade, key: '', qty: '', estimated: false })),
  );
  const [preview, setPreview] = useState({
    qty: kind === 'move' || kind === 'regrade' ? String(source?.quantity || '') : '',
    loss: '0',
    precision: source?.estimated ? 'estimated' : 'exact',
  });
  const [key, setKey] = useState(target.id + '|' + slot);
  const [newGrade, setNewGrade] = useState(source?.grade || '');
  const singleGrade = kind === 'move' || kind === 'regrade';
  const sameSection =
    source?.tankId === destination(key).tankId &&
    resolveSection(
      tanks.find((t) => t.id === source?.tankId),
      source?.sectionId,
    )?.id === destination(key).sectionId;
  const noChange = singleGrade && sameSection && newGrade === (source?.grade || '');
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
  const gradeOptions = grades.map((g) => (
    <option key={g} value={g}>
      {gradeLabel(g)}
    </option>
  ));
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
      } else if (kind === 'remove' && source)
        await removeStockQuantity(source, source.unknown ? 0 : num('qty'), op, str('note'));
      else if (kind === 'count' && source)
        await recount(
          source,
          num('qty'),
          num('loss'),
          str('precision') === 'estimated',
          source.estimatedPrice || 0,
          op,
        );
      else if (singleGrade && source)
        await distribute(
          [source],
          [{ ...dest, grade: newGrade, quantity: num('qty'), estimated: !!source.estimated }],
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
                    gradeLabel(o.grade) +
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
            : kind === 'remove'
              ? 'Yanlış stok kaydı düzeltildi.'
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
            loss: String(f.get('loss') || '0'),
            precision: String(f.get('precision') || 'estimated'),
          });
        }}
      >
        <DialogTitle>
          {titles[kind]} · {locationName(target, slot)}
        </DialogTitle>
        <DialogContent>
          {['move', 'regrade', 'count'].includes(kind) &&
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
              const qty = Math.max(
                0,
                Number(preview.qty || (kind === 'count' ? source?.quantity : 0)) -
                  (kind === 'count' ? Number(preview.loss) : 0),
              );
              if (kind === 'count' && source) {
                const i = rows.findIndex((s) => s.id === source.id);
                if (i >= 0)
                  rows[i] = { ...rows[i], quantity: qty, estimated: preview.precision === 'estimated', unknown: false };
              } else if (qty > 0 && source) {
                const i = rows.findIndex((s) => s.id === source.id);
                if (i >= 0) rows[i].quantity = Math.max(0, rows[i].quantity - qty);
                rows.push({ ...source, ...dest, grade: newGrade, quantity: qty });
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
            {kind === 'remove' && source && (
              <>
                <strong className="span">
                  {source.fishTypeName} · {portion(source)}
                </strong>
                {!source.unknown && (
                  <label className="span">
                    Kaldırılacak adet
                    <input
                      type="number"
                      name="qty"
                      min="1"
                      max={source.quantity}
                      defaultValue={source.quantity}
                      required
                    />
                  </label>
                )}
                <label className="span">
                  Açıklama (isteğe bağlı)
                  <input name="note" maxLength={250} placeholder="Yanlış giriş" />
                </label>
                <small className="span">Sadece bu stok azalır. Satış, alış ve ölüm geçmişi değişmez.</small>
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
            {singleGrade && source && (
              <>
                <strong className="span">
                  {source.tankName} {source.sectionName} → {source.fishTypeName} · {stockLabel(source)} ·{' '}
                  {portion(source)}
                </strong>
                {kind === 'move' && (
                  <div className="span">
                    <VisualTarget
                      tanks={tanks}
                      options={options}
                      value={key}
                      onChange={setKey}
                      source={source.tankId + '|' + (source.sectionId || 'main')}
                      initiallyOpen={sameSection}
                    />
                  </div>
                )}
                {kind === 'move' && (
                  <label className="span">
                    Hedef tank ve bölüm
                    <SearchSelect
                      label="Hedef tank ve bölüm"
                      options={options}
                      value={key}
                      onChange={setKey}
                      required
                    />
                  </label>
                )}
                <div className="span aq-choice-field" role="group" aria-label="Yeni boy grubu">
                  <span className="aq-choice-label">Yeni boy grubu</span>
                  <div className="aq-choice-grid three">
                    {(!grades.includes(source.grade || '') ? [source.grade || '', ...grades] : grades).map((grade) => (
                      <button
                        type="button"
                        key={grade}
                        aria-pressed={grade === newGrade}
                        onClick={() => setNewGrade(grade)}
                      >
                        {gradeLabel(grade) || 'Mevcut boy'}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="span">
                  {kind === 'regrade' ? 'Boyu değişecek adet' : 'Taşınacak adet'}
                  <input
                    type="number"
                    name="qty"
                    required
                    min="1"
                    max={source.quantity}
                    defaultValue={source.quantity}
                  />
                </label>
                {kind === 'move' && (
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
                )}
                <small className="span">
                  {kind === 'regrade'
                    ? 'Seçilen adet yeni boy grubuna geçer. Kalan balıklar aynı boyda kalır.'
                    : 'Hedefteki diğer gruplar korunur. Uygun stok varsa o gruba eklenir.'}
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
          <Button
            color={kind === 'remove' ? 'error' : 'primary'}
            variant="contained"
            type="submit"
            disabled={busy || noChange}
          >
            {busy
              ? 'Kaydediliyor…'
              : kind === 'join'
                ? 'Ayırıcıyı kaldır'
                : kind === 'split'
                  ? 'Bölmeyi uygula'
                  : kind === 'grade'
                    ? 'Dağıtımı kontrol et'
                    : kind === 'remove'
                      ? 'Stoku düzelt'
                      : 'Kaydet'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
