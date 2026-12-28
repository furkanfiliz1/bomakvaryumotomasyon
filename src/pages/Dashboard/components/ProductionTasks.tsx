import { productionTaskService } from '../../../services/productionTaskService';
import { useEffect, useState } from 'react';
import { Button, Box, Typography } from '@mui/material';
import EggOutlined from '@mui/icons-material/EggOutlined';
import FavoriteBorder from '@mui/icons-material/FavoriteBorder';
import ErrorOutline from '@mui/icons-material/ErrorOutline';
import { useNavigate } from 'react-router-dom';
import { breedingService } from '../../../services/breedingService';
import { BreedingPair, FryBatch, ProductionTaskState } from '../../../types/breeding';
import { productionTasks, visibleProductionTasks } from '../../../utils/breeding';
import { splitProductionAlerts } from '../../../utils/dashboardAlerts';
import { TaskChip } from './TaskChip';

export function ProductionTasks() {
  const [batches, setBatches] = useState<FryBatch[]>();
  const [taskStates, setTaskStates] = useState<ProductionTaskState[]>();
  const [pairs, setPairs] = useState<BreedingPair[]>();
  const [error, setError] = useState(false);
  const [today, setToday] = useState(() => new Date());
  const navigate = useNavigate();
  useEffect(() => {
    const stopStates = productionTaskService.watchStates(setTaskStates, () => setError(true));
    const stopPairs = breedingService.watchActivePairs(setPairs, () => setError(true));
    const stop = breedingService.watchTrackedBatches(
      (rows) => {
        setBatches(rows);
        setToday(new Date());
      },
      () => setError(true),
    );
    const tick = window.setInterval(() => setToday(new Date()), 60000);
    return () => {
      stopStates();
      stopPairs();
      stop();
      window.clearInterval(tick);
    };
  }, []);
  const go = (close: () => void) => {
    close();
    navigate('/production-tasks');
  };
  if (error)
    return (
      <TaskChip label="Üretim bağlantısı" icon={<ErrorOutline />} urgent>
        {(close) => <Button onClick={() => go(close)}>İş takibini aç</Button>}
      </TaskChip>
    );
  if (!batches || !pairs || !taskStates) return null;
  const day = today.toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });
  const tasks = visibleProductionTasks(productionTasks(batches, pairs, day), taskStates, day);
  const groups = splitProductionAlerts(tasks);
  return (
    <>
      {[
        { label: 'Yavru', icon: <EggOutlined />, rows: groups.fry },
        { label: 'Deneme', icon: <FavoriteBorder />, rows: groups.trial },
        { label: 'Çift kontrolü', icon: <FavoriteBorder />, rows: groups.pair },
      ].map(({ label, icon, rows }) => (
        <TaskChip key={label} label={label} icon={icon} count={rows.length} urgent={rows.some((t) => t.trialDay === 40)}>
          {(close) => (
            <>
              {rows.map((t) => (
                <Box key={t.id} sx={{ py: 0.75, borderBottom: '1px solid', borderColor: 'divider' }}>
                  <Typography variant="body2" fontWeight={600}>{t.pairCode || 'Yavru partisi'}</Typography>
                  <Typography variant="caption" color="text.secondary">{t.label}</Typography>
                </Box>
              ))}
              <Button size="small" onClick={() => go(close)}>İş takibine git</Button>
            </>
          )}
        </TaskChip>
      ))}
    </>
  );
}
