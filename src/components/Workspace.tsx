import { PageHeader } from './shared/PageHeader';
import RestartAlt from '@mui/icons-material/RestartAlt';
import Tune from '@mui/icons-material/Tune';
import Close from '@mui/icons-material/Close';
import ExpandMore from '@mui/icons-material/ExpandMore';
import type { StockSpeciesValue } from '../utils/stockAnalysis';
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
type Series = {
  title: string;
  data: [string, number][];
  currency: boolean;
  showTotal?: boolean;
  stockDetails?: Map<string, StockSpeciesValue>;
};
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

const countText = (value: number) => value.toLocaleString('tr-TR');
const saleText = (value: number) => (value > 0 ? formatTurkishCurrency(value) : '—');

function StockSpeciesRow({ name, detail, children }: { name: string; detail: StockSpeciesValue; children: ReactNode }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <>
      <Box
        component="button"
        type="button"
        aria-label={name + ' boy grupları'}
        aria-expanded={expanded}
        onClick={() => setExpanded((old) => !old)}
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 0.5,
          width: '100%',
          border: 0,
          p: 0,
          mb: 0.6,
          color: 'inherit',
          font: 'inherit',
          fontSize: 13,
          lineHeight: 1.5,
          textAlign: 'left',
          background: 'transparent',
          cursor: 'pointer',
          borderRadius: 1,
          '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' },
        }}
      >
        <Box component="span" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
          {name}
        </Box>
        <Box
          component="span"
          sx={{
            ml: 'auto',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 0.5,
            fontWeight: 600,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          <span>
            {countText(detail.quantity)} / {saleText(detail.saleValue)}
          </span>
          <ExpandMore
            fontSize="small"
            sx={{ color: 'text.secondary', transform: expanded ? 'rotate(180deg)' : undefined }}
          />
        </Box>
      </Box>
      {children}
      {expanded && (
        <Box sx={{ bgcolor: '#f1f7fa', px: 1.25, py: 1, borderRadius: 1.5, mt: 1 }}>
          <Box display="flex" justifyContent="space-between" gap={1} mb={0.5}>
            <Typography variant="caption" color="text.secondary">
              Boy grubu
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Adet / satış değeri
            </Typography>
          </Box>
          {detail.grades.map((grade) => (
            <Box key={grade.name} sx={{ py: 0.7, '&:not(:last-child)': { borderBottom: '1px solid #dfeaf0' } }}>
              <Box display="flex" justifyContent="space-between" flexWrap="wrap" gap={0.5} fontSize={13}>
                <span>{grade.name}</span>
                <Box component="span" sx={{ ml: 'auto', fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                  {countText(grade.quantity)} / {saleText(grade.saleValue)}
                </Box>
              </Box>
              {grade.prices.size > 0 && (
                <Typography variant="caption" color="text.secondary" display="block">
                  {[...grade.prices]
                    .map(([price, qty]) => countText(qty) + ' × ' + formatTurkishCurrency(price))
                    .join(' + ')}
                </Typography>
              )}
              {grade.productionQuantity > 0 && (
                <Typography variant="caption" color="text.secondary" display="block">
                  {countText(grade.productionQuantity)} adet · Üretim, satış değeri dışında
                </Typography>
              )}
              {grade.unpricedQuantity > 0 && (
                <Typography variant="caption" color="text.secondary" display="block">
                  {countText(grade.unpricedQuantity)} adet · Fiyat tanımsız
                </Typography>
              )}
            </Box>
          ))}
        </Box>
      )}
    </>
  );
}

function BreakdownRows({ data, currency, stockDetails, limit }: Omit<Series, 'title'> & { limit?: number }) {
  const nonzero = data.filter(([, value]) => value !== 0);
  const max = Math.max(...nonzero.map((x) => Math.abs(x[1])), 1);
  return (
    <>
      {nonzero.slice(0, limit).map(([name, value]) => {
        const stock = stockDetails?.get(name);
        const bar = (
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
        );
        return (
          <Box key={name} mb={2}>
            {stock ? (
              <StockSpeciesRow name={name} detail={stock}>
                {bar}
              </StockSpeciesRow>
            ) : (
              <>
                <div className="bom-pair">
                  <span>{name}</span>
                  <b>{currency ? formatTurkishCurrency(value) : value.toLocaleString('tr-TR')}</b>
                </div>
                {bar}
              </>
            )}
          </Box>
        );
      })}
    </>
  );
}

function BreakdownTotal({ series }: { series: Series }) {
  if (!series.showTotal && !series.stockDetails) return null;
  const total = series.stockDetails
    ? [...series.stockDetails.values()].reduce((sum, value) => sum + value.saleValue, 0)
    : series.data.reduce((sum, [, value]) => sum + value, 0);
  const label = series.stockDetails ? 'Toplam satış değeri' : 'Toplam';
  return (
    <Box sx={{ ml: 'auto', textAlign: 'right', whiteSpace: 'nowrap' }} aria-label={label}>
      <Typography variant="caption" color="text.secondary" display="block">
        {label}
      </Typography>
      <Typography variant="subtitle1" fontWeight={700} color="primary.main">
        {series.currency || series.stockDetails ? formatTurkishCurrency(total) : total.toLocaleString('tr-TR')}
      </Typography>
    </Box>
  );
}

export function Breakdown({ series }: { series: Series[] }) {
  const [selected, setSelected] = useState('');
  const [open, setOpen] = useState(false);
  const meaningful = series.filter((item) => item.data.some(([, value]) => value !== 0));
  const detail = meaningful.find((x) => x.title === selected);
  return (
    <>
      <div className="bom-charts">
        {!meaningful.length && (
          <Typography color="text.secondary" sx={{ p: 2 }}>
            Bu seçimde analiz edilecek veri yok.
          </Typography>
        )}
        {meaningful.map((item) => (
          <Paper key={item.title} sx={{ p: 2.5, minWidth: 0 }}>
            <Box display="flex" alignItems="flex-start" justifyContent="space-between" flexWrap="wrap" gap={1} mb={2}>
              <Typography variant="h6" sx={{ flex: '1 1 160px', minWidth: 0 }}>
                {item.title}
              </Typography>
              <BreakdownTotal series={item} />
            </Box>
            <BreakdownRows
              data={item.data}
              currency={item.currency}
              stockDetails={item.stockDetails}
              limit={PREVIEW_COUNT}
            />
            {item.data.filter(([, value]) => value !== 0).length > PREVIEW_COUNT && (
              <Button
                aria-label={`${item.title}: daha fazla`}
                onClick={() => {
                  setSelected(item.title);
                  setOpen(true);
                }}
              >
                Daha fazla ({item.data.filter(([, value]) => value !== 0).length - PREVIEW_COUNT})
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
              flexWrap={detail.showTotal || detail.stockDetails ? 'wrap' : 'nowrap'}
              py={2}
              position="sticky"
              top={0}
              bgcolor="background.paper"
              zIndex={1}
            >
              <Typography
                variant="h6"
                sx={{ flex: detail.showTotal || detail.stockDetails ? '1 1 140px' : undefined, minWidth: 0 }}
              >
                {detail.title}
              </Typography>
              <BreakdownTotal series={detail} />
              <IconButton aria-label="Kapat" onClick={() => setOpen(false)}>
                <Close />
              </IconButton>
            </Box>
            <BreakdownRows data={detail.data} currency={detail.currency} stockDetails={detail.stockDetails} />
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
  showPeriod = true,
  advanced = false,
}: {
  query: string;
  setQuery: (value: string) => void;
  active?: number;
  clear?: () => void;
  children?: ReactNode;
  singleRow?: boolean;
  showPeriod?: boolean;
  advanced?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const { period, setPeriod } = usePeriod();
  const count = active + Number(Boolean(query)) + Number(showPeriod && Boolean(period));
  return (
    <div
      className={'bom-filters' + (singleRow ? ' bom-filters-single' : '') + (advanced ? ' bom-filters-advanced' : '')}
    >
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
          if (showPeriod) setPeriod('');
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
  showPeriod?: boolean;
  analysisContent?: (showList: () => void) => ReactNode;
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
  showPeriod = true,
  analysisContent,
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
        subtitle={showPeriod ? label + ' · ' + periodName : label}
        rightContent={
          <>
            {showPeriod && <PeriodPicker label={label} onChange={onPeriod} />}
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
        {!loading && (analysisContent ? analysisContent(() => setAnalysis(false)) : <Breakdown series={series} />)}
      </div>
    </>
  );
}
