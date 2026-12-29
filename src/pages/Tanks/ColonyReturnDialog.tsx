import { useRef, useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import { newId } from '../../services/layoutService';
import { returnColonyPair } from '../../services/stockMovementService';
import { calendarDay } from '../../utils/reportPeriod';
import type { BreedingPair } from '../../types/breeding';
export function ColonyReturnDialog({ pair, close, done }: { pair: BreedingPair; close: () => void; done: () => void }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const op = useRef(newId()),
    lock = useRef(false);
  async function save() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await returnColonyPair(pair.id, op.current, calendarDay(new Date()));
      done();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Dialog className="bom-editor" open onClose={busy ? undefined : close} fullWidth maxWidth="xs">
      <DialogTitle>Koloniye geri aktar</DialogTitle>
      <DialogContent>
        <Alert severity="warning">
          {pair.pairCode} eşleşmesi kapanacak; iki eş kaynak koloniye eklenecek. Mevcut yavru ve yumurta geçmişi
          korunur.
        </Alert>
        {error && <Alert severity="error">{error}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={close} disabled={busy}>
          Vazgeç
        </Button>
        <Button variant="contained" onClick={() => void save()} disabled={busy}>
          Geri aktar
        </Button>
      </DialogActions>
    </Dialog>
  );
}
