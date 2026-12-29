import { useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from '@mui/material';
import type { BreedingPair } from '../../types/breeding';
import { breedingService } from '../../services/breedingService';
import { calendarDay } from '../../utils/reportPeriod';
import { isTrial, trialStatus } from '../../utils/breeding';

export function PairTrialDialog({ pair, tankLabel, close, done }: { pair: BreedingPair; tankLabel?: string; close: () => void; done: () => void }) {
  const [date, setDate] = useState(calendarDay(new Date()));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const confirming = isTrial(pair);
  return (
    <Dialog open fullWidth maxWidth="xs" onClose={busy ? undefined : close}>
      <DialogTitle>
        {tankLabel || pair.pairCode} · {confirming ? 'Üretime al' : 'Deneme başlat'}
      </DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2, pt: '10px !important' }}>
        {confirming ? (
          <Alert severity="info">{trialStatus(pair)}. Bu tarihten itibaren üretim performansı izlenir.</Alert>
        ) : (
          <Alert severity="info">
            20 ve 30. gün kontrol, 40. gün karar uyarısı. Deneme sonuçları üretim performansından ayrı tutulur.
          </Alert>
        )}
        <TextField
          type="date"
          label={confirming ? 'Üretime alınma tarihi' : 'Balıkların konduğu tarih'}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          InputLabelProps={{ shrink: true }}
          inputProps={{ max: calendarDay(new Date()), ...(confirming ? { min: pair.trialStartedOn } : {}) }}
        />
        <TextField
          label="Not (isteğe bağlı)"
          multiline
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        {error && <Alert severity="error">{error}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={close} disabled={busy}>
          İptal
        </Button>
        <Button
          variant="contained"
          disabled={busy || !date}
          onClick={async () => {
            setBusy(true);
            setError('');
            try {
              await breedingService.setPairTrial(pair.id, confirming ? 'confirm' : 'start', date, note);
              done();
            } catch (e) {
              setError((e as Error).message);
              setBusy(false);
            }
          }}
        >
          {confirming ? 'Üretime al' : 'Deneme başlat'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

