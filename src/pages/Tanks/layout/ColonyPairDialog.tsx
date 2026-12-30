import { useRef, useState } from 'react';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
  MenuItem,
  Stack,
} from '@mui/material';
import { VisualTarget } from '../../../components/shared/VisualTarget';
import SearchSelect from '../../../components/shared/SearchSelect';
import { newId } from '../../../services/layoutService';
import { separateColonyPair } from '../../../services/stockMovementService';
import { destination, locations, locationName, resolveSection } from '../../../utils/partitions';
import { calendarDay } from '../../../utils/reportPeriod';
import type { TankStock, Tank } from '../../../types/tank';

export function ColonyPairDialog({
  source,
  tanks,
  occupancy,
  close,
  done,
}: {
  source: TankStock;
  tanks: Tank[];
  occupancy: TankStock[];
  close: () => void;
  done: (text: string, id: string, slot: string) => void;
}) {
  const sourceTank = tanks.find((t) => t.id === source.tankId);
  const sourceKey = source.tankId + '|' + (resolveSection(sourceTank, source.sectionId)?.id || 'main');
  const occupiedPairs = new Set(occupancy.filter((row) => row.id?.startsWith('pair:')).map((row) => {
    const tank = tanks.find((item) => item.id === row.tankId);
    return row.tankId + '|' + (resolveSection(tank, row.sectionId)?.id || 'main');
  }));
  const options = locations(tanks).filter((o) => o.id !== sourceKey && !occupiedPairs.has(o.id));
  const [target, setTarget] = useState(''),
    [code, setCode] = useState(''),
    [trial, setTrial] = useState(false),
    [date, setDate] = useState(calendarDay(new Date())),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const op = useRef(newId()),
    lock = useRef(false);
  const targetLabel = options.find((o) => o.id === target)?.name || '';
  async function save() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const dest = destination(target);
      await separateColonyPair(
        source,
        dest,
        code.trim() || targetLabel.split(' · ')[0] + '-' + op.current.slice(-5),
        trial ? date : null,
        op.current,
      );
      done('Çift koloniden ayrıldı.', dest.tankId, dest.sectionId);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Dialog open fullWidth maxWidth="sm" className="bom-editor" onClose={busy ? undefined : close}>
      <DialogTitle>Koloniden çift ayır</DialogTitle>
      <DialogContent>
        <Stack spacing={1.5}>
          <Alert severity="info">
            {locationName(sourceTank, source.sectionId)} · {source.fishTypeName} · {source.estimated ? '≈ ' : ''}
            {source.quantity} → {source.estimated ? '≈ ' : ''}
            {source.quantity - 2} adet. Aynı türden bir erkek ve bir dişi ayrılır.
          </Alert>
          <VisualTarget tanks={tanks} options={options} value={target} onChange={setTarget} source={sourceKey} occupancy={occupancy} />
          <SearchSelect label="Hedef akvaryum" options={options} value={target} onChange={setTarget} required />
          <TextField
            size="small"
            label="Çift kodu (isteğe bağlı)"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <TextField
            select
            size="small"
            label="Çift durumu"
            value={trial ? 'trial' : 'normal'}
            onChange={(e) => setTrial(e.target.value === 'trial')}
          >
            <MenuItem value="normal">Üretim çifti</MenuItem>
            <MenuItem value="trial">Deneme çifti · 40 gün</MenuItem>
          </TextField>
          {trial && (
            <TextField
              type="date"
              size="small"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              label="Deneme başlangıcı"
              InputLabelProps={{ shrink: true }}
            />
          )}
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={close} disabled={busy}>
          Vazgeç
        </Button>
        <Button variant="contained" onClick={() => void save()} disabled={busy || !target}>
          Çifti ayır
        </Button>
      </DialogActions>
    </Dialog>
  );
}
