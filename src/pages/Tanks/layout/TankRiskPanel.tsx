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
  const notices = risk.notices.filter(
    (n) =>
      !geometryOnly || ['provisional', 'dimensions', 'water-depth', 'gross-only', 'water-quality'].includes(n.code),
  );
  const warnings = notices.filter((n) => n.severity !== 'info');
  const info = notices.filter((n) => n.severity === 'info');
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
      {warnings.length > 0 && (
        <Alert severity={warnings.some((n) => n.severity === 'error') ? 'error' : 'warning'} sx={{ mt: 1 }}>
          {warnings.map((n) => (
            <Typography key={n.code} variant="body2" sx={{ mb: 0.5 }}>
              {n.text}
            </Typography>
          ))}
        </Alert>
      )}
      <Typography variant="caption" color="text.secondary">
        Geometrik hacim ve adet, güvenli balık kapasitesi onayı değildir.
      </Typography>
      {info.length > 0 && (
        <details>
          <summary>Hesap ve bakım bilgisi</summary>
          {info.map((n) => (
            <Typography key={n.code} variant="body2" sx={{ mt: 1 }}>
              {n.text}
            </Typography>
          ))}
        </details>
      )}
    </Box>
  );
}
