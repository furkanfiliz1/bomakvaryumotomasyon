import { mergeFryLineage } from '../utils/fryLineage';
import { stockPurpose, validPurpose } from '../utils/stockPurpose';
import { doc, runTransaction, Timestamp } from 'firebase/firestore';
import { db } from '../config/firebase';
import { activeTank } from './layoutService';
import { resolveSection, stockKey, intakeKey } from '../utils/partitions';
import type { StockPurpose, TankStock } from '../types/tank';
import type { Destination } from '../types/layout';

export type Entry = Pick<
  TankStock,
  | 'frySourceIds'
  | 'fryAgeFrom'
  | 'fryAgeThrough'
  | 'ageUncertain'
  | 'purpose'
  | 'colony'
  | 'fishTypeId'
  | 'fishTypeName'
  | 'categoryName'
  | 'grade'
  | 'size'
  | 'unknown'
  | 'estimated'
  | 'quantity'
  | 'estimatedPrice'
  | 'unitCost'
  | 'origin'
> &
  Destination;
function natural(q: number) {
  if (!Number.isSafeInteger(q) || q < 0) throw Error('Negatif olmayan tam adet gerekli.');
  return q;
}
function amount(n: number) {
  if (!Number.isFinite(n) || n < 0) throw Error('Geçersiz fiyat.');
  return n;
}
const originOf = (s: TankStock) => s.origin || (s.unitCost ? 'purchase' : 'own');
function key(s: Entry) {
  return stockKey(
    s.tankId,
    s.sectionId,
    s.fishTypeId,
    s.grade || '',
    s.size || 'medium',
    s.origin || 'own',
    s.unknown ? 'unknown' : s.estimated ? 'estimate' : 'exact',
    stockPurpose(s),
    !!s.colony,
  );
}
function unchanged(s: TankStock, before: TankStock) {
  if (
    !s ||
    s.tankId !== before.tankId ||
    s.fishTypeId !== before.fishTypeId ||
    s.quantity !== before.quantity ||
    (s.version || 0) !== (before.version || 0)
  )
    throw Error('Stok değişti. Güncel miktarı yeniden kontrol edin.');
}
function credit(s: TankStock | undefined, item: Entry) {
  if (
    s &&
    (s.tankId !== item.tankId ||
      s.fishTypeId !== item.fishTypeId ||
      (s.sectionId || 'main') !== item.sectionId ||
      !!s.estimated !== !!item.estimated ||
      !!s.unknown !== !!item.unknown ||
      originOf(s) !== item.origin ||
      stockPurpose(s) !== stockPurpose(item) ||
      !!s.colony !== !!item.colony ||
      (s.grade || '') !== (item.grade || ''))
  )
    throw Error('Stok niteliği değişti. Yeni grup seçin.');
  const old = natural(s?.quantity || 0),
    quantity = natural(old + item.quantity);
  const totalCost = old * amount(s?.unitCost || 0) + item.quantity * amount(item.unitCost || 0);
  return {
    quantity,
    totalCost,
    unitCost: quantity ? totalCost / quantity : 0,
    version: (s?.version || 0) + 1,
    lastUpdated: Timestamp.now(),
  };
}
export async function receive(input: Entry, op: string, rememberGradePrice = false) {
  if (!input.fishTypeId || (!input.unknown && !natural(input.quantity)) || (input.unknown && input.quantity !== 0))
    throw Error('Tür ve geçerli adet gerekli.');
  const item = {
    ...input,
    purpose: validPurpose(input.purpose || 'sale'),
    colony: input.purpose === 'breeding' && !!input.colony,
    origin: input.origin || 'own',
    size: input.size || 'medium',
    estimated: !!input.estimated,
    unknown: !!input.unknown,
  } as Entry;

  return runTransaction(db, async (tx) => {
    const history = doc(db, 'tankMovements', op);
    const receipt = (await tx.get(history)).data();
    if (receipt) return receipt.stockId as string;
    const id = await intakeKey(key(item), item, async (id) => (await tx.get(doc(db, 'tankStocks', id))).data());
    const t = await activeTank(tx, item.tankId, item.sectionId);
    if (resolveSection(t, item.sectionId)?.id !== item.sectionId) throw Error('Bölme değişti. Hedefi yeniden seçin.');
    const fishRef = doc(db, 'fishes', item.fishTypeId);
    const fish = (await tx.get(fishRef)).data();
    if (!fish) throw Error('Balık türü bulunamadı.');
    const r = doc(db, 'tankStocks', id),
      old = (await tx.get(r)).data() as TankStock | undefined;
    const fields = credit(old, item);
    tx.set(r, {
      ...(old || {}),
      ...item,
      ...fields,
      ...mergeFryLineage([...(old?.quantity ? [old] : []), item]),
      ...(t.inventoryId ? { inventoryId: t.inventoryId } : {}),
      tankName: t.name,
      fishTypeName: fish.name,
      categoryName: item.categoryName || '',
      estimatedPrice: amount(item.estimatedPrice ?? old?.estimatedPrice ?? 0),
    });
    if (rememberGradePrice && item.grade && stockPurpose(item) === 'sale') {
      tx.update(fishRef, {
        gradePrices: { ...(fish.gradePrices || {}), [item.grade]: amount(item.estimatedPrice ?? 0) },
      });
    }
    tx.set(history, {
      type: 'add',
      tankId: item.tankId,
      stockId: id,
      quantity: item.quantity,
      unknown: !!item.unknown,
      at: Timestamp.now(),
    });
    return id;
  });
}
export async function recount(
  before: TankStock,
  qty: number,
  loss: number,
  estimated: boolean,
  price: number,
  op: string,
) {
  const quantity = natural(natural(qty) - natural(loss));
  return runTransaction(db, async (tx) => {
    const history = doc(db, 'tankMovements', op);
    if ((await tx.get(history)).exists()) return;
    const r = doc(db, 'tankStocks', before.id!),
      s = (await tx.get(r)).data() as TankStock;
    unchanged(s, before);
    const t = await activeTank(tx, s.tankId, s.sectionId || 'main');
    if (t.inventoryId !== s.inventoryId) throw Error('Arşiv stoku değiştirilemez.');
    const cost = Number(s.unitCost || 0);
    tx.update(r, {
      quantity,
      estimated,
      unknown: false,
      estimatedPrice: amount(price),
      totalCost: cost * quantity,
      deathCount: (s.deathCount || 0) + loss,
      totalDeathLoss: (s.totalDeathLoss || 0) + loss * cost,
      version: (s.version || 0) + 1,
      lastUpdated: Timestamp.now(),
    });
    tx.set(history, {
      type: 'count',
      stockId: before.id,
      tankId: s.tankId,
      before: s.quantity,
      quantity,
      loss,
      estimated,
      at: Timestamp.now(),
    });
  });
}
export interface Output extends Destination {
  grade: string;
  quantity: number;
  estimated: boolean;
}
export function validateDistribution(
  sources: TankStock[],
  outputs: Output[],
  loss: number,
  partial = false,
  note = '',
) {
  if (!sources.length || !outputs.length || new Set(sources.map((s) => s.id)).size !== sources.length)
    throw Error('Kaynak ve hedef seçin.');
  if (
    sources.some(
      (s) =>
        !s.id ||
        !natural(s.quantity) ||
        s.unknown ||
        s.fishTypeId !== sources[0].fishTypeId ||
        stockPurpose(s) !== stockPurpose(sources[0]) ||
        !!s.colony !== !!sources[0].colony ||
        originOf(s) !== originOf(sources[0]),
    )
  )
    throw Error('Aynı tür, kaynak ve kullanım amacından sayılmış gruplar seçin.');
  const sent = outputs.reduce((v, o) => {
    if (!natural(o.quantity)) throw Error('Adet girin.');
    return v + o.quantity;
  }, 0);
  const total = sources.reduce((n, s) => n + s.quantity, 0),
    variance = total - sent - natural(loss);
  if (
    partial &&
    (sources.length !== 1 ||
      outputs.length !== 1 ||
      variance < 0 ||
      loss ||
      outputs[0].estimated !== !!sources[0].estimated ||
      outputs[0].grade !== (sources[0].grade || ''))
  )
    throw Error('Taşıma adedi veya grup geçersiz.');
  if (loss > total) throw Error('Kayıp sayısı kaynak toplamını aşamaz.');
  if (!partial && variance !== 0 && (!sources.some((s) => s.estimated) || !note.trim()))
    throw Error('Net kaynak tamamen dağıtılmalı. Tahmini sayım farkı için açıklama girin.');
  return { sent, total, variance };
}
export async function distribute(
  sources: TankStock[],
  outputs: Output[],
  loss: number,
  op: string,
  partial = false,
  note = '',
) {
  const { sent, total, variance } = validateDistribution(sources, outputs, loss, partial, note);
  return runTransaction(db, async (tx) => {
    const history = doc(db, 'tankMovements', op);
    if ((await tx.get(history)).exists()) return;
    const ids = [...new Set([...sources, ...outputs].map((o) => o.tankId))];
    const tanks = new Map(await Promise.all(ids.map(async (id) => [id, await activeTank(tx, id)] as const)));
    const first = sources[0],
      origin = originOf(first);
    const priceByGrade = partial ? {} : (await tx.get(doc(db, 'fishes', first.fishTypeId))).data()?.gradePrices || {};

    const list: Entry[] = outputs.map((o) => {
      const target = tanks.get(o.tankId)!;
      if (resolveSection(target, o.sectionId)?.id !== o.sectionId) throw Error('Bölme değişti. Hedefi tekrar seçin.');
      if (partial && first.tankId === o.tankId && resolveSection(target, first.sectionId)?.id === o.sectionId)
        throw Error('Farklı bir hedef seçin.');
      return {
        ...o,
        purpose: stockPurpose(first),
        colony: !!first.colony,
        ...mergeFryLineage(sources),
        origin,
        fishTypeId: first.fishTypeId,
        fishTypeName: first.fishTypeName || '',
        categoryName: first.categoryName || '',
        size: first.size || 'medium',
        estimatedPrice:
          stockPurpose(first) === 'sale' && !partial
            ? (priceByGrade[o.grade] ?? first.estimatedPrice ?? 0)
            : first.estimatedPrice || 0,
        unknown: false,
      };
    });
    const targets = await Promise.all(
      list.map((o) => intakeKey(key(o), o, async (id) => (await tx.get(doc(db, 'tankStocks', id))).data())),
    );
    const keys = [...new Set([...sources.map((s) => s.id!), ...targets])];
    const docs = await Promise.all(keys.map((id) => tx.get(doc(db, 'tankStocks', id))));
    const values = new Map(docs.map((s) => [s.id, s.data() as TankStock | undefined]));
    let cost = 0;
    for (const row of sources) {
      const s = values.get(row.id!)!;
      unchanged(s, row);
      if (
        tanks.get(s.tankId)!.inventoryId !== s.inventoryId ||
        s.unknown ||
        !resolveSection(tanks.get(s.tankId), s.sectionId)
      )
        throw Error('Kaynak değişti.');
      const qty = partial ? sent : s.quantity;
      cost += qty * (s.unitCost || 0);
      values.set(row.id!, {
        ...s,
        quantity: s.quantity - qty,
        totalCost: (s.quantity - qty) * (s.unitCost || 0),
        lastUpdated: Timestamp.now(),
        version: (s.version || 0) + 1,
      });
    }
    for (const [index, o] of list.entries()) {
      const id = targets[index],
        prev = values.get(id),
        tank = tanks.get(o.tankId)!;
      o.unitCost = cost / (sent + loss);
      values.set(id, {
        ...prev,
        ...o,
        ...credit(prev, o),
        ...mergeFryLineage([...(prev?.quantity ? [prev] : []), o]),
        tankName: tank.name,
        ...(tank.inventoryId ? { inventoryId: tank.inventoryId } : {}),
      });
    }
    if (loss) {
      let counted = 0,
        assigned = 0;
      for (const row of sources) {
        const s = values.get(row.id!)!;
        counted += row.quantity;
        const n = Math.round((loss * counted) / total) - assigned;
        assigned += n;
        s.deathCount = (s.deathCount || 0) + n;
        s.totalDeathLoss = (s.totalDeathLoss || 0) + n * (cost / (sent + loss));
      }
    }
    docs.forEach((s) => tx.set(s.ref, values.get(s.id)!));
    tx.set(history, {
      type: partial ? 'transfer' : 'grade',
      sources: sources.map((s) => ({ id: s.id, quantity: partial ? sent : s.quantity })),
      outputs: list.map((o, i) => ({ ...o, stockId: targets[i] })),
      loss,
      note,
      variance: partial ? 0 : variance,
      at: Timestamp.now(),
    });
  });
}

export async function setStockPurpose(before: TankStock, value: StockPurpose, operationId: string) {
  const purpose = validPurpose(value);
  await runTransaction(db, async (tx) => {
    const history = doc(db, 'tankMovements', operationId);
    const previous = await tx.get(history);
    if (previous.exists()) {
      if (
        previous.data().type !== 'purpose' ||
        previous.data().stockId !== before.id ||
        previous.data().purpose !== purpose
      )
        throw Error('İşlem kimliği başka bir işleme ait.');
      return;
    }
    const target = doc(db, 'tankStocks', before.id!);
    const snap = await tx.get(target);
    const stock = snap.data() as TankStock;
    unchanged(stock, before);
    const tank = await activeTank(tx, stock.tankId, stock.sectionId || 'main');
    if (tank.inventoryId !== stock.inventoryId) throw Error('Arşiv stokunun amacı değiştirilemez.');
    tx.update(target, {
      purpose,
      ...(purpose === 'sale' ? { colony: false } : {}),
      version: (stock.version || 0) + 1,
      lastUpdated: Timestamp.now(),
    });
    tx.set(history, {
      type: 'purpose',
      stockId: before.id,
      beforePurpose: stockPurpose(stock),
      purpose,
      at: Timestamp.now(),
    });
  });
}
