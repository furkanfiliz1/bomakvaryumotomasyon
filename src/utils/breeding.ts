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
