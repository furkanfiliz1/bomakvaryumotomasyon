import { useEffect, useState, type ReactNode } from 'react';
import { Alert, Box, Button, Paper, Stack, Typography, Tooltip } from '@mui/material';
import CalculateOutlined from '@mui/icons-material/CalculateOutlined';
import StraightenOutlined from '@mui/icons-material/StraightenOutlined';
import ErrorOutline from '@mui/icons-material/ErrorOutline';
import InfoOutlined from '@mui/icons-material/InfoOutlined';
import { TaskChip } from './TaskChip';
import { countAlerts } from '../../../utils/dashboardAlerts';
import { useNavigate } from 'react-router-dom';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../../../config/firebase';
import { breedingService } from '../../../services/breedingService';
import type { FryBatch } from '../../../types/breeding';
import type { Fish } from '../../../types/fish';
import type { TankStock } from '../../../types/tank';
import { growthForecast, type GrowthMovement } from '../../../utils/growthForecast';
import { gradeLabel } from '../../../utils/partitions';
import { calendarDay, displayDate } from '../../../utils/reportPeriod';
import { formatTurkishCurrency } from '../../../utils/currency';

const number = (n: number) => n.toLocaleString('tr-TR');
const count = (rows: { quantity: number; estimated?: boolean }[]) =>
  number(rows.filter((s) => !s.estimated).reduce((n, s) => n + s.quantity, 0)) +
  ' net · ≈ ' +
  number(rows.filter((s) => s.estimated).reduce((n, s) => n + s.quantity, 0));
const tankLabel = (s: { tankName?: string; sectionName?: string }) =>
  [s.tankName || 'Tank', s.sectionName].filter(Boolean).join(' / ');

