import { productionTaskService } from '../../../services/productionTaskService';
import { useEffect, useState } from 'react';
import { Alert, Button } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { breedingService } from '../../../services/breedingService';
import { BreedingPair, FryBatch, ProductionTaskState } from '../../../types/breeding';
import { productionTasks, visibleProductionTasks } from '../../../utils/breeding';

export function ProductionTasks() {
  const [batches, setBatches] = useState<FryBatch[]>([]);
  const [taskStates, setTaskStates] = useState<ProductionTaskState[]>([]);
  const [pairs, setPairs] = useState<BreedingPair[]>([]);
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
  const day = today.toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });
  const tasks = visibleProductionTasks(productionTasks(batches, pairs, day), taskStates, day);
  if (error)
    return (
      <Alert severity="warning" sx={{ mb: 2 }}>
        Üretim kontrolleri okunamadı. <Button onClick={() => navigate('/production-tasks')}>İş takibine git</Button>
      </Alert>
    );
  if (!tasks.length) return null;
  return (
    <Alert
      severity={tasks.some((t) => t.trialDay === 40) ? 'warning' : 'info'}
      sx={{ mb: 2 }}
      action={<Button onClick={() => navigate('/production-tasks')}>İş takibi</Button>}
    >
      {tasks.length} üretim işi bekliyor · {tasks.filter((t) => t.kind === 'check').length} yavru kontrolü ·{' '}
      {tasks.filter((t) => t.kind === 'review' && !t.trialDay).length} çift incelemesi ·{' '}
      {tasks.filter((t) => t.trialDay).length} deneme çift kontrolü
    </Alert>
  );
}
