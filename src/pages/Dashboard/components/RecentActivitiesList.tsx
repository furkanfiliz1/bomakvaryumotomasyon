import { useState } from 'react';
import { Button, Typography } from '@mui/material';
import { RecentActivity } from '../dashboard-analytics.types';
import { formatTurkishCurrency } from '../../../utils/currency';
import { displayDate } from '../../../utils/reportPeriod';
import { RecordTable } from '../../../components/shared/RecordTable';

export const RecentActivitiesList = ({ data }: { data: RecentActivity[] }) => {
  const [all, setAll] = useState(false);
  const labels = { sale: 'Satış', purchase: 'Alış', expense: 'Gider', collection: 'Tahsilat' };
  return (
    <div className="bom-panel">
      <div className="bom-count" style={{ padding: '16px 20px' }}>
        <Typography variant="h6">Son hareketler</Typography>
        {data.length > 5 && <Button onClick={() => setAll(!all)}>{all ? 'Son 5 hareket' : 'Tümünü gör →'}</Button>}
      </div>
      <RecordTable
        rows={all ? data : data.slice(0, 5)}
        columns={[
          [
            'İşlem',
            (x) => (
              <span className={'bom-tag ' + (['expense', 'purchase'].includes(x.type) ? 'warm' : '')}>
                {labels[x.type]}
              </span>
            ),
          ],
          ['Açıklama', (x) => x.description],
          ['Tarih', (x) => displayDate(x.date), (x) => x.date.getTime()],
          ['Tutar', (x) => <b>{formatTurkishCurrency(x.amount)}</b>, (x) => x.amount],
        ]}
      />
    </div>
  );
};
