import { calendarDay } from './reportPeriod';
import { CountKind, FryBatch } from '../types/breeding';
export const countLabels: Record<CountKind, string> = { unknown: 'Sayılmadı', estimated: 'Tahmini', exact: 'Net' };
export function batchCount(batch: Pick<FryBatch, 'quantity' | 'countKind'>) {
  return batch.countKind === 'unknown' || batch.quantity == null
    ? 'Sayılmadı'
    : (batch.countKind === 'estimated' ? '≈ ' : '') + batch.quantity.toLocaleString('tr-TR');
}
export function daysSince(day: string | null | undefined, today = calendarDay(new Date())) {
  if (!day) return null;
  const days = (Date.parse(today + 'T00:00:00Z') - Date.parse(day + 'T00:00:00Z')) / 86400000;
  return Number.isFinite(days) ? Math.floor(days) : null;
}
export function validDay(day: string, today = calendarDay(new Date())) {
  return /^\d{4}-\d\d-\d\d$/.test(day) && calendarDay(new Date(day + 'T12:00:00+03:00')) === day && day <= today;
}
export function wholeQuantity(value: unknown, zero = false) {
  if (value === '' || value == null) throw new Error('Adet girin.');
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < (zero ? 0 : 1)) throw new Error('Geçerli bir tam adet girin.');
  return n;
}

export const pairEndLabels = {
  male_replaced: 'Erkek değişti',
  female_replaced: 'Dişi değişti',
  death: 'Ölüm',
  sold: 'Satıldı',
  retired: 'Emekli / kapatıldı',
};

export const effectiveFirstCheck = (b: FryBatch) => b.firstCheckCorrection || b.firstCheck;
export const effectiveGrowout = (b: FryBatch) => b.growoutCorrection || b.growoutCheckpoint;

export function pairPerformance(pairId: string, batches: FryBatch[], period = '') {
  const roots = batches.filter(
    (b) =>
      (b.sourcePairId || b.pairId) === pairId &&
      !b.parentBatchId &&
      b.trackingVersion === 1 &&
      (b.sourceEggCollectedOn || b.eggCollectedOn).startsWith(period),
  );
  const measured = [
    ...new Map(
      batches
        .map(effectiveGrowout)
        .filter((c): c is NonNullable<typeof c> => !!c && c.pairId === pairId && c.eggCollectedOn.startsWith(period))
        .map((c) => [c.operationId, c]),
    ).values(),
  ];
  const ages = measured.map((c) => daysSince(c.freeSwimmingOn, c.date)).filter((n): n is number => n != null && n >= 0);
  return {
    total: roots.length,
    checked: roots.filter((b) => effectiveFirstCheck(b)).length,
    swimming: roots.filter((b) => effectiveFirstCheck(b)?.outcome === 'swimming').length,
    pending: roots.filter((b) => !effectiveFirstCheck(b)).length,
    exact: measured.filter((c) => c.countKind === 'exact').reduce((n, c) => n + (c.quantity || 0), 0),
    estimated: measured.filter((c) => c.countKind === 'estimated').reduce((n, c) => n + (c.quantity || 0), 0),
    growoutCount: measured.length,
    minAge: ages.length ? Math.min(...ages) : null,
    maxAge: ages.length ? Math.max(...ages) : null,
  };
}

export interface ProductionTask {
  id: string;
  kind: 'check' | 'review';
  pairId: string | null;
  pairCode: string;
  batchId?: string;
  label: string;
  age: number | null;
  overdue: boolean;
}
export function productionTasks(
  batches: FryBatch[],
  pairs: import('../types/breeding').BreedingPair[],
  today = calendarDay(new Date()),
): ProductionTask[] {
  const tracked = batches.filter((b) => b.trackingVersion === 1 && !b.parentBatchId && !b.sourceBatchIds?.length);
  const tasks: ProductionTask[] = tracked
    .filter(
      (b) =>
        b.stage !== 'closed' &&
        !b.firstCheck &&
        !b.productionReleased &&
        !b.growoutCheckpoint &&
        (daysSince(b.eggCollectedOn, today) ?? -1) >= 4 &&
        (!b.latestCheck || b.latestCheck.date < today),
    )
    .map((b) => ({
      id: b.spawnEventId + ':first-check',
      kind: 'check',
      pairId: b.pairId,
      pairCode: b.pairCode,
      batchId: b.id,
      label: b.freeSwimmingOn ? 'İlk kontrol sonucunu tamamla' : 'Serbest yüzüş kontrolü',
      age: daysSince(b.eggCollectedOn, today),
      overdue: (daysSince(b.eggCollectedOn, today) || 0) > 7,
    }));
  for (const pair of pairs.filter((p) => p.isActive)) {
    const latest = tracked
      .filter((b) => b.pairId === pair.id)
      .sort((a, b) => b.eggCollectedOn.localeCompare(a.eggCollectedOn) || b.id.localeCompare(a.id))
      .slice(0, 3);
    if (latest.length === 3 && latest.every((b) => b.firstCheck?.outcome === 'failed'))
      tasks.push({
        id: pair.id + ':review:' + latest.map((b) => b.spawnEventId).join(':'),
        kind: 'review',
        pairId: pair.id,
        pairCode: pair.pairCode,
        label: 'Son üç yumurtada olumsuz sonuç · çifti incele',
        age: null,
        overdue: true,
      });
  }
  return tasks.sort((a, b) => Number(b.overdue) - Number(a.overdue) || (b.age || 0) - (a.age || 0));
}

export function visibleProductionTasks(
  tasks: ProductionTask[],
  states: import('../types/breeding').ProductionTaskState[],
  today = calendarDay(new Date()),
) {
  const byId = new Map(states.map((s) => [s.taskId, s]));
  return tasks.filter((t) => {
    const s = byId.get(t.id);
    return !s || (s.status !== 'done' && (s.status !== 'snoozed' || !s.until || s.until <= today));
  });
}
