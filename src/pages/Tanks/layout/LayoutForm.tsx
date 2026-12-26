import { defaultShelfRule, refreshShelves, shelfRows } from '../../../utils/shelves';
import { TankRiskPanel } from './TankRiskPanel';
import { FormEvent, useState } from 'react';
import { Dialog, DialogActions, DialogContent, DialogTitle, Button, Alert } from '@mui/material';
import type { Plan, Zone, Point } from '../../../types/layout';
import {
  rectangle,
  areas,
  edge,
  extent,
  nextCode,
  rackGrid,
  validatePlan,
  rackRemainingWidth,
  checkRackCapacity,
  autoPlaceTank,
} from '../../../utils/layout';
import { newId } from '../../../services/layoutService';
import type { Focus } from './PlanCanvas';
import { partitions } from '../../../utils/partitions';
import type { Tank } from '../../../types/tank';
export type FormKind = 'floor' | 'room' | 'rack' | 'tank' | 'door' | 'place';
export type Edit = { kind: FormKind; edit?: boolean; doorId?: string; level?: number };
const nouns = {
  floor: 'Kat',
  room: 'Oda / alan',
  rack: 'Set',
  tank: 'Akvaryum',
  door: 'Kapı',
  place: 'Kayıtlı tankı yerleştir',
};
export function LayoutForm({
  form,
  plan,
  focus,
  apply,
  close,
  free,
  inline = false,
}: {
  form: Edit;
  plan: Plan;
  focus: Focus;
  apply: (next: Plan, id: string) => void;
  close: () => void;
  free: Tank[];
  inline?: boolean;
}) {
  const { floor, room, rack, tank } = focus,
    { kind, edit, doorId } = form;
  const r = edit ? rack : undefined,
    t = edit ? tank : undefined;
  const area = edit ? (kind === 'room' ? room : floor) : undefined;
  const door = room?.doors.find((d) => d.id === doorId);
  const [zone, setZone] = useState<Zone>(edit && room ? room.kind : 'room');
  const [levels, setLevels] = useState(String(r?.shelfHeights.length || 3)),
    [each, setEach] = useState(
      String(
        r
          ? Math.max(
              ...r.shelfHeights.map((_, i) => plan.tanks.filter((t) => t.rackId === r.id && t.level === i).length),
            )
          : 1,
      ),
    );
  const [rackW, setRackW] = useState(String(r?.w || 150));
  const [rackD, setRackD] = useState(String(r?.d || 50));
  const [gridW, setGridW] = useState<string>();
  const [gridD, setGridD] = useState<string>();
  const [gridH, setGridH] = useState('50');
  const [autoShelves, setAutoShelves] = useState(
    r ? !!r.shelfRule : !room?.name.toLocaleLowerCase('tr-TR').includes('yavru'),
  );
  const [rule, setRule] = useState(r?.shelfRule ?? defaultShelfRule);
  const countPreview = Math.min(12, Math.max(0, Math.floor(+levels) || 0));
  const rows = shelfRows(
    rule,
    countPreview,
    r
      ? plan.tanks.filter((t) => t.rackId === r.id)
      : +each > 0
        ? Array.from({ length: countPreview }, (_, level) => ({ level, h: +gridH }))
        : [],
  );
  const lastRow = rows[rows.length - 1];
  const totalHeight = lastRow ? +(lastRow.base + lastRow.height + rule.gap).toFixed(3) : 0;
  const [targetRackId, setTargetRackId] = useState(t?.rackId || rack?.id || '');
  const firstFree = rack?.shelfHeights.findIndex((_, i) => rackRemainingWidth(plan, rack, i) >= 1) ?? 0;
  const [level, setLevel] = useState(form.level ?? t?.level ?? Math.max(0, firstFree));
  const [automatic, setAutomatic] = useState(!edit);
  const targetRack = plan.racks.find((q) => q.id === targetRackId) || rack;
  const remainingWidth = targetRack ? rackRemainingWidth(plan, targetRack, level, t?.id) : 0;
  const [tankDims, setTankDims] = useState({
    w: t?.w || Math.max(1, Math.min(60, remainingWidth)),
    d: t?.d || Math.min(40, targetRack?.d || 40),
    h: t?.h || 30,
  });
  const [confirmMeasurements, setConfirmMeasurements] = useState(false);
  const [waterDepth, setWaterDepth] = useState(t?.waterDepthCm == null ? '' : String(t.waterDepthCm));
  const [warningLimit, setWarningLimit] = useState(t?.fishWarningLimit == null ? '' : String(t.fishWarningLimit));
  const [error, setError] = useState('');
  const [changed, setChanged] = useState(false);
  const [wall, setWall] = useState(door?.edge || 0);
  const size = area
    ? extent(area.outline)
    : {
        x: 0,
        z: 0,
        w: kind === 'floor' ? 1200 : zone === 'storage' ? 120 : 500,
        d: kind === 'floor' ? 900 : zone === 'storage' ? 45 : 400,
      };
  const center = (pts: Point[]) => {
    const b = extent(pts);
    return { x: b.x + b.w / 2, z: b.z + b.d / 2 };
  };
  function input(name: string, label: string, value: string | number, min = 1, max = 10000) {
    return (
      <label>
        {label}
        <input
          name={name}
          type={typeof value === 'number' ? 'number' : 'text'}
          defaultValue={value}
          onChange={(e) => {
            if (['w', 'd', 'h'].includes(name)) setTankDims((v) => ({ ...v, [name]: Number(e.target.value) }));
          }}
          required
          step="any"
          min={min}
          max={max}
          maxLength={70}
        />
      </label>
    );
  }
  const compartmentField = (
    <label>
      Bölme sayısı
      <select name="compartments" defaultValue="1">
        {Array.from({ length: 20 }, (_, i) => (
          <option key={i} value={i + 1}>
            {i === 0 ? 'Tek alan' : i + 1}
          </option>
        ))}
      </select>
    </label>
  );
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      str = (k: string) => String(f.get(k) || '').trim(),
      num = (k: string) => Number(str(k));
    const p = structuredClone(plan),
      a = p.rooms.find((a) => a.id === room?.id),
      b = p.racks.find((b) => b.id === rack?.id);
    const id = newId(),
      name = str('name'),
      w = num('w'),
      d = num('d'),
      h = num('h'),
      x = num('x'),
      z = num('z'),
      angle = num('angle');
    try {
      let select = id;
      if (kind === 'room' || kind === 'floor') {
        const outline = area
          ? area.outline.map((pt) => ({
              x: size.x + ((pt.x - size.x) * w) / size.w,
              z: size.z + ((pt.z - size.z) * d) / size.d,
            }))
          : rectangle(w, d);
        if (kind === 'floor') {
          if (edit) {
            select = floor!.id;
            Object.assign(p.floors.find((q) => q.id === select)!, { name, outline });
          } else p.floors.push({ id, name, outline });
        } else {
          const fields = { name, kind: zone, x, z, angle, h, outline };
          if (edit && a) {
            select = a.id;
            Object.assign(a, fields);
          } else p.rooms.push({ ...fields, id, floorId: floor!.id, doors: [] });
        }
      } else if (kind === 'door' && a) {
        const info = { edge: wall, width: num('width'), start: num('start') };
        if (door) Object.assign(a.doors.find((m) => m.id === door.id)!, info);
        else a.doors.push({ id, ...info });
        select = a.id;
      } else if (kind === 'rack' && a) {
        const count = Number(levels);
        if (!Number.isInteger(count) || count < 1 || count > 12) throw Error('1–12 raf seçin.');
        const heights = Array.from({ length: count }, (_, i) =>
          autoShelves ? rows[i].base : edit ? num('height' + i) : num('first') + num('gap') * i,
        );
        if (edit && b && p.tanks.some((t) => t.rackId === b.id && t.level >= count))
          throw Error('Kaldırılacak rafta akvaryum var. Önce tankları taşı veya kaldır.');
        const target =
          edit && b
            ? b
            : {
                id,
                roomId: a.id,
                name,
                prefix: str('prefix'),
                ...center(a.outline),
                angle: 0,
                w,
                d,
                shelfHeights: heights,
                sump: true,
                material: 'metal' as const,
              };
        if (!edit) p.racks.push(target);
        Object.assign(target, {
          name,
          w,
          d,
          material: str('material'),
          sump: f.has('sump'),
          prefix: str('prefix').toLocaleUpperCase('tr-TR'),
          angle,
          x,
          z,
          roomId: str('room') || a.id,
        });
        if (!/^[A-ZÇĞİÖŞÜ0-9]{1,12}$/.test(target.prefix)) throw Error('Geçerli bir önek seçin.');
        target.shelfHeights = heights;
        const configured = p.racks.find((rack) => rack.id === target.id)!;
        if (autoShelves) configured.shelfRule = { ...rule };
        else delete configured.shelfRule;
        if (!edit) {
          rackGrid(p, target, Number(each), num('tw'), num('td'), num('th'), newId);
          for (const member of p.tanks) {
            if (member.rackId === target.id) member.initialCompartments = num('compartments');
          }
        }
        checkRackCapacity(p, target);
        select = target.id;
      } else if ((kind === 'tank' || kind === 'place') && b) {
        const placement = p.tanks.find((q) => q.id === t?.id);
        const values = {
          rackId: str('rack') || b.id,
          w,
          h,
          d,
          level: num('level'),
          x,
          z,
          angle,
          ...(waterDepth !== '' ? { waterDepthCm: Number(waterDepth) } : {}),
          ...(warningLimit !== '' ? { fishWarningLimit: Number(warningLimit) } : {}),
        };
        if (
          waterDepth !== '' &&
          (!Number.isFinite(Number(waterDepth)) || Number(waterDepth) <= 0 || Number(waterDepth) > h)
        )
          throw Error('Su seviyesi tank yüksekliğini aşamaz.');
        if (warningLimit !== '' && (!Number.isSafeInteger(Number(warningLimit)) || Number(warningLimit) < 1))
          throw Error('Adet uyarı eşiği pozitif tam sayı olmalı.');
        if (placement) {
          Object.assign(placement, values);
          if (confirmMeasurements) {
            delete placement.provisionalDimensions;
            placement.measurementStatus = 'confirmed';
          }
          if (waterDepth === '') delete placement.waterDepthCm;
          if (warningLimit === '') delete placement.fishWarningLimit;
          select = placement.id;
        } else {
          const existing = kind === 'place' ? free.find((t) => t.id === str('free')) : undefined;
          if (kind === 'place' && !existing) throw Error('Tank seçin.');
          select = existing?.id || id;
          const newTank = {
            ...values,
            ...(!existing ? { initialCompartments: num('compartments') } : {}),
            id: select,
            code: existing?.code || nextCode(p, b.prefix),
          };
          if (automatic) autoPlaceTank(p, p.racks.find((q) => q.id === values.rackId)!, newTank);
          p.tanks.push(newTank);
        }
        checkRackCapacity(p, p.racks.find((q) => q.id === values.rackId)!);
      }
      refreshShelves(p);
      validatePlan(p);
      apply(p, select);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const right = room && room.floorId === floor?.id ? room.x + extent(room.outline).w : 0;
  const c = room ? center(room.outline) : { x: 0, z: 0 };
  const title = nouns[kind] + (kind === 'place' ? '' : edit || door ? ' düzenle' : ' ekle');
  const fields = (
    <>
      <div className="aq-fields">
        {kind === 'floor' || kind === 'room' ? (
          <>
            {input(
              'name',
              'Ad',
              area?.name || (kind === 'floor' ? 'Kat ' + (plan.floors.length + 1) : 'Oda ' + (plan.rooms.length + 1)),
            )}
            {kind === 'room' && (
              <label>
                Alan türü
                <select value={zone} onChange={(e) => setZone(e.target.value as Zone)}>
                  {Object.entries(areas).map(([key, value]) => (
                    <option value={key} key={key}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="aq-fields span" key={zone}>
              {input('w', 'En · cm', size.w)}
              {input('d', 'Derinlik · cm', size.d)}
            </div>
            {kind === 'room' && (
              <>
                {input('h', 'Yükseklik · cm', edit ? room!.h : zone === 'storage' ? 200 : 280)}
                {input('angle', 'Dönüş · °', edit ? room!.angle : 0, -360, 360)}
                {input('x', 'Katta X', edit ? room!.x : right, -50000)}
                {input('z', 'Katta Y', edit ? room!.z : room?.z || 0, -50000)}
              </>
            )}
          </>
        ) : kind === 'door' && room ? (
          <>
            <label className="span">
              Duvar
              <select value={wall} onChange={(e) => setWall(+e.target.value)}>
                {room.outline.map((_, i) => (
                  <option key={i} value={i}>
                    {i + 1}. duvar · {Math.round(edge(room.outline, i).length)} cm
                  </option>
                ))}
              </select>
            </label>
            {input('start', 'Köşeden uzaklık · cm', door?.start || 0, 0)}
            {input('width', 'Kapı eni · cm', door?.width || 90)}
            <small className="span">Duvarın ilk köşesinden ölçülür. Aynı duvara başka kapı da ekleyebilirsin.</small>
          </>
        ) : kind === 'rack' ? (
          <>
            {input('name', 'Set adı', r?.name || 'E seti')}
            {input('prefix', 'Yeni tank öneki', r?.prefix || 'E')}
            <label>
              Set eni · cm
              <input
                name="w"
                type="number"
                min="1"
                max="5000"
                step="any"
                required
                value={rackW}
                onChange={(e) => {
                  setRackW(e.target.value);
                  setGridW(undefined);
                }}
              />
            </label>
            <label>
              Set derinliği · cm
              <input
                name="d"
                type="number"
                min="1"
                max="5000"
                step="any"
                required
                value={rackD}
                onChange={(e) => {
                  setRackD(e.target.value);
                  setGridD(undefined);
                }}
              />
            </label>
            {edit && (
              <>
                <label>
                  Oda
                  <select name="room" defaultValue={r?.roomId}>
                    {plan.rooms.map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.name}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
            {!edit ? (
              <>
                <label>
                  Raf sayısı
                  <input
                    type="number"
                    min="1"
                    max="12"
                    value={levels}
                    onChange={(e) => setLevels(e.target.value)}
                    required
                  />
                </label>
                <label>
                  Her raftaki tank (aynı ölçü)
                  <input
                    type="number"
                    min="0"
                    max="20"
                    value={each}
                    onChange={(e) => {
                      setEach(e.target.value);
                      setGridW(undefined);
                    }}
                    required
                  />
                </label>
                <strong className="span">
                  {levels} raf × {each} tank = {+levels * +each} akvaryum
                </strong>

                {+each > 0 && (
                  <>
                    {compartmentField}
                    <label>
                      Tank eni · cm
                      <input
                        name="tw"
                        type="number"
                        min="1"
                        max={+rackW / Math.max(1, +each)}
                        step="any"
                        required
                        value={gridW ?? (+each <= 1 ? +rackW : Math.floor((+rackW / Math.max(1, +each)) * 100) / 100)}
                        onChange={(e) => setGridW(e.target.value)}
                      />
                    </label>
                    <label>
                      Tank derinliği · cm
                      <input
                        name="td"
                        type="number"
                        min="1"
                        max={+rackD}
                        step="any"
                        required
                        value={gridD ?? +rackD}
                        onChange={(e) => setGridD(e.target.value)}
                      />
                    </label>
                    <small className="span">
                      Her tank en fazla {Math.floor((+rackW / Math.max(1, +each)) * 100) / 100} cm eninde, {rackD} cm
                      derinlikte olabilir.
                    </small>
                    <label>
                      Tank yüksekliği · cm
                      <input
                        type="number"
                        name="th"
                        value={gridH}
                        min="1"
                        step="any"
                        required
                        onChange={(e) => setGridH(e.target.value)}
                      />
                    </label>
                  </>
                )}
                {+each === 0 && <small className="span">Boş raflara farklı ölçülerde tank ekleyebilirsin.</small>}
              </>
            ) : (
              <>
                <label className="span">
                  Raf sayısı
                  <input
                    type="number"
                    min="1"
                    max="12"
                    value={levels}
                    onChange={(e) => setLevels(e.target.value)}
                    required
                  />
                </label>
                <small className="span">Yeni raflar boş eklenir. Tankları istediğin rafa tek tek ekleyebilirsin.</small>
              </>
            )}
            <label className="span">
              <input type="checkbox" checked={autoShelves} onChange={(e) => setAutoShelves(e.target.checked)} /> Rafları
              tank yüksekliğine göre hesapla
            </label>
            {autoShelves ? (
              <>
                <details className="span" style={{ lineHeight: 1.6 }}>
                  <summary style={{ cursor: 'pointer', color: '#075f82' }}>Ölçüleri düzenle · cm</summary>
                  <div className="aq-fields">
                    {(
                      [
                        ['leg', 'Ayak yüksekliği'],
                        ['board', 'Tahta kalınlığı'],
                        ['gap', 'Tank üstü boşluk'],
                        ['empty', 'Boş raf için tank yüksekliği'],
                      ] as const
                    ).map(([key, label]) =>
                      key === 'empty' && !rows.some((row) => row.empty) ? null : (
                        <label key={key}>
                          {label} · cm
                          <input
                            type="number"
                            min={key === 'board' || key === 'empty' ? 1 : 0}
                            max="1000"
                            step="any"
                            required
                            defaultValue={rule[key]}
                            onChange={(e) => setRule({ ...rule, [key]: Number(e.target.value) })}
                          />
                        </label>
                      ),
                    )}
                  </div>
                </details>
                <div
                  className="span"
                  aria-live="polite"
                  style={{ background: '#eef8fc', padding: 12, borderRadius: 10, lineHeight: 1.6 }}
                >
                  <b>Tank tabanı · yerden yükseklik</b>
                  <small style={{ display: 'block' }}>
                    {rule.leg} cm ayak + {rule.board} cm tahta + her tankın üstünde {rule.gap} cm boşluk. Aynı rafta en
                    yüksek tank esas alınır.
                  </small>
                  {rows.map((row, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
                      <span>
                        {i + 1}. raf · {row.height} cm {row.empty ? 'ayrıldı' : 'tank'}
                      </span>
                      <b>{row.base} cm</b>
                    </div>
                  ))}
                  <div style={{ borderTop: '1px solid #bcd9e7', marginTop: 6, paddingTop: 6 }}>
                    Üst boşluk dahil <b>{totalHeight} cm</b>
                  </div>
                </div>
                {room && totalHeight > room.h && (
                  <Alert className="span" severity="warning">
                    Oda yüksekliği {room.h} cm. Set için {+(totalHeight - room.h).toFixed(2)} cm daha gerekiyor.
                  </Alert>
                )}
              </>
            ) : (
              <>
                <small className="span">Zeminden her tankın altına kadar ölç. En alttaki raf 1. raftır.</small>
                {edit ? (
                  Array.from({ length: countPreview }, (_, i) => (
                    <div key={i}>
                      {input(
                        'height' + i,
                        i + 1 + '. raf · yerden cm',
                        r?.shelfHeights[i] ??
                          (r?.shelfHeights[r.shelfHeights.length - 1] || 0) +
                            70 * (i - (r?.shelfHeights.length || 0) + 1),
                        0,
                        1000,
                      )}
                    </div>
                  ))
                ) : (
                  <>
                    {input('first', 'İlk raf · yerden cm', 0, 0)}
                    {input('gap', 'İki taban arası · cm', 70)}
                  </>
                )}
              </>
            )}
            {input('x', 'Merkez X', r?.x ?? rack?.x ?? c.x, -50000)}
            {input('z', 'Merkez Y', r?.z ?? (rack ? rack.z + rack.d / 2 + 40 : c.z), -50000)}
            {input('angle', 'Dönüş · °', r?.angle ?? 270, -360, 360)}
            <label>
              Gövde
              <select name="material" defaultValue={r?.material}>
                <option value="metal">Metal</option>
                <option value="wood">Ahşap</option>
              </select>
            </label>
            <label>
              <input type="checkbox" name="sump" defaultChecked={r?.sump ?? false} /> Ortak sump
            </label>
          </>
        ) : (
          rack && (
            <>
              {kind === 'place' && (
                <label className="span">
                  Yerleştirilmemiş tank
                  <select name="free">
                    {free.map((t) => (
                      <option value={t.id} key={t.id}>
                        {t.code} · {partitions(t).length} bölüm
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {edit && (
                <label>
                  Set
                  <select
                    name="rack"
                    value={targetRackId}
                    onChange={(e) => {
                      setTargetRackId(e.target.value);
                      setLevel(0);
                    }}
                  >
                    {plan.racks.map((k) => (
                      <option value={k.id} key={k.id}>
                        {k.name} · {plan.rooms.find((r) => r.id === k.roomId)?.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                Raf
                <select name="level" value={level} onChange={(e) => setLevel(+e.target.value)}>
                  {targetRack!.shelfHeights.map((_, i) => (
                    <option key={i} value={i} disabled={!edit && rackRemainingWidth(plan, targetRack!, i) < 1}>
                      {i + 1}. raf · {+rackRemainingWidth(plan, targetRack!, i, t?.id).toFixed(2)} cm boş
                    </option>
                  ))}
                </select>
              </label>
              {!edit && kind === 'tank' && compartmentField}
              <strong className="span">
                Raf eni: {targetRack?.w} cm · Kalan: {remainingWidth} cm
              </strong>
              {t?.sourceCode && (
                <small className="span">
                  Dosya etiketi: {t.sourceCode} · Ölçü kaynağı: {t.measurementStatus || 'bilinmiyor'}
                </small>
              )}
              {!!t?.provisionalDimensions?.length && (
                <Alert severity="warning" className="span">
                  Eksik ölçüler temsili: {t.provisionalDimensions.join(', ')}. Ölçüleri girip teyit etmeden litre
                  hesaplanmaz.
                </Alert>
              )}
              {t?.sourceCode && (
                <label className="span">
                  <input
                    type="checkbox"
                    checked={confirmMeasurements}
                    onChange={(e) => setConfirmMeasurements(e.target.checked)}
                  />{' '}
                  Ölçüleri ölçtüm ve teyit ettim
                </label>
              )}
              {input('w', 'En · cm', t?.w || Math.max(1, Math.min(60, remainingWidth)), 1, remainingWidth)}
              {input('d', 'Derinlik · cm', t?.d || Math.min(40, targetRack!.d), 1, targetRack!.d)}
              {input('h', 'Yükseklik · cm', t?.h || 30)}
              <label>
                Su seviyesi · cm (isteğe bağlı)
                <input
                  type="number"
                  min="0.1"
                  max={tankDims.h}
                  step="any"
                  value={waterDepth}
                  onChange={(e) => setWaterDepth(e.target.value)}
                />
              </label>
              <label>
                Adet uyarı eşiğin (isteğe bağlı)
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={warningLimit}
                  onChange={(e) => setWarningLimit(e.target.value)}
                />
              </label>
              <small className="span">
                Eşik senin hatırlatma sınırındır; biyolojik güvenli kapasite anlamına gelmez. Tür/boy değiştiğinde
                yeniden değerlendir.
              </small>
              <TankRiskPanel
                geometry={{
                  ...tankDims,
                  ...(!confirmMeasurements && t?.provisionalDimensions
                    ? { provisionalDimensions: t.provisionalDimensions }
                    : {}),
                  ...(waterDepth !== '' ? { waterDepthCm: Number(waterDepth) } : {}),
                }}
                geometryOnly
              />
              {!edit && (
                <label className="span">
                  <input type="checkbox" checked={automatic} onChange={(e) => setAutomatic(e.target.checked)} />{' '}
                  Otomatik yerleştir
                </label>
              )}
              {automatic && !edit ? (
                <small className="span">
                  Uygun boşluğa yerleştirilir; gerekirse yalnızca bu raftaki tanklar hizalanır.
                </small>
              ) : (
                <>
                  {input('x', 'Soldan · cm', t?.x ?? 0, -5000)}
                  {input('z', 'Önden · cm', t?.z ?? 0, -5000)}
                </>
              )}
              {input('angle', 'Dönüş · °', t?.angle || 0, -360, 360)}
            </>
          )
        )}
      </div>
      {error && <Alert severity="error">{error}</Alert>}
    </>
  );
  const actions = (
    <>
      <Button onClick={close} disabled={inline && !changed}>
        {inline ? 'Vazgeç' : 'İptal'}
      </Button>
      <Button type="submit" variant="contained" disabled={inline && !changed}>
        {inline ? 'Taslağa uygula' : 'Taslağa kaydet'}
      </Button>
    </>
  );
  if (inline)
    return (
      <form className="aq-inline-form" onSubmit={save} onChange={() => setChanged(true)}>
        <h3>
          {kind === 'floor' ? floor?.name : kind === 'room' ? room?.name : kind === 'rack' ? rack?.name : tank?.code}
        </h3>
        {fields}
        <div className="aq-inline-actions">
          {changed && <small>Henüz taslağa uygulanmadı.</small>}
          {actions}
        </div>
      </form>
    );
  return (
    <Dialog open onClose={close} maxWidth="sm" fullWidth className="bom-editor">
      <form className="aq-layout-dialog-form" onSubmit={save}>
        <DialogTitle>{title}</DialogTitle>
        <DialogContent>{fields}</DialogContent>
        <DialogActions>{actions}</DialogActions>
      </form>
    </Dialog>
  );
}
