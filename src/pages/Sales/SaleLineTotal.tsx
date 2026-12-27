import { Box, Typography } from '@mui/material';
import { formatTurkishCurrency as currency } from '../../utils/currency';
import { saleAmounts } from '../../utils/partitions';

export function SaleLineTotal({ quantity, gift, unitPrice }: { quantity: number; gift: number; unitPrice: number }) {
  // Blank inputs are represented by zero. Do not run the save-only validation on these intermediate values.
  const valid =
    Number.isSafeInteger(quantity) &&
    quantity >= 0 &&
    Number.isSafeInteger(gift) &&
    gift >= 0 &&
    Number.isFinite(unitPrice) &&
    unitPrice >= 0;
  const total = valid ? (quantity ? saleAmounts(quantity, gift, unitPrice, 0).total : 0) : NaN;
  return (
    <Box display="flex" alignItems="center" justifyContent="space-between" gap={1} flexWrap="wrap" mb={1}>
      <Typography variant="caption" color="text.secondary">
        Satır toplamı {gift > 0 && '(hediye hariç)'}
      </Typography>
      <Typography
        variant="body2"
        color="primary.main"
        fontWeight={700}
        aria-live="polite"
        sx={{ fontVariantNumeric: 'tabular-nums', ml: 'auto' }}
      >
        {Number.isFinite(total) ? currency(total) : '—'}
      </Typography>
    </Box>
  );
}
