import { useRef, useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { Form } from '@components';
import yup from '@validation';
import * as fields from 'src/components/common/Form/schemas/_common';
import { newId } from '../../../services/layoutService';
import { setStockPurpose } from '../../../services/stockMovementService';
import { purposeLabels, stockPurpose } from '../../../utils/stockPurpose';
import type { StockPurpose, TankStock } from '../../../types/tank';

const schema = yup.object({
  purpose: fields
    .select(
      Object.entries(purposeLabels).map(([id, name]) => ({ id, name })),
      'string',
      ['id', 'name'],
    )
    .required()
    .label('Kullanım amacı'),
});
export function StockPurposeDialog({ stock, close, done }: { stock: TankStock; close: () => void; done: () => void }) {
  const [operationId] = useState(newId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const busy = useRef(false);
  const form = useForm({ resolver: yupResolver(schema), defaultValues: { purpose: stockPurpose(stock) } });
  async function save(values: yup.InferType<typeof schema>) {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setError('');
    try {
      await setStockPurpose(stock, values.purpose as StockPurpose, operationId);
      done();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Kullanım amacı kaydedilemedi.');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }
  return (
    <Dialog
      className="bom-editor"
      open
      fullWidth
      maxWidth="sm"
      onClose={() => {
        if (!busy.current) close();
      }}
    >
      <DialogTitle>Stok kullanım amacı</DialogTitle>
      <DialogContent>
        <p>
          {stock.tankName || stock.tankId} · {stock.fishTypeName}
        </p>
        <Alert severity="info" sx={{ mb: 2 }}>
          Üretimde tutulacak çiftler ve damızlık kolonileri tahmini satış değerine dahil edilmez. Satışa ayrılan
          damızlıklar dahil edilir. Boy grubu, adet ve maliyet korunur.
        </Alert>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        <Form
          form={form}
          schema={schema}
          onSubmit={(e) => {
            e.preventDefault();
            void form.handleSubmit(save)();
          }}
        />
      </DialogContent>
      <DialogActions>
        <Button disabled={saving} onClick={close}>
          İptal
        </Button>
        <Button
          disabled={saving || form.watch('purpose') === stockPurpose(stock)}
          variant="contained"
          onClick={form.handleSubmit(save)}
        >
          {saving ? 'Kaydediliyor…' : 'Kaydet'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
