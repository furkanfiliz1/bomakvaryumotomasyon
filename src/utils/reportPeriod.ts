export function reportYears(current = new Date().getFullYear()) {
  const last = Math.max(2026, current);
  return Array.from({ length: last - 2023 + 1 }, (_, index) => last - index);
}

export function forYear<T extends { date: string | { toDate(): Date } }>(rows: T[], year: number): T[] {
  return rows.filter(({ date }) => {
    const value = typeof date === 'string' ? new Date(date) : date?.toDate?.();
    return value?.getFullYear() === year;
  });
}

// Compare calendar days, including the entire final day of an expense filter.
export function dayNumber(value: Date | string) {
  const date =
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value + 'T00:00:00') : new Date(value);
  return date.setHours(0, 0, 0, 0);
}

export type CalendarValue = Date | string | { toDate(): Date } | undefined | null;

export function calendarMonth(value: CalendarValue) {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value)) return value.slice(0, 7);
  const date = value instanceof Date ? value : typeof value === 'string' ? new Date(value) : value.toDate?.();
  if (!date || Number.isNaN(date.valueOf())) return '';
  return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0');
}

export function inPeriod(value: CalendarValue, period: string) {
  return !period || calendarMonth(value).startsWith(period);
}

export function periodBounds(period: string): [Date | null, Date | null] {
  if (!period) return [null, null];
  const [year, month] = period.split('-').map(Number);
  return [new Date(year, month ? month - 1 : 0, 1), new Date(year, month || 12, 0, 23, 59, 59, 999)];
}
