import { Alert, Box, Typography } from '@mui/material';
import type { TankStock } from '../../../types/tank';
import { tankRisk, TankGeometry } from '../../../utils/tankRisk';
export function TankRiskPanel({
  geometry,
  stocks = [],
  share = 1,
  geometryOnly = false,
  title = 'Hacim ve yerleşim kontrolü',
}: {
  geometry?: TankGeometry;
  stocks?: TankStock[];
  share?: number;
  geometryOnly?: boolean;
  title?: string;
}) {
  const risk = tankRisk(geometry, stocks, share);
  const litres = (n: number | null) =>
    n == null ? '—' : n.toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + ' L';
  return (
    <Box className="span" sx={{ my: 1 }}>
      <Typography variant="subtitle2">{title}</Typography>
      <Typography variant="body2">
        {share < 1 ? 'Bölme brüt hacmi' : 'Brüt hacim'}: {litres(risk.grossLitres)} · Su seviyesine göre yaklaşık hacim:{' '}
        {litres(risk.waterLitres)}
      </Typography>
      {!geometryOnly && (
        <Typography variant="body2">
          Net {risk.exact.toLocaleString('tr-TR')} · ≈ {risk.estimated.toLocaleString('tr-TR')} tahmini · {risk.unknown}{' '}
          sayılmamış grup
        </Typography>
      )}
      {risk.notices
        .filter((n) => !geometryOnly || ['dimensions', 'water-depth', 'gross-only', 'water-quality'].includes(n.code))
        .map((n) => (
          <Alert key={n.code} severity={n.severity} sx={{ mt: 1 }}>
            {n.text}
          </Alert>
        ))}
    </Box>
  );
}
