import { useEffect, useState } from 'react';
import { Alert, LinearProgress } from '@mui/material';
import { Breakdown, group, usePeriod } from '../../components/Workspace';
import { salesService } from '../../services/salesService';
import { purchaseService } from '../../services/purchaseService';
import { expenseService } from '../../services/expenseService';
import { Sale } from '../../types/sale';
import { Purchase } from '../../types/purchase';
import { Expense } from '../../types/expense';
import { calendarMonth, inPeriod } from '../../utils/reportPeriod';

export default function PeriodOverview() {
  const { period } = usePeriod();
  const [data, setData] = useState<[Sale[], Purchase[], Expense[]]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    Promise.all([salesService.getAllSales(), purchaseService.getAllPurchases(), expenseService.getAllExpenses()])
      .then((result) => {
        if (current) setData(result);
      })
      .catch(() => {
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, []);
  if (failed) return <Alert severity="error">Rapor verileri alınamadı. Raporlar sekmesinden yeniden deneyin.</Alert>;
  if (!data) return <LinearProgress />;
  const [sales, purchases, expenses] = data;
  return (
    <Breakdown
      series={[
        group(
          'Aylık satış',
          sales.filter((x) => inPeriod(x.date, period)),
          (x) => calendarMonth(x.date),
          (x) => x.total,
        ),
        group(
          'Aylık alış',
          purchases.filter((x) => inPeriod(x.date, period)),
          (x) => calendarMonth(x.date),
          (x) => x.totalCostWithShipping,
        ),
        group(
          'Gider kategorileri',
          expenses.filter((x) => inPeriod(x.date, period)),
          (x) => x.category,
          (x) => x.amount,
        ),
      ]}
    />
  );
}
