import { calendarDay } from 'src/utils/reportPeriod';
import { usePeriod } from 'src/components/Workspace';

interface DateRangeFilterProps {
  startDate: Date | null;
  endDate: Date | null;
  onStartDateChange: (date: Date | null) => void;
  onEndDateChange: (date: Date | null) => void;
}

export const DateRangeFilter = ({ startDate, endDate, onStartDateChange, onEndDateChange }: DateRangeFilterProps) => {
  const { setPeriod } = usePeriod();
  return (
    <>
      <input
        type="date"
        aria-label="Başlangıç tarihi"
        title="Başlangıç tarihi"
        value={calendarDay(startDate)}
        onChange={(e) => {
          setPeriod('');
          onStartDateChange(e.target.value ? new Date(e.target.value + 'T00:00:00+03:00') : null);
        }}
      />
      <input
        type="date"
        aria-label="Bitiş tarihi"
        title="Bitiş tarihi"
        value={calendarDay(endDate)}
        onChange={(e) => {
          setPeriod('');
          onEndDateChange(e.target.value ? new Date(e.target.value + 'T23:59:59.999+03:00') : null);
        }}
      />
    </>
  );
};
