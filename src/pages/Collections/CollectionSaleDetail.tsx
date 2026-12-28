import { Box, Typography } from '@mui/material';
import type { Tank } from '../../types/tank';
import { saleTankDisplay } from '../../utils/tankList';
import type { Sale } from '../../types/sale';
import { formatTurkishCurrency as currency } from '../../utils/currency';
import { gradeLabel } from '../../utils/partitions';
import { displayDate } from '../../utils/reportPeriod';

const number = (n?: number) => (n == null || !Number.isFinite(Number(n)) ? '—' : Number(n).toLocaleString('tr-TR'));
const money = (n?: number) => (n == null || !Number.isFinite(Number(n)) ? '—' : currency(Number(n)));
const columns = ['Balık / boy / tank', 'Adet', 'Hediye', 'Birim fiyat', 'Tutar'];
const grid = {
  display: 'grid',
  gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'minmax(180px, 2fr) repeat(4, minmax(0, 1fr))' },
  gap: 1,
  alignItems: 'center',
};

export function CollectionSaleDetail({ sale, tanks = [] }: { sale?: Sale; tanks?: Tank[] }) {
  if (!sale)
    return (
      <Typography variant="body2" color="text.secondary">
        Bağlı satış kaydı bulunamadı.
      </Typography>
    );
  return (
    <Box textAlign="left" aria-label="Satış kalemleri">
      <Typography fontWeight={700} variant="body2" mb={1}>
        Satış detayları · {displayDate(sale.date)}
      </Typography>
      {sale.items?.length ? (
        <>
          <Box sx={{ ...grid, display: { xs: 'none', md: 'grid' }, px: 1, pb: 1, color: 'text.secondary' }}>
            {columns.map((label) => (
              <Typography key={label} variant="caption">
                {label}
              </Typography>
            ))}
          </Box>
          {sale.items.map((item, i) => (
            <Box key={i} sx={{ ...grid, borderTop: '1px solid', borderColor: 'divider', px: 1, py: 1 }}>
              <Box sx={{ gridColumn: { xs: '1 / -1', md: 'auto' }, minWidth: 0 }}>
                <Typography variant="body2" fontWeight={600}>
                  {item.fishName || 'Tür belirtilmemiş'}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {[
                    item.grade
                      ? gradeLabel(item.grade)
                      : item.size
                        ? { small: 'Küçük', medium: 'Orta', large: 'Büyük' }[item.size]
                        : '',
                    saleTankDisplay(item, tanks),
                    item.legacyStock ? 'Eski stok' : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Typography>
              </Box>
              {[
                number(item.soldQuantity ?? item.quantity),
                number(item.gift ?? 0),
                money(item.unitPrice),
                money(item.total),
              ].map((value, index) => (
                <Box key={columns[index + 1]} minWidth={0}>
                  <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'block', md: 'none' } }}>
                    {columns[index + 1]}
                  </Typography>
                  <Typography variant="body2" fontWeight={index === 3 ? 700 : 400}>
                    {value}
                  </Typography>
                </Box>
              ))}
            </Box>
          ))}
        </>
      ) : (
        <Typography variant="body2" color="text.secondary">
          Bu satışta kayıtlı ürün kalemi yok.
        </Typography>
      )}
      <Box
        display="flex"
        justifyContent="flex-end"
        flexWrap="wrap"
        gap={2}
        mt={1}
        pt={1}
        sx={{ borderTop: '1px solid', borderColor: 'divider' }}
      >
        <Typography variant="body2">Ara toplam: {money(sale.subtotal)}</Typography>
        <Typography variant="body2">İndirim: {money(sale.discount)}</Typography>
        <Typography variant="body2" fontWeight={700}>
          Satış toplamı: {money(sale.total)}
        </Typography>
      </Box>
    </Box>
  );
}

