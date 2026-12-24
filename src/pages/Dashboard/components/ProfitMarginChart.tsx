import { Paper, Typography } from '@mui/material';
import { ProfitMargin } from '../dashboard-analytics.types';
export const ProfitMarginChart = ({ data }: { data: ProfitMargin[] }) => {
  const extent = Math.max(100, ...data.map((x) => Math.abs(x.margin)));
  return (
    <Paper sx={{ p: 2.5, mb: 3 }}>
      <Typography variant="h6" mb={2}>
        Aylık kâr marjı analizi
      </Typography>
      {data.map((x) => (
        <div key={x.period} className="bom-margin">
          <span>{x.period}</span>
          <div>
            <b
              style={{
                width: (Math.abs(x.margin) * 50) / extent + '%',
                ...(x.margin < 0 ? { right: '50%', background: '#ee7826' } : { left: '50%', background: '#008bd0' }),
              }}
            />
          </div>
          <strong>{x.revenue ? x.margin.toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + '%' : '—'}</strong>
        </div>
      ))}
      <Typography variant="caption" color="text.secondary">
        Aylık marj = (satış − alış − gider) / satış. Satış olmayan aylar için oran gösterilmez. Kâr-zarar raporu satılan
        balıkların maliyetini esas alır.
      </Typography>
    </Paper>
  );
};