export function ProductionInsights({
  stocks,
  fishes,
  inventoryReady,
  detailed,
  children,
}: {
  stocks: TankStock[];
  fishes: Fish[];
  inventoryReady: boolean;
  detailed: boolean;
  children?: ReactNode;
}) {
  const navigate = useNavigate();
  const [movements, setMovements] = useState<GrowthMovement[] | null>(null);
  const [batches, setBatches] = useState<FryBatch[] | null>(null);
  const [movementError, setMovementError] = useState(false);
  const [batchError, setBatchError] = useState(false);
  const [today, setToday] = useState(() => calendarDay(new Date()));
  useEffect(() => {
    const stopMovements = onSnapshot(
      query(collection(db, 'tankMovements'), where('type', 'in', ['grade', 'transfer'])),
      (snap) => {
        setMovements(snap.docs.map((d) => {
          const row = d.data();
          let day = '';
          try { day = calendarDay(row.at); } catch { /* Invalid legacy dates are not measurements. */ }
          return { ...row, day } as GrowthMovement;
        }));
        setMovementError(false);
      },
      () => setMovementError(true),
    );
    const timer = window.setInterval(() => setToday(calendarDay(new Date())), 60000);
    return () => { stopMovements(); window.clearInterval(timer); };
  }, []);
  useEffect(() => {
    if (!detailed) return;
    return breedingService.watchTrackedBatches(
      (rows) => { setBatches(rows); setBatchError(false); },
      () => setBatchError(true),
    );
  }, [detailed]);

  const { rows: counting, locations } = countAlerts(stocks);
  const month = today.slice(0, 7);
  const eggs = [...new Map((batches || []).filter((b) =>
    !!b.spawnEventId && !b.parentBatchId && !b.sourceBatchIds?.length &&
    b.intakeKind !== 'existing' && b.eggCollectedOn?.startsWith(month) && b.eggCollectedOn <= today,
  ).map((b) => [b.spawnEventId, b])).values()];
  const eggTotal = (kind: 'exact' | 'estimated') =>
    eggs.filter((b) => b.eggCountKind === kind && b.eggQuantity != null)
      .reduce((n, b) => n + (b.eggQuantity || 0), 0);
  const eggUnknown = eggs.filter((b) => b.eggCountKind === 'unknown' || b.eggQuantity == null).length;
  const forecast = inventoryReady && movements && !movementError
    ? growthForecast(stocks, movements, today) : null;
  const predicted = forecast?.nextMonth || [];
  const grouped = new Map<string, typeof predicted>();
  for (const row of predicted) {
    grouped.set(row.stock.fishTypeId, [...(grouped.get(row.stock.fishTypeId) || []), row]);
  }
  const prices = new Map(fishes.map((f) => [f.id, f.gradePrices?.['Satış']]));
  const value = (rows: typeof predicted) => rows.reduce((sum, { stock }) => {
    const price = prices.get(stock.fishTypeId);
    return sum + (price && price > 0 ? stock.quantity * price : 0);
  }, 0);
  const unpriced = predicted.filter(({ stock }) => !(Number(prices.get(stock.fishTypeId)) > 0)).length;

  function openStock(id: string | undefined, kind: 'count' | 'regrade', close: () => void) {
    if (!id) return;
    close();
    navigate('/tank-stocks', { state: { stockAlert: { id, kind } } });
  }
  return (
    <>
      <Box
        aria-label="Bekleyen işler"
        sx={{
          display: 'flex', alignItems: 'center', gap: 1, px: 1, py: 0.5, mb: 2,
          border: '1px solid', borderColor: 'divider', borderRadius: 2, bgcolor: 'background.paper',
          overflowX: 'auto', '&:empty': { display: 'none' },
        }}
      >
        {inventoryReady && (
          <TaskChip label="Sayım" icon={<CalculateOutlined />} count={locations} title={locations + ' akvaryum · ' + counting.length + ' grup'}>
            {(close) => counting.map((s) => (
              <Box key={s.id} sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.75, borderBottom: '1px solid', borderColor: 'divider' }}>
                <Box flex={1}>
                  <Typography variant="body2" fontWeight={600}>{tankLabel(s)} · {s.fishTypeName}</Typography>
                  <Typography variant="caption" color="text.secondary">{gradeLabel(s.grade)} · {s.unknown ? 'Sayılmadı' : '≈ ' + number(s.quantity)}</Typography>
                </Box>
                <Button size="small" disabled={!s.id} onClick={() => openStock(s.id, 'count', close)}>Say</Button>
              </Box>
            ))}
          </TaskChip>
        )}
        {movementError ? (
          <TaskChip label="Boylama bağlantısı" icon={<ErrorOutline />} urgent>
            {() => <Typography variant="body2">Boylama geçmişi okunamadı.</Typography>}
          </TaskChip>
        ) : !!forecast?.grading.length && (
          <TaskChip label="Boylama" icon={<StraightenOutlined />} count={forecast.grading.length} urgent={forecast.grading.some((r) => r.overdue)}>
            {(close) => forecast.grading.map((r) => (
              <Box key={r.stock.id} sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.75, borderBottom: '1px solid', borderColor: 'divider' }}>
                <Box flex={1}>
                  <Typography variant="body2" fontWeight={600}>{tankLabel(r.stock)} · {r.stock.fishTypeName}</Typography>
                  <Typography variant="caption" color="text.secondary">{gradeLabel(r.stock.grade)} → {gradeLabel(r.target)} · {displayDate(r.day)}</Typography>
                </Box>
                <Button size="small" disabled={!r.stock.id || r.stock.unknown} onClick={() => openStock(r.stock.id, 'regrade', close)}>Boyla</Button>
              </Box>
            ))}
          </TaskChip>
        )}
        {children}
      </Box>
      {detailed && (
        <Stack spacing={2} mb={2}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="subtitle1" fontWeight={700}>Bu ay yumurta · {month} <Tooltip title="Doğrulanmış üretim kayıtları; eski belirsiz kayıtlar ve bölünen yavrular yeniden sayılmaz."><InfoOutlined fontSize="inherit" /></Tooltip></Typography>
            {batchError ? <Alert severity="warning">Yumurta kayıtları okunamadı.</Alert> : batches === null ?
              <Typography variant="body2">Üretim verisi yükleniyor…</Typography> :
              <Typography variant="body2">
                {eggs.length} yumurtlama kaydı · {number(eggTotal('exact'))} net yumurta · ≈ {number(eggTotal('estimated'))} tahmini · {eggUnknown} adedi bilinmeyen kayıt
              </Typography>}
          </Paper>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="subtitle1" fontWeight={700}>Gelecek ay satış boyu tahmini <Tooltip title="En az üç bağımsız geçmiş parti gerekir. Güncel stok, dönem filtresinden bağımsızdır. Potansiyel değer satış boyu fiyatıdır, gerçekleşmiş gelir değildir."><InfoOutlined fontSize="inherit" /></Tooltip></Typography>
            {movementError ? <Alert severity="warning">Boylama geçmişi okunamadı.</Alert> : !forecast ?
              <Typography variant="body2">Stok ve boylama geçmişi yükleniyor…</Typography> : (
                <Stack spacing={1} mt={1}>
                  <Typography variant="body2">{displayDate(forecast.monthStart)} – {displayDate(forecast.monthEnd)}</Typography>
                  <Typography fontWeight={700}>Şu anda hazır: {count(forecast.ready)}</Typography>
                  {forecast.nextMonth.length ? (
                    <>
                      <Typography fontWeight={700}>Gelecek ay: {count(predicted.map((r) => r.stock))}</Typography>
                      <Typography variant="body2">Potansiyel değer: {formatTurkishCurrency(value(predicted))}{unpriced ? ' · ' + unpriced + ' fiyatı eksik grup' : ''}</Typography>
                      {[...grouped.entries()].map(([id, rows]) => (
                        <Box key={id} sx={{ borderTop: '1px solid', borderColor: 'divider', pt: 1 }}>
                          <Typography fontWeight={600}>{rows[0].stock.fishTypeName || id} · {count(rows.map((r) => r.stock))}</Typography>
                          <Typography variant="body2" color="text.secondary">{formatTurkishCurrency(value(rows))} · {rows.map((r) => r.estimate?.day).filter(Boolean).sort()[0]?.split('-').reverse().join('.')} itibarıyla</Typography>
                        </Box>
                      ))}
                    </>
                  ) : <Typography variant="body2">Güvenilir tahmin henüz yok.</Typography>}
                  <Typography variant="caption" color="text.secondary">
                    {forecast.uncertain > 0 ? forecast.uncertain + ' grup için veri yetersiz. ' : ''}
                    {forecast.overdue > 0 ? forecast.overdue + ' grup satış boyu kontrolü bekliyor.' : ''}
                  </Typography>
                </Stack>
              )}
          </Paper>
        </Stack>
      )}
    </>
  );
}
