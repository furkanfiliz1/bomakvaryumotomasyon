import { RecordTable, RecordActions } from 'src/components/shared/RecordTable';
import { displayDate, inDateRange } from 'src/utils/reportPeriod';
import { Workspace, FilterBar, matchesSearch, usePeriod, group, Summary } from 'src/components/Workspace';
import { inPeriod } from 'src/utils/reportPeriod';
import { useQuickEntry } from '../../hooks/useQuickEntry';
import { Box, Button, Dialog, DialogTitle, DialogContent, DialogActions, useTheme } from '@mui/material';
import { useState, useEffect, useMemo } from 'react';
import { useNotice, Form } from '@components';
import { useForm } from 'react-hook-form';
import { createCashTransactionSchema, CashTransactionFormData } from './cash.validation';
import { cashService } from '../../services/cashService';
import { userService } from '../../services/userService';
import { expenseService } from '../../services/expenseService';
import { CashTransaction, CashBalance } from '../../types/cash';
import { User } from '../../types/user';
import { Expense } from '../../types/expense';
import { formatTurkishCurrency as currency } from '../../utils/currency';

const CashPage = () => {
  const theme = useTheme();
  const notice = useNotice();

  const [transactions, setTransactions] = useState<CashTransaction[]>([]);
  const [balances, setBalances] = useState<CashBalance[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(false);
  const [openDialog, setOpenDialog] = useState(false);
  const [filterUserId, setFilterUserId] = useState<string>('');
  const [filterType, setFilterType] = useState<string>('');
  const [filterStartDate, setFilterStartDate] = useState<string>('');
  const [filterEndDate, setFilterEndDate] = useState<string>('');

  // Create schema with current users
  const cashTransactionSchema = useMemo(() => createCashTransactionSchema(users), [users]);

  const form = useForm<CashTransactionFormData>({
    defaultValues: { userId: '', amount: 0, type: 'income', description: '' },
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [transactionsData, usersData, expensesData] = await Promise.all([
        cashService.getAllTransactions(),
        userService.getAllUsers(),
        expenseService.getAllExpenses(),
      ]);

      setTransactions(transactionsData);
      setUsers(usersData);
      setExpenses(expensesData);

      const balancesData = await cashService.getBalanceByUser(transactionsData);
      setBalances(balancesData);
    } catch (error) {
      console.error('❌ Data loading error:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Veriler yüklenirken hata oluştu',
        buttonTitle: 'Tamam',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAddTransaction = async (values: CashTransactionFormData) => {
    try {
      setLoading(true);
      const user = users.find((u) => u.id === values.userId);

      await cashService.addTransaction({
        userId: values.userId,
        type: values.type as 'income' | 'expense',
        amount: values.amount,
        description: values.description,
        username: user?.username || '',
      });

      notice({
        variant: 'success',
        title: 'Başarılı',
        message: 'İşlem başarıyla kaydedildi',
        buttonTitle: 'Tamam',
      });

      form.reset();
      setOpenDialog(false);
      await loadData();
    } catch (error) {
      console.error('❌ Transaction add error:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'İşlem eklenirken hata oluştu',
        buttonTitle: 'Tamam',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteTransaction = async (id: string) => {
    if (!window.confirm('Bu işlemi silmek istediğinize emin misiniz?')) {
      return;
    }

    try {
      setLoading(true);
      await cashService.deleteTransaction(id);

      notice({
        variant: 'success',
        title: 'Başarılı',
        message: 'İşlem silindi',
        buttonTitle: 'Tamam',
      });
      await loadData();
    } catch (error) {
      console.error('Error deleting transaction:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'İşlem silinirken hata oluştu',
        buttonTitle: 'Tamam',
      });
    } finally {
      setLoading(false);
    }
  };

  // Ana kullanıcı ID'si (diğer kullanıcılar yatırımcı olarak kabul edilir)
  const MAIN_USER_ID = 'CEUQM60I32jmou5sA4rU';

  // Sadece ana kullanıcının bakiyesini hesapla
  const mainUserBalance = balances.find((b) => b.userId === MAIN_USER_ID);
  const totalBalance = mainUserBalance?.balance || 0;

  // Diğer kullanıcılar yatırımcı olarak kabul edilir
  const investorBalances = balances.filter((b) => b.userId !== MAIN_USER_ID);

  // Her kullanıcı için kart harcamalarını hesapla
  const cardExpensesByUser = useMemo(() => {
    const expenseMap: { [userId: string]: number } = {};

    expenses.forEach((expense) => {
      if (expense.paymentType === 'kart' && expense.userId) {
        expenseMap[expense.userId] = (expenseMap[expense.userId] || 0) + (expense.amount || 0);
      }
    });

    return expenseMap;
  }, [expenses]);

  // Yatırımcılar için toplam cepten çıkan parayı hesapla (Gider + Kart Harcamaları)
  const totalOutOfPocket = useMemo(() => {
    return investorBalances.reduce((total, balance) => {
      const outOfPocket = balance.totalExpense + (cardExpensesByUser[balance.userId] || 0);
      return total + outOfPocket;
    }, 0);
  }, [investorBalances, cardExpensesByUser]);

  // Filtered transactions
  const [query, setQuery] = useState('');
  const { period } = usePeriod();
  const filteredTransactions = transactions.filter(
    (x) =>
      inPeriod(x.createdAt, period) &&
      inDateRange(x.createdAt, filterStartDate, filterEndDate) &&
      (!filterUserId || x.userId === filterUserId) &&
      (!filterType || x.type === filterType) &&
      matchesSearch(query, x.description, x.username, x.type === 'income' ? 'Gelir' : 'Gider'),
  );
  const income = filteredTransactions.reduce((n, x) => (x.type === 'income' ? n + Number(x.amount) : n), 0);
  const expense = filteredTransactions.reduce((n, x) => (x.type === 'expense' ? n + Number(x.amount) : n), 0);
  // Count active filters
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filterUserId) count++;
    if (filterType) count++;
    if (filterStartDate) count++;
    if (filterEndDate) count++;
    return count;
  }, [filterUserId, filterType, filterStartDate, filterEndDate]);

  useQuickEntry(() => setOpenDialog(true));

  return (
    <Box sx={{ p: { xs: 2, sm: 3 } }}>
      <Workspace
        title="Kasa"
        count={filteredTransactions.length}
        label="Hareket tarihi"
        loading={loading}
        summary={
          <>
            <Summary
              items={[
                ['Ana kasa · güncel', currency(totalBalance)],
                ['Gelir', currency(income)],
                ['Gider', currency(expense)],
                ['Net hareket', currency(income - expense)],
              ]}
            />
            <details>
              <summary>Kullanıcı ve yatırımcı bakiyeleri · tüm dönemler</summary>
              <RecordTable
                rows={balances.map((x) => ({ ...x, id: x.userId }))}
                columns={[
                  [
                    'Kullanıcı',
                    (x) => (
                      <>
                        {x.username}
                        <small>{x.userId === MAIN_USER_ID ? 'Ana kasa' : 'Yatırımcı'}</small>
                      </>
                    ),
                  ],
                  ['Gelir', (x) => currency(x.totalIncome)],
                  ['Gider', (x) => currency(x.totalExpense)],
                  ['Bakiye', (x) => currency(x.balance)],
                  ['Kart harcamaları', (x) => currency(cardExpensesByUser[x.userId])],
                  [
                    'Cepten çıkan',
                    (x) =>
                      x.userId === MAIN_USER_ID ? '—' : currency(x.totalExpense + (cardExpensesByUser[x.userId] || 0)),
                  ],
                ]}
              />
              <Summary
                items={[
                  ['Yatırımcı geliri', currency(investorBalances.reduce((n, x) => n + x.totalIncome, 0))],
                  ['Yatırımcı gideri', currency(investorBalances.reduce((n, x) => n + x.totalExpense, 0))],
                  [
                    'Kart harcamaları',
                    currency(investorBalances.reduce((n, x) => n + (cardExpensesByUser[x.userId] || 0), 0)),
                  ],
                  ['Toplam cepten çıkan', currency(totalOutOfPocket)],
                ]}
              />
            </details>
          </>
        }
        series={[
          group(
            'Nakit akışı',
            filteredTransactions,
            (x) => (x.type === 'income' ? 'Giriş' : 'Çıkış'),
            (x) => x.amount,
          ),
          group(
            'Kullanıcıya göre net hareket',
            filteredTransactions,
            (x) => x.username,
            (x) => (x.type === 'income' ? x.amount : -x.amount),
          ),
        ]}
        filters={
          <FilterBar
            query={query}
            setQuery={setQuery}
            active={activeFilterCount}
            clear={() => {
              setFilterType('');
              setFilterUserId('');
              setFilterStartDate('');
              setFilterEndDate('');
            }}
          >
            <select aria-label="Kullanıcı" value={filterUserId} onChange={(e) => setFilterUserId(e.target.value)}>
              <option value="">Kullanıcı</option>
              {users.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.username}
                </option>
              ))}
            </select>
            <select aria-label="İşlem türü" value={filterType} onChange={(e) => setFilterType(e.target.value)}>
              <option value="">İşlem türü</option>
              <option value="income">Gelir</option>
              <option value="expense">Gider</option>
            </select>
            <input
              type="date"
              aria-label="Başlangıç tarihi"
              title="Başlangıç tarihi"
              value={filterStartDate}
              onChange={(e) => setFilterStartDate(e.target.value)}
            />
            <input
              type="date"
              aria-label="Bitiş tarihi"
              title="Bitiş tarihi"
              value={filterEndDate}
              onChange={(e) => setFilterEndDate(e.target.value)}
            />
          </FilterBar>
        }
        action={
          <Button variant="contained" onClick={() => setOpenDialog(true)}>
            ＋ Yeni hareket
          </Button>
        }
      >
        <RecordTable
          rows={filteredTransactions}
          columns={[
            ['Açıklama', (x) => x.description, (x) => x.description],
            ['Tarih', (x) => displayDate(x.createdAt), (x) => x.createdAt],
            [
              'Tür',
              (x) => (
                <span className={'bom-tag ' + (x.type === 'expense' ? 'warm' : '')}>
                  {x.type === 'income' ? 'Gelir' : 'Gider'}
                </span>
              ),
            ],
            ['Kullanıcı', (x) => x.username, (x) => x.username],
            [
              'Tutar',
              (x) => <b>{currency(x.type === 'income' ? x.amount : -x.amount)}</b>,
              (x) => (x.type === 'income' ? x.amount : -x.amount),
            ],
          ]}
          actions={(x) => x.expenseId || x.paymentId ? null : <RecordActions remove={() => x.id && handleDeleteTransaction(x.id)} />}
        />
        <Dialog className="bom-editor" open={openDialog} onClose={() => setOpenDialog(false)} maxWidth="sm" fullWidth>
          <DialogTitle sx={{ fontWeight: 600, color: theme.palette.dark[800] }}>Yeni İşlem Ekle</DialogTitle>
          <DialogContent sx={{ pt: 3 }}>
            <Form
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              form={form as any}
              schema={cashTransactionSchema}
              onSubmit={(e) => {
                e.preventDefault();
                form.handleSubmit(handleAddTransaction)();
              }}
            />
          </DialogContent>
          <DialogActions sx={{ p: 2 }}>
            <Button onClick={() => setOpenDialog(false)} color="inherit">
              İptal
            </Button>
            <Button variant="contained" onClick={form.handleSubmit(handleAddTransaction)}>
              Ekle
            </Button>
          </DialogActions>
        </Dialog>
      </Workspace>
    </Box>
  );
};

export default CashPage;
