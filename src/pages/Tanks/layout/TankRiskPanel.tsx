import { useState } from 'react';
import InfoOutlined from '@mui/icons-material/InfoOutlined';
import {
  Alert,
  Box,
  Typography,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  IconButton,
} from '@mui/material';
import type { TankStock } from '../../../types/tank';
import { tankRisk, TankGeometry } from '../../../utils/tankRisk';
export function TankRiskPanel({
  geometry,
  stocks = [],
  share = 1,
  geometryOnly = false,
  title = 'Hacim ve yerleşim kontrolü',
  iconOnly = false,
  details,
}: {
  geometry?: TankGeometry;
  stocks?: TankStock[];
  share?: number;
  geometryOnly?: boolean;
  title?: string;
  iconOnly?: boolean;
  details?: string;
}) {
  const [open, setOpen] = useState(false);
  const risk = tankRisk(geometry, stocks, share);
  const notices = risk.notices.filter(
    (n) =>
      !geometryOnly || ['provisional', 'dimensions', 'water-depth', 'gross-only', 'water-quality'].includes(n.code),
  );
  const warnings = notices.filter((n) => n.severity === 'error' || n.code === 'custom-limit');
  const info = notices.filter((n) => !warnings.includes(n));
  const litres = (n: number | null) =>
    n == null ? '—' : n.toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + ' L';
  if (iconOnly)
    return (
      <>
        <IconButton
          size="small"
          color={warnings.length ? 'warning' : 'primary'}
          title={title}
          aria-label={title}
          onClick={() => setOpen(true)}
        >
          <InfoOutlined />
        </IconButton>
        <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm">
          <DialogTitle>{title}</DialogTitle>
          <DialogContent>
            {details && <Typography variant="body2">{details}</Typography>}
            <Typography>
              Brüt: {litres(risk.grossLitres)} · Su hacmi: {litres(risk.waterLitres)}
            </Typography>
            <Typography>
              Net: {risk.exact} · Tahmini: {risk.estimated} · Sayılmadı: {risk.unknown} grup
            </Typography>
            {notices.map((n) => (
              <Typography variant="body2" key={n.code} sx={{ mt: 1 }}>
                {n.text}
              </Typography>
            ))}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setOpen(false)}>Kapat</Button>
          </DialogActions>
        </Dialog>
      </>
    );
  return (
    <Box className="span" sx={{ my: 1 }}>
      <Typography variant="body2" color="text.secondary">
        {risk.waterLitres != null
          ? litres(risk.waterLitres) + ' su'
          : risk.grossLitres != null
            ? litres(risk.grossLitres) + ' brüt'
            : ''}
        {!geometryOnly && (
          <>
            {' '}
            · {risk.exact.toLocaleString('tr-TR')} net
            {risk.estimated > 0 && ' · ≈ ' + risk.estimated.toLocaleString('tr-TR')}
            {risk.unknown > 0 && ' · ' + risk.unknown + ' sayılmadı'}
          </>
        )}
      </Typography>
      {warnings.length > 0 && (
        <Alert severity={warnings.some((n) => n.severity === 'error') ? 'error' : 'warning'} sx={{ mt: 1 }}>
          {warnings.map((n) => (
            <Typography key={n.code} variant="body2" sx={{ mb: 0.5 }}>
              {n.text}
            </Typography>
          ))}
        </Alert>
      )}
      {info.length > 0 && (
        <details>
          <summary>{title} · detaylar</summary>
          <Typography variant="caption">Geometrik hacim ve adet, güvenli balık kapasitesi onayı değildir.</Typography>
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
