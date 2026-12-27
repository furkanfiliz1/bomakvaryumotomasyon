import { PageHeader } from './shared/PageHeader';
import RestartAlt from '@mui/icons-material/RestartAlt';
import Tune from '@mui/icons-material/Tune';
import Close from '@mui/icons-material/Close';
import { Button, Drawer, IconButton } from '@mui/material';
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
      <span>{label}</span>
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
type Series = { title: string; data: [string, number][]; currency: boolean; showTotal?: boolean };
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
const PREVIEW_COUNT = 5;

function BreakdownRows({ data, currency, limit }: Omit<Series, 'title'> & { limit?: number }) {
  const max = Math.max(...data.map((x) => Math.abs(x[1])), 1);
  return (
    <>
      {data.slice(0, limit).map(([name, value]) => (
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
    </>
  );
}

function BreakdownTotal({ series }: { series: Series }) {
  if (!series.showTotal) return null;
  const total = series.data.reduce((sum, [, value]) => sum + value, 0);
  return (
    <Box sx={{ ml: 'auto', textAlign: 'right', whiteSpace: 'nowrap' }} aria-label="Toplam">
      <Typography variant="caption" color="text.secondary" display="block">
        Toplam
      </Typography>
      <Typography variant="subtitle1" fontWeight={700} color="primary.main">
        {series.currency ? formatTurkishCurrency(total) : total.toLocaleString('tr-TR')}
      </Typography>
    </Box>
  );
}

export function Breakdown({ series }: { series: Series[] }) {
  const [selected, setSelected] = useState('');
  const [open, setOpen] = useState(false);
  const detail = series.find((x) => x.title === selected);
  return (
    <>
      <div className="bom-charts">
        {series.map((item) => (
          <Paper key={item.title} sx={{ p: 2.5, minWidth: 0 }}>
            <Box display="flex" alignItems="flex-start" justifyContent="space-between" flexWrap="wrap" gap={1} mb={2}>
              <Typography variant="h6" sx={{ flex: '1 1 160px', minWidth: 0 }}>
                {item.title}
              </Typography>
              <BreakdownTotal series={item} />
            </Box>
            {!item.data.length && <Typography color="text.secondary">Bu seçimde kayıt yok.</Typography>}
            <BreakdownRows data={item.data} currency={item.currency} limit={PREVIEW_COUNT} />
            {item.data.length > PREVIEW_COUNT && (
              <Button
                aria-label={`${item.title}: daha fazla`}
                onClick={() => {
                  setSelected(item.title);
                  setOpen(true);
                }}
              >
                Daha fazla ({item.data.length - PREVIEW_COUNT})
              </Button>
            )}
          </Paper>
        ))}
      </div>
      <Drawer
        anchor="right"
        open={open && !!detail}
        onClose={() => setOpen(false)}
        PaperProps={{ role: 'dialog', 'aria-label': detail?.title, sx: { width: { xs: '100%', sm: 420 } } }}
      >
        {detail && (
          <Box px={2.5} pb={2.5}>
            <Box
              display="flex"
              alignItems="center"
              justifyContent="space-between"
              gap={1}
              flexWrap={detail.showTotal ? 'wrap' : 'nowrap'}
              py={2}
              position="sticky"
              top={0}
              bgcolor="background.paper"
              zIndex={1}
            >
              <Typography variant="h6" sx={{ flex: detail.showTotal ? '1 1 140px' : undefined, minWidth: 0 }}>
                {detail.title}
              </Typography>
              <BreakdownTotal series={detail} />
              <IconButton aria-label="Kapat" onClick={() => setOpen(false)}>
                <Close />
              </IconButton>
            </Box>
            <BreakdownRows data={detail.data} currency={detail.currency} />
          </Box>
        )}
      </Drawer>
    </>
  );
}

export function matchesSearch(query: string, ...fields: unknown[]) {
  return fields.join(' ').toLocaleLowerCase('tr-TR').includes(query.trim().toLocaleLowerCase('tr-TR'));
}

export function FilterBar({
  query,
  setQuery,
  active = 0,
  clear,
  children,
  singleRow = false,
}: {
  query: string;
  setQuery: (value: string) => void;
  active?: number;
  clear?: () => void;
  children?: ReactNode;
  singleRow?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const { period, setPeriod } = usePeriod();
  const count = active + Number(Boolean(query)) + Number(Boolean(period));
  return (
    <div className={'bom-filters' + (singleRow ? ' bom-filters-single' : '')}>
      <input
        aria-label="Listede ara"
        placeholder="Listede ara"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {children && (
        <Button
          className="bom-refine"
          variant="outlined"
          startIcon={<Tune />}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          Filtreler{active ? ' · ' + active : ''}
        </Button>
      )}
      {children && <div className={'bom-fields' + (open ? ' expanded' : '')}>{children}</div>}
      <Button
        variant="outlined"
        startIcon={<RestartAlt />}
        onClick={() => {
          setQuery('');
          setPeriod('');
          clear?.();
        }}
      >
        Temizle{count ? ' · ' + count : ''}
      </Button>
    </div>
  );
}

interface WorkspaceProps {
  children: ReactNode;
  series: Series[];
  title: string;
  label: string;
  loading: boolean;
  summary?: ReactNode;
  count: number;
  onPeriod?: (v: string) => void;
  action?: ReactNode;
  filters?: ReactNode;
  tabs?: ReactNode;
  total?: ReactNode;
}
export function Workspace({
  children,
  series,
  title,
  label,
  loading,
  summary,
  count,
  onPeriod,
  action,
  filters,
  tabs,
  total,
}: WorkspaceProps) {
  const location = useLocation();
  const [analysis, setAnalysis] = useState(location.state?.analysis === true);
  const { period } = usePeriod();
  const periodName =
    period.length === 7
      ? new Date(period + '-01T12:00:00').toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' })
      : period || 'Tüm dönemler';
  return (
    <>
      <PageHeader
        title={title}
        subtitle={label + ' · ' + periodName}
        rightContent={
          <>
            <PeriodPicker label={label} onChange={onPeriod} />
            {action}
          </>
        }
      />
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
        {tabs}
      </div>
      {summary}
      <div
        className={filters ? 'bom-list' + (location.pathname.startsWith('/reports/') ? ' bom-report-list' : '') : ''}
      >
        {filters}
        {loading ? (
          <LinearProgress />
        ) : (
          <div className="bom-count">
            <span>{count.toLocaleString('tr-TR')} kayıt</span>
            <b>{total}</b>
          </div>
        )}
        <div hidden={analysis} role="tabpanel" id="list-panel" aria-labelledby="list-tab">
          {children}
        </div>
      </div>
      <div hidden={!analysis} role="tabpanel" id="analysis-panel" aria-labelledby="analysis-tab">
        {!loading && <Breakdown series={series} />}
      </div>
    </>
  );
}
