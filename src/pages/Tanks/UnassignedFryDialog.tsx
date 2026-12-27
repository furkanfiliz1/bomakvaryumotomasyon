import { useState } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import SearchSelect from '../../components/shared/SearchSelect';
import { breedingService } from '../../services/breedingService';
import { destination, locations } from '../../utils/partitions';
import type { Fish } from '../../types/fish';
import type { Tank } from '../../types/tank';
import type { CountKind } from '../../types/breeding';

type Row = { id: string; fishTypeId: string; countKind: CountKind; quantity: string };
const fresh = (): Row => ({ id: breedingService.newId(), fishTypeId: '', countKind: 'unknown', quantity: '' });
export function UnassignedFryDialog({
  tanks,
  fishes,
  close,
  done,
}: {
  tanks: Tank[];
  fishes: Fish[];
  close: () => void;
  done: () => void;
}) {
  const [kind, setKind] = useState<'incubation' | 'existing'>('incubation');
  const [target, setTarget] = useState('');
  const [date, setDate] = useState('');
  const [notes, setNotes] = useState('');
  const [rows, setRows] = useState<Row[]>(() => [fresh()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const options = fishes
    .filter((f) => f.id)
    .map((f) => ({ id: f.id!, name: [f.categoryName, f.name].filter(Boolean).join(' · ') }));
  function change(id: string, value: Partial<Row>) {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...value } : r)));
  }
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setError('');
    if (rows.some((r) => !r.fishTypeId || (r.countKind !== 'unknown' && r.quantity.trim() === ''))) {
      setError('Her grubun türünü ve biliniyorsa adedini girin.');
      return;
    }
    setBusy(true);
    try {
      await breedingService.startUnassignedBatches({
        kind,
        eggCollectedOn: date,
        ...(target ? destination(target) : { tankId: null }),
        notes,
        groups: rows.map((r) => ({ ...r, quantity: r.countKind === 'unknown' ? null : Number(r.quantity) })),
      });
      done();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Yavru girişi tamamlanamadı.');
      setBusy(false);
    }
  }
  return (
    <Dialog className="bom-editor" open fullWidth maxWidth="sm" onClose={busy ? undefined : close}>
      <form onSubmit={save}>
        <DialogTitle>Yavru / kuluçka ekle</DialogTitle>
        <DialogContent>
          <Box
            sx={{
              display: 'grid',
              gap: 1.5,
              mt: 1,
              '& label': { display: 'grid', gap: 0.5, fontSize: 13 },
              '& select, & input': {
                width: '100%',
                minHeight: 38,
                border: '1px solid #d4e1e9',
                borderRadius: '8px',
                padding: '8px',
                background: 'white',
              },
            }}
          >
            <Box sx={{ display: 'flex', gap: 1 }}>
              <Button
                fullWidth
                variant={kind === 'incubation' ? 'contained' : 'outlined'}
                onClick={() => setKind('incubation')}
              >
                Kuluçka
              </Button>
              <Button
                fullWidth
                variant={kind === 'existing' ? 'contained' : 'outlined'}
                onClick={() => setKind('existing')}
              >
                Mevcut yavru
              </Button>
            </Box>
            <SearchSelect
              label="Tank / kuluçka alanı (isteğe bağlı)"
              options={locations(tanks)}
              value={target}
              onChange={setTarget}
            />
            <label>
              Yumurta alma tarihi (biliniyorsa)
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            {rows.map((r, i) => (
              <Box key={r.id} sx={{ border: '1px solid #d4e1e9', borderRadius: 2, p: 1.5, display: 'grid', gap: 1 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <strong>{i + 1}. balık grubu</strong>
                  {rows.length > 1 && (
                    <Button size="small" onClick={() => setRows((prev) => prev.filter((x) => x.id !== r.id))}>
                      Kaldır
                    </Button>
                  )}
                </Box>
                <SearchSelect
                  label="Balık türü"
                  options={options}
                  value={r.fishTypeId}
                  onChange={(fishTypeId) => change(r.id, { fishTypeId })}
                  required
                />
                <Box
                  sx={{ display: 'grid', gridTemplateColumns: r.countKind === 'unknown' ? '1fr' : '1fr 1fr', gap: 1 }}
                >
                  <label>
                    Sayım
                    <select
                      value={r.countKind}
                      onChange={(e) => change(r.id, { countKind: e.target.value as CountKind })}
                    >
                      <option value="unknown">Sayılmadı</option>
                      <option value="estimated">Tahmini</option>
                      <option value="exact">Net</option>
                    </select>
                  </label>
                  {r.countKind !== 'unknown' && (
                    <label>
                      {kind === 'incubation' ? 'Yumurta adedi' : 'Yavru adedi'}
                      <input
                        type="number"
                        min="0"
                        step="1"
                        required
                        value={r.quantity}
                        onChange={(e) => change(r.id, { quantity: e.target.value })}
                      />
                    </label>
                  )}
                </Box>
              </Box>
            ))}
            <Button
              variant="outlined"
              disabled={rows.length >= 20}
              onClick={() => setRows((prev) => [...prev, fresh()])}
            >
              + Balık grubu ekle
            </Button>
            <label>
              Not (isteğe bağlı)
              <input
                value={notes}
                maxLength={250}
                placeholder="Örn. Kuluçka makinesi 1"
                onChange={(e) => setNotes(e.target.value)}
              />
            </label>
            {error && <Alert severity="error">{error}</Alert>}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={close}>
            İptal
          </Button>
          <Button variant="contained" type="submit" disabled={busy}>
            {busy ? 'Kaydediliyor…' : 'Kaydet'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
