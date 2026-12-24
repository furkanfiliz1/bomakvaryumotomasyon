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
  const date = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(value + 'T00:00:00')
    : new Date(value);
  return date.setHours(0, 0, 0, 0);
}
