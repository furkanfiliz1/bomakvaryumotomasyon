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
} from '../../../utils/layout';
import { newId } from '../../../services/layoutService';
import type { Focus } from './PlanCanvas';
import { partitions } from '../../../utils/partitions';
import type { Tank } from '../../../types/tank';
export type FormKind = 'floor' | 'room' | 'rack' | 'tank' | 'door' | 'place';
export type Edit = { kind: FormKind; edit?: boolean; doorId?: string };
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
  const sample = plan.tanks.find((q) => q.rackId === r?.id);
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
  const [rackW, setRackW] = useState(String(r?.w || 200));
  const [rackD, setRackD] = useState(String(r?.d || 60));
  const [targetRackId, setTargetRackId] = useState(t?.rackId || rack?.id || '');
  const [level, setLevel] = useState(t?.level || 0);
  const targetRack = plan.racks.find((q) => q.id === targetRackId) || rack;
  const remainingWidth = targetRack ? rackRemainingWidth(plan, targetRack, level, t?.id) : 0;
  const [reset, setReset] = useState(!edit);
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
          required
          step="any"
          min={min}
          max={max}
          maxLength={70}
        />
      </label>
    );
  }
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
        const heights = Array.from({ length: count }, (_, i) => num('first') + num('gap') * i);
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
        if (reset) {
          target.shelfHeights = heights;
          const old = p.tanks.filter((q) => q.rackId === target.id);
          rackGrid(p, target, Number(each), num('tw'), num('td'), num('th'), newId, f.has('uniform'));
          const removed = old.filter((q) => !p.tanks.some((t) => t.id === q.id));
          if (
            removed.length &&
            !confirm(
              removed.map((t) => t.code).join(', ') +
                ' plandan kaldırılacak. Onaylı tanklar ve balıklar kaybolmaz. Devam edilsin mi?',
            )
          )
            return;
        } else target.shelfHeights = target.shelfHeights.map((_, i) => num('height' + i));
        checkRackCapacity(p, target);
        select = target.id;
      } else if ((kind === 'tank' || kind === 'place') && b) {
        const placement = p.tanks.find((q) => q.id === t?.id);
        const values = { rackId: str('rack') || b.id, w, h, d, level: num('level'), x, z, angle };
        if (placement) {
          Object.assign(placement, values);
          select = placement.id;
        } else {
          const existing = kind === 'place' ? free.find((t) => t.id === str('free')) : undefined;
          if (kind === 'place' && !existing) throw Error('Tank seçin.');
          select = existing?.id || id;
          p.tanks.push({ ...values, id: select, code: existing?.code || nextCode(p, b.prefix) });
        }
        checkRackCapacity(p, p.racks.find((q) => q.id === values.rackId)!);
      }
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
                onChange={(e) => setRackW(e.target.value)}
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
                onChange={(e) => setRackD(e.target.value)}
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
                <label className="span">
                  <input type="checkbox" checked={reset} onChange={(e) => setReset(e.target.checked)} /> Raf / tank
                  sayısını düzenle
                </label>
              </>
            )}
            {reset ? (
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
                  Her raftaki tank
                  <input
                    type="number"
                    min="0"
                    max="20"
                    value={each}
                    onChange={(e) => setEach(e.target.value)}
                    required
                  />
                </label>
                <strong className="span">
                  {levels} raf × {each} tank = {+levels * +each} akvaryum
                </strong>
                {input('first', 'İlk raf · cm', r?.shelfHeights[0] ?? 45, 0)}
                {input('gap', 'Raf aralığı · cm', 65)}
                {input(
                  'tw',
                  'Tank eni · cm',
                  Math.min(sample?.w || 200, +rackW / Math.max(1, +each)),
                  1,
                  +rackW / Math.max(1, +each),
                )}
                {input('td', 'Tank derinliği · cm', Math.min(sample?.d || 50, +rackD), 1, +rackD)}
                <small className="span">
                  Her tank en fazla {Math.floor((+rackW / Math.max(1, +each)) * 100) / 100} cm eninde, {rackD} cm
                  derinlikte olabilir.
                </small>
                {input('th', 'Tank yüksekliği · cm', sample?.h || 50)}
                {edit && (
                  <label>
                    <input type="checkbox" name="uniform" /> Ölçüleri kalan tanklara da uygula
                  </label>
                )}
              </>
            ) : (
              r?.shelfHeights.map((v, i) => <div key={i}>{input('height' + i, i + 1 + '. raf yüksekliği', v, 0)}</div>)
            )}
            {input('x', 'Merkez X', r?.x ?? rack?.x ?? c.x, -50000)}
            {input('z', 'Merkez Y', r?.z ?? (rack ? rack.z + rack.d / 2 + 40 : c.z), -50000)}
            {input('angle', 'Dönüş · °', r?.angle || 0, -360, 360)}
            <label>
              Gövde
              <select name="material" defaultValue={r?.material}>
                <option value="metal">Metal</option>
                <option value="wood">Ahşap</option>
              </select>
            </label>
            <label>
              <input type="checkbox" name="sump" defaultChecked={r?.sump ?? true} /> Ortak sump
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
                    <option key={i} value={i}>
                      {i + 1}. raf
                    </option>
                  ))}
                </select>
              </label>
              <strong className="span">
                Raf eni: {targetRack?.w} cm · Kalan: {remainingWidth} cm
              </strong>
              {input('w', 'En · cm', t?.w || Math.max(1, Math.min(60, remainingWidth)), 1, remainingWidth)}
              {input('d', 'Derinlik · cm', t?.d || Math.min(40, targetRack!.d), 1, targetRack!.d)}
              {input('h', 'Yükseklik · cm', t?.h || 30)}
              {input('x', 'Soldan · cm', t?.x ?? 0, -5000)}
              {input('z', 'Önden · cm', t?.z ?? 0, -5000)}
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
