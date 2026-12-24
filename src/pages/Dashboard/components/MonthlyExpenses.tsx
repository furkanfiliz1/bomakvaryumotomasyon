import { useExpenseCategories } from '../../../hooks/useExpenseCategories';
import { categoryKey } from '../../../utils/expenseCategories';
import { useNavigate } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Snackbar,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import NotificationsNone from '@mui/icons-material/NotificationsNone';
import { useForm } from 'react-hook-form';
import { useAppSelector } from '@hooks';
import { monthlyExpenses, outstanding, MonthlyExpense } from '../../../utils/monthlyExpenses';
import { calendarDay, calendarMonth } from '../../../utils/reportPeriod';
import { formatTurkishCurrency } from '../../../utils/currency';
import { expenseService } from '../../../services/expenseService';
import { userService } from '../../../services/userService';
import type { Expense } from '../../../types/expense';
import { paymentTypeOptions } from '../../Expenses/expenses.validation';

type Props = { entries: Expense[]; saved: () => void };
type Values = { amount: string; date: string; userId: string; paymentType: string; description: string };
const today = () => calendarDay(new Date());
export function MonthlyExpenses({ entries, saved }: Props) {
  const username = useAppSelector((s) => s.auth.user?.userName);
  const [day, setDay] = useState(today);
  const [item, setItem] = useState<MonthlyExpense>(),
    [error, setError] = useState(''),
    [success, setSuccess] = useState('');
  const [users, setUsers] = useState<{ id: string; username: string }[]>([]);
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { isSubmitting },
  } = useForm<Values>();
  const lock = useRef(false);
  useEffect(() => {
    const check = () => setDay(today());
    const timer = window.setInterval(check, 30000);
    window.addEventListener('focus', check);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', check);
    };
  }, []);
  const month = calendarMonth(day);
  const missing = outstanding(entries, month);
  const catalog = useExpenseCategories(),
    navigate = useNavigate();
  const findCategory = (x: MonthlyExpense) =>
    catalog.categories.find((c) => c.isActive && categoryKey(c.name) === categoryKey(x.name));
  const title = new Date(day + 'T12:00:00+03:00').toLocaleDateString('tr-TR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/Istanbul',
  });
  const changed = item && !missing.includes(item);
  useEffect(() => {
    if (!item) return;
    let closed = false;
    userService
      .getAllUsers()
      .then((list) => {
        if (closed) return;
        setUsers(list.map(({ id, username }) => ({ id, username })));
        const current = list.find((u) => u.username === username);
        if (current) setValue('userId', current.id);
        if (!list.length) setError('Önce bir kullanıcı ekleyin.');
      })
      .catch(() => {
        if (!closed) setError('Kullanıcılar alınamadı. Lütfen yeniden deneyin.');
      });
    return () => {
      closed = true;
    };
  }, [item, setValue, username]);
  function open(x: MonthlyExpense) {
    if (!findCategory(x)) {
      navigate('/expense-categories', { state: { categoryName: x.name } });
      return;
    }
    setError('');
    setUsers([]);
    setItem(x);
    reset({ date: day, amount: 'amount' in x ? String(x.amount) : '', userId: '', paymentType: '', description: '' });
  }
  async function save(values: Values) {
    if (!item || lock.current) return;
    lock.current = true;
    setError('');
    try {
      const user = users.find((u) => u.id === values.userId);
      if (!user) throw Error('Kullanıcı seçin.');
      if (changed || calendarMonth(values.date) !== calendarMonth(new Date()))
        throw Error('Gider veya ay değişti. Güncel listeyi kontrol edin.');
      const category = findCategory(item);
      if (catalog.error || !category) throw Error('Aktif gider kategorisini kontrol edin.');
      await expenseService.addExpense(
        {
          ...values,
          userName: user.username,
          amount: Number(values.amount),
          category: category.name,
          date: new Date(values.date + 'T12:00:00+03:00'),
        },
        item.id,
      );
      setSuccess(item.name + ' kaydedildi · ' + formatTurkishCurrency(Number(values.amount)));
      setItem(undefined);
      saved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      lock.current = false;
    }
  }
  return (
    <>
      <Box
        component="section"
        aria-label="Aylık giderler"
        sx={{
          p: 2,
          mb: 2,
          border: '1px solid',
          borderRadius: 3,
          borderColor: missing.length ? '#f3d9ab' : '#cce6f1',
          bgcolor: missing.length ? '#fffbf4' : '#f3fbff',
        }}
      >
        <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
          <NotificationsNone sx={{ color: missing.length ? '#ac5c00' : '#127f9a' }} />
          <Typography fontWeight={700} variant="body2">
            {title} · Düzenli giderler
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {missing.length
              ? missing.length + ' gider henüz girilmedi'
              : monthlyExpenses.length + ' gider de kaydedildi'}
          </Typography>
        </Stack>
        {catalog.error && <Alert severity="error">Gider kategorileri okunamadı.</Alert>}
        {!!missing.length && (
          <Stack direction="row" gap={1} mt={1.3} flexWrap="wrap">
            {missing.map((x) => (
              <Button
                key={x.id}
                disabled={catalog.loading || !!catalog.error}
                onClick={() => open(x)}
                variant={x.id === 'kira' ? 'contained' : 'outlined'}
                size="small"
                startIcon={<AddIcon />}
              >
                {x.name}
                {!catalog.loading && !findCategory(x) ? ' · Kategori ekle' : ''}
                {'amount' in x ? ' · ' + formatTurkishCurrency(x.amount) : ''}
              </Button>
            ))}
          </Stack>
        )}
      </Box>
      <Dialog
        open={!!item}
        maxWidth="xs"
        fullWidth
        className="bom-editor"
        onClose={() => !isSubmitting && setItem(undefined)}
      >
        <form onSubmit={handleSubmit(save)}>
          <DialogTitle>
            {item?.name} · {title}
          </DialogTitle>
          <DialogContent>
            <Stack gap={2} pt={1}>
              {changed && (
                <Alert severity="warning">Bu ay için kayıt bulundu. Giderler sayfasından inceleyebilirsin.</Alert>
              )}
              <TextField
                size="small"
                type="number"
                required
                label="Tutar (TL)"
                InputLabelProps={{ shrink: true }}
                inputProps={{ min: 0.01, step: 0.01 }}
                {...register('amount')}
              />
              <TextField
                size="small"
                type="date"
                required
                label="Gider tarihi"
                InputLabelProps={{ shrink: true }}
                inputProps={{ min: month + '-01', max: day }}
                {...register('date')}
              />
              <TextField
                size="small"
                select
                required
                label="Ödeme tipi"
                defaultValue=""
                InputLabelProps={{ shrink: true }}
                SelectProps={{ native: true }}
                inputProps={register('paymentType')}
              >
                <option value="">Seçin</option>
                {paymentTypeOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </TextField>
              <TextField
                size="small"
                select
                required
                label="Kullanıcı"
                defaultValue=""
                InputLabelProps={{ shrink: true }}
                SelectProps={{ native: true }}
                inputProps={register('userId')}
              >
                <option value="">Seçin</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.username}
                  </option>
                ))}
              </TextField>
              <TextField size="small" label="Açıklama (isteğe bağlı)" {...register('description')} />
              {error && <Alert severity="error">{error}</Alert>}
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button disabled={isSubmitting} onClick={() => setItem(undefined)}>
              Vazgeç
            </Button>
            <Button type="submit" variant="contained" disabled={isSubmitting || !!changed || !users.length}>
              Gideri kaydet
            </Button>
          </DialogActions>
        </form>
      </Dialog>
      <Snackbar open={!!success} onClose={() => setSuccess('')} message={success} autoHideDuration={3500} />
    </>
  );
}
