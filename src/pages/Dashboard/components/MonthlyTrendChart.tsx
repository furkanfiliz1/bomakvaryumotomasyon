import { formatTurkishCurrency } from '../../../utils/currency';
import { Paper, Typography } from '@mui/material';
import { LineChart } from '@mui/x-charts/LineChart';
import { MonthlyRevenue } from '../dashboard-analytics.types';

interface MonthlyTrendChartProps {
  data: MonthlyRevenue[];
  compact?: boolean;
}

export const MonthlyTrendChart = ({ data, compact }: MonthlyTrendChartProps) => {
  const months = data.map((d) => d.month);
  const salesData = data.map((d) => d.sales);
  const purchasesData = data.map((d) => d.purchases);
  const expensesData = data.map((d) => d.expenses);
  const profitData = data.map((d) => d.profit);

  return (
    <Paper sx={{ p: 2.5, minWidth: 0, height: '100%' }}>
      <Typography variant="h6" sx={{ mb: 2, fontWeight: 600 }}>
        {compact ? 'Satış ve giderler' : 'Aylık gelir ve gider trendi'}
      </Typography>
      <LineChart
        xAxis={[{ scaleType: 'point', data: months }]}
        grid={{ horizontal: true }}
        series={[
          {
            data: salesData,
            label: 'Satışlar',
            color: '#008bd0',
            curve: 'linear',
          },
          {
            data: purchasesData,
            label: 'Alışlar',
            color: '#9776ce',
            curve: 'linear',
          },
          {
            data: expensesData,
            label: 'Giderler',
            color: '#f47925',
            curve: 'linear',
          },
          {
            data: profitData,
            label: 'Fark',
            color: '#0b3557',
            curve: 'linear',
          },
        ]
          .filter((x) => !compact || x.label === 'Satışlar' || x.label === 'Giderler')
          .map((x) => ({
            ...x,
            curve: 'linear' as const,
            valueFormatter: (value: number | null) => formatTurkishCurrency(value),
          }))}
        height={compact ? 224 : 270}
        margin={{ left: 70, right: 20, top: compact ? 40 : 75, bottom: 30 }}
        sx={{
          '& .MuiChartsAxis-tickLabel': {
            fontSize: '11px',
          },
        }}
      />
    </Paper>
  );
};
