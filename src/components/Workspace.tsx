import { useLocation } from 'react-router-dom';
import { createContext, useContext, useState, ReactNode } from 'react';
import { Box, LinearProgress, Paper, Tab, Tabs, Typography } from '@mui/material';
import BarChart from '@mui/icons-material/BarChart';
import List from '@mui/icons-material/FormatListBulleted';
import { reportYears } from '../utils/reportPeriod';
import { formatTurkishCurrency } from '../utils/currency';

const PeriodContext = createContext<{ period: string; setPeriod: (v: string) => void }>({
  period: '',
  setPeriod: () => {},
});
export function PeriodProvider({ children }: { children: ReactNode }) {
  const [period, setPeriod] = useState('');
  return <PeriodContext.Provider value={{ period, setPeriod }}>{children}</PeriodContext.Provider>;
}
export const usePeriod = () => useContext(PeriodContext);
export function PeriodPicker({ label = 'Dönem', onChange }: { label?: string; onChange?: (value: string) => void }) {
  const { period, setPeriod } = usePeriod();
  const years = reportYears();
  return (
    <label className="bom-period">
      {label}
      <select
        aria-label={label}
        value={period}
        onChange={(e) => {
          setPeriod(e.target.value);
          onChange?.(e.target.value);
        }}
      >
        <option value="">Tüm dönemler</option>
        {years.map((year) => (
          <option key={year} value={year}>
            {year} yılı
          </option>
        ))}
        {years.map((year) => (
          <optgroup key={year} label={String(year)}>
            {Array.from({ length: 12 }, (_, i) => 12 - i).map((m) => (
              <option key={m} value={year + '-' + String(m).padStart(2, '0')}>
                {new Date(year, m - 1, 1).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' })}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}
export function Summary({ items }: { items: [string, ReactNode][] }) {
  return (
    <div className="bom-summary">
      {items.map(([label, value]) => (
        <div key={label}>
          <span>{label}</span>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}
type Series = { title: string; data: [string, number][]; currency: boolean };
export function group<T>(
  title: string,
  rows: T[],
  key: (r: T) => string | undefined,
  amount?: (r: T) => number,
  currency = !!amount,
): Series {
  const sums = new Map<string, number>();
  for (const r of rows) {
    const name = key(r) || 'Belirtilmemiş';
    sums.set(name, (sums.get(name) || 0) + (amount ? Number(amount(r) || 0) : 1));
  }
  return { title, currency, data: [...sums].sort((a, b) => b[1] - a[1]) };
}
export function Breakdown({ series }: { series: Series[] }) {
  return (
    <div className="bom-charts">
      {series.map(({ title, data, currency }) => {
        const max = Math.max(...data.map((x) => Math.abs(x[1])), 1);
        return (
          <Paper key={title} sx={{ p: 2.5, minWidth: 0 }}>
            <Typography variant="h6" mb={2}>
              {title}
            </Typography>
            {!data.length && <Typography color="text.secondary">Bu seçimde kayıt yok.</Typography>}
            {data.map(([name, value]) => (
              <Box key={name} mb={2}>
                <div className="bom-pair">
                  <span>{name}</span>
                  <b>{currency ? formatTurkishCurrency(value) : value.toLocaleString('tr-TR')}</b>
                </div>
                <LinearProgress
                  variant="determinate"
                  value={(Math.abs(value) * 100) / max}
                  sx={{
                    height: 7,
                    borderRadius: 5,
                    bgcolor: '#edf3f9',
                    '& .MuiLinearProgress-bar': { bgcolor: value < 0 ? '#de6926' : '#0888bf', borderRadius: 5 },
                  }}
                />
              </Box>
            ))}
          </Paper>
        );
      })}
    </div>
  );
}
export function Workspace({
  children,
  series,
  label,
  loading,
  summary,
  count,
  onPeriod,
}: {
  children: ReactNode;
  series: Series[];
  label: string;
  loading: boolean;
  summary?: ReactNode;
  count: number;
  onPeriod?: (v: string) => void;
}) {
  const location = useLocation();
  const [analysis, setAnalysis] = useState(location.state?.analysis === true);
  return (
    <>
      <div className="bom-switch">
        <Tabs value={Number(analysis)} onChange={(_, v) => setAnalysis(v === 1)} aria-label="Sayfa görünümü">
          <Tab id="list-tab" aria-controls="list-panel" icon={<List />} iconPosition="start" label="Liste" />
          <Tab
            id="analysis-tab"
            aria-controls="analysis-panel"
            icon={<BarChart />}
            iconPosition="start"
            label="Analiz"
          />
        </Tabs>
        <PeriodPicker label={label} onChange={onPeriod} />
      </div>
      {summary}
      <div hidden={!analysis} role="tabpanel" id="analysis-panel" aria-labelledby="analysis-tab">
        {loading ? (
          <LinearProgress />
        ) : (
          <>
            <Typography variant="body2" mb={2}>
              Liste filtrelerine göre {count.toLocaleString('tr-TR')} kayıt
            </Typography>
            <Breakdown series={series} />
          </>
        )}
      </div>
      <div hidden={analysis} role="tabpanel" id="list-panel" aria-labelledby="list-tab">
        {children}
      </div>
    </>
  );
}
