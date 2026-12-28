import { useEffect, useState } from 'react';
import { Alert, Box, Button, Chip, Paper, Stack, Typography } from '@mui/material';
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
}: {
  stocks: TankStock[];
  fishes: Fish[];
  inventoryReady: boolean;
  detailed: boolean;
}) {
  const navigate = useNavigate();
  const [movements, setMovements] = useState<GrowthMovement[] | null>(null);
  const [batches, setBatches] = useState<FryBatch[] | null>(null);
  const [movementError, setMovementError] = useState(false);
  const [batchError, setBatchError] = useState(false);
  const [today, setToday] = useState(() => calendarDay(new Date()));
  useEffect(() => {
    if (!detailed) return;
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
    const stopBatches = breedingService.watchTrackedBatches(
      (rows) => { setBatches(rows); setBatchError(false); },
      () => setBatchError(true),
    );
    const timer = window.setInterval(() => setToday(calendarDay(new Date())), 60000);
    return () => { stopMovements(); stopBatches(); window.clearInterval(timer); };
  }, [detailed]);

  const counting = stocks.filter((s) =>
    s.purpose !== 'breeding' && (s.grade === 'Satış' || s.grade === 'Satış altı') &&
    (s.unknown || (s.estimated && s.quantity > 0)),
  );
  const locations = new Set(counting.map((s) => s.tankId + '|' + (s.sectionId || 'main')));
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

  return (
    <Stack spacing={2} mb={2}>
      {inventoryReady && counting.length > 0 && (
        <Alert severity="warning" action={<Button onClick={() => navigate('/tank-stocks')}>Stoklar</Button>}>
          <strong>{locations.size} akvaryumda sayım gerekli</strong> · {counting.length} satış / satış altı grubu.
          <Box component="details" mt={1}>
            <summary>Sayılacak gruplar</summary>
            {counting.map((s) => (
              <Typography key={s.id} variant="body2">
                {tankLabel(s)} · {s.fishTypeName} · {gradeLabel(s.grade)} · {s.unknown ? 'Sayılmadı' : '≈ ' + number(s.quantity)}
              </Typography>
            ))}
          </Box>
        </Alert>
      )}
      {detailed && (
        <>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="subtitle1" fontWeight={700}>Bu ay yumurta ve üretim kayıtları · {month}</Typography>
            {batchError ? <Alert severity="warning">Yumurta kayıtları okunamadı.</Alert> : batches === null ?
              <Typography variant="body2">Üretim verisi yükleniyor…</Typography> :
              <Typography variant="body2">
                {eggs.length} yumurtlama kaydı · {number(eggTotal('exact'))} net yumurta · ≈ {number(eggTotal('estimated'))} tahmini · {eggUnknown} adedi bilinmeyen kayıt
              </Typography>}
            <Typography variant="caption" color="text.secondary">Doğrulanmış yeni üretim kayıtları; eski belirsiz kayıtlar ve bölünen yavrular yeniden sayılmaz.</Typography>
          </Paper>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="subtitle1" fontWeight={700}>Gelecek ay satış boyuna ulaşması beklenen stok</Typography>
            {movementError ? <Alert severity="warning">Boylama geçmişi okunamadı.</Alert> : !forecast ?
              <Typography variant="body2">Stok ve boylama geçmişi yükleniyor…</Typography> : (
                <Stack spacing={1} mt={1}>
                  <Typography variant="body2">{displayDate(forecast.monthStart)} – {displayDate(forecast.monthEnd)} · Güncel stok, dönem filtresinden bağımsız.</Typography>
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
                  ) : <Typography variant="body2">Gelecek ay için güvenilir tahmin bulunmuyor. Veri birikiyor veya stok başka bir döneme düşüyor.</Typography>}
                  <Typography variant="caption" color="text.secondary">
                    {forecast.uncertain} grup için yaş / geçmiş / sayım yetersiz. {forecast.overdue} grup satış boyu kontrolü bekliyor.
                    En az üç bağımsız geçmiş parti gerekir; fiyat satış boyu tarifesidir, gerçekleşmiş gelir değildir.
                  </Typography>
                </Stack>
              )}
          </Paper>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="subtitle1" fontWeight={700}>Boylama kontrolü</Typography>
            {movementError ? <Typography variant="body2">Geçmiş okunamadı.</Typography> : !forecast ?
              <Typography variant="body2">Veri yükleniyor…</Typography> : (
                <Stack spacing={1} mt={1}>
                  {!forecast.grading.length && <Typography variant="body2">Yakın kontrol önerisi yok; yeterli veri bekleniyor olabilir.</Typography>}
                  {forecast.grading.map((r) => (
                    <Box key={r.stock.id} sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
                      <Box sx={{ flex: 1, minWidth: 180 }}>
                        <Typography fontWeight={600}>{tankLabel(r.stock)} · {r.stock.fishTypeName}</Typography>
                        <Typography variant="body2">{gradeLabel(r.stock.grade)} → {gradeLabel(r.target)} · {displayDate(r.day)} · {r.samples} geçmiş parti</Typography>
                        <Typography variant="caption" color="text.secondary">Gözlem aralığı: {displayDate(r.low)} – {displayDate(r.high)}</Typography>
                      </Box>
                      <Chip size="small" color={r.overdue ? 'warning' : 'default'} label={r.overdue ? 'Gecikmiş kontrol' : 'Kontrol et'} />
                    </Box>
                  ))}
                  <Button onClick={() => navigate('/tanks')} sx={{ alignSelf: 'flex-start' }}>Akvaryumlara git</Button>
                  <Typography variant="caption" color="text.secondary">Öneri niteliğindedir; stok boyu kendiliğinden değişmez.</Typography>
                </Stack>
              )}
          </Paper>
        </>
      )}
    </Stack>
  );
}
