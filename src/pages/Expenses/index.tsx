import { useExpenseCategories } from '../../hooks/useExpenseCategories';
import { categoryKey, categoryLabel as labelCategory, categoryFilters } from '../../utils/expenseCategories';
import { Link } from 'react-router-dom';
import { Alert } from '@mui/material';
import { customerService } from '../../services/customerService';
import { Customer } from '../../types/customer';
import { RecordTable, RecordActions } from 'src/components/shared/RecordTable';
import { displayDate, calendarMonth, calendarDay } from 'src/utils/reportPeriod';
import { Workspace, FilterBar, matchesSearch, usePeriod, group } from 'src/components/Workspace';
import { inPeriod } from 'src/utils/reportPeriod';
import { useQuickEntry } from '../../hooks/useQuickEntry';
import { dayNumber } from '../../utils/reportPeriod';
import { formatTurkishCurrency as currency } from '../../utils/currency';
import { Box, Button, Dialog, DialogTitle, DialogContent, DialogActions, useTheme } from '@mui/material';
import { useState, useEffect, useMemo } from 'react';
import { Form, useNotice } from '@components';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import {
  paymentTypeOptions,
  createExpenseSchema,
  createExpenseFilterSchema,
  ExpenseFormData,
} from './expenses.validation';
import { expenseService } from '../../services/expenseService';
import { Expense } from '../../types/expense';
import { userService } from '../../services/userService';
import { User } from '../../types/user';

const ExpensesPage = () => {
  const theme = useTheme();
  const notice = useNotice();

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);
  const [openDialog, setOpenDialog] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);

  const catalog = useExpenseCategories();
  const activeOptions = useMemo(
    () => catalog.categories.filter((c) => c.isActive).map((c) => ({ id: c.name, name: c.name })),
    [catalog.categories],
  );
  const filterOptions = useMemo(
    () =>
      categoryFilters(
        activeOptions,
        expenses.map((e) => e.category),
      ),
    [activeOptions, expenses],
  );
  const editOptions = useMemo(() => {
    const current = expenses.find((e) => e.id === editingExpenseId)?.category;
    return current && !activeOptions.some((c) => c.id === current)
      ? [...activeOptions, { id: current, name: labelCategory(current) + ' (eski kayıt)' }]
      : activeOptions;
  }, [activeOptions, expenses, editingExpenseId]);
  // Load users
  useEffect(() => {
    const loadUsers = async () => {
      try {
        const data = await userService.getAllUsers();
        setUsers(data);
      } catch (error) {
        console.error('❌ Users loading error:', error);
      }
    };
    loadUsers();
    customerService
      .getAllCustomers()
      .then(setCustomers)
      .catch((e) => console.error('Müşteri listesi alınamadı', e));
  }, []);

  // Create dynamic schema with user options
  const expenseSchema = useMemo(() => {
    const userOptions = users.map((user) => ({ id: user.id, name: user.username }));
    return createExpenseSchema(
      userOptions,
      customers.filter((c) => c.id).map((c) => ({ id: c.id!, name: c.name })),
      editOptions,
    );
  }, [users, customers, editOptions]);

  // Create filter schema with user options
  const expenseFilterSchema = useMemo(() => {
    const userOptions = users.map((user) => ({ id: user.id, name: user.username }));
    return createExpenseFilterSchema(userOptions, filterOptions);
  }, [users, filterOptions]);

  // Filter Form
  const filterForm = useForm({
    defaultValues: { relatedPartyId: '', category: '', paymentType: '', userId: '', startDate: '', endDate: '' },
    resolver: yupResolver(expenseFilterSchema),
  });

  const relatedPartyId = filterForm.watch('relatedPartyId');
  const filterCategory = filterForm.watch('category');
  const filterPaymentType = filterForm.watch('paymentType');
  const filterUserId = filterForm.watch('userId');
  const filterStartDate = filterForm.watch('startDate');
  const filterEndDate = filterForm.watch('endDate');

  // Count active filters
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filterCategory) count++;
    if (relatedPartyId) count++;
    if (filterPaymentType) count++;
    if (filterUserId) count++;
    if (filterStartDate) count++;
    if (filterEndDate) count++;
    return count;
  }, [relatedPartyId, filterCategory, filterPaymentType, filterUserId, filterStartDate, filterEndDate]);

  // Filtered expenses based on form filters
  const [query, setQuery] = useState('');
  const { period } = usePeriod();
  const matchedRows = useMemo(() => {
    let filtered = [...expenses];

    if (relatedPartyId) filtered = filtered.filter((x) => x.relatedPartyId === relatedPartyId);
    // Filter by category
    if (filterCategory) {
      filtered = filtered.filter((expense) => categoryKey(expense.category) === filterCategory);
    }

    // Filter by payment type
    if (filterPaymentType) {
      filtered = filtered.filter((expense) => expense.paymentType === filterPaymentType);
    }

    // Filter by user
    if (filterUserId) {
      filtered = filtered.filter((expense) => expense.userId === filterUserId);
    }

    // Filter by start date
    if (filterStartDate) {
      filtered = filtered.filter((expense) => {
        const expenseDate =
          expense.date && typeof expense.date === 'object' && 'toDate' in expense.date
            ? (expense.date as { toDate: () => Date }).toDate()
            : new Date(expense.date as unknown as string);
        return dayNumber(expenseDate) >= dayNumber(filterStartDate);
      });
    }

    // Filter by end date
    if (filterEndDate) {
      filtered = filtered.filter((expense) => {
        const expenseDate =
          expense.date && typeof expense.date === 'object' && 'toDate' in expense.date
            ? (expense.date as { toDate: () => Date }).toDate()
            : new Date(expense.date as unknown as string);
        return dayNumber(expenseDate) <= dayNumber(filterEndDate);
      });
    }

    return filtered;
  }, [expenses, relatedPartyId, filterCategory, filterPaymentType, filterUserId, filterStartDate, filterEndDate]);
  const filteredExpenses = useMemo(
    () =>
      matchedRows.filter(
        (r) =>
          inPeriod(r.date, period) &&
          matchesSearch(
            query,
            r.description,
            r.category,
            r.userName,
            r.paymentType,
            customers.find((c) => c.id === r.relatedPartyId)?.name,
          ),
      ),
    [matchedRows, period, query, customers],
  );

  // Add Form
  const addForm = useForm<ExpenseFormData>({
    defaultValues: {
      date: calendarDay(new Date()),
      relatedPartyId: '',
      category: '',
      amount: 0,
      paymentType: '',
      userId: '',
      description: '',
    },
    resolver: yupResolver(expenseSchema),
  });

  // Edit Form
  const editForm = useForm<ExpenseFormData>({
    defaultValues: {
      date: calendarDay(new Date()),
      relatedPartyId: '',
      category: '',
      amount: 0,
      paymentType: '',
      userId: '',
      description: '',
    },
    resolver: yupResolver(expenseSchema),
  });

  // Update form resolver when schema changes
  useEffect(() => {
    addForm.clearErrors();
    editForm.clearErrors();
  }, [expenseSchema, addForm, editForm]);

  const loadExpenses = async () => {
    setLoading(true);
    try {
      const data = await expenseService.getAllExpenses();
      setExpenses(data);
    } catch (error) {
      console.error('❌ Expenses loading error:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Giderler yüklenirken hata oluştu',
        buttonTitle: 'Tamam',
      });
      setExpenses([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadExpenses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDeleteExpense = async (id: string) => {
    try {
      setLoading(true);
      await expenseService.deleteExpense(id);

      notice({
        variant: 'success',
        title: 'Başarılı',
        message: 'Gider silindi',
        buttonTitle: 'Tamam',
      });

      await loadExpenses();
    } catch (error) {
      console.error('❌ Expense delete error:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Gider silinirken hata oluştu',
        buttonTitle: 'Tamam',
      });
    } finally {
      setLoading(false);
    }
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handleAddExpense = async (values: any) => {
    try {
      if (catalog.error || catalog.loading || !activeOptions.some((c) => c.id === values.category))
        throw Error('Aktif gider kategorisi seçin.');
      setLoading(true);
      const selectedUser = users.find((u) => u.id === values.userId);
      await expenseService.addExpense({
        date: new Date(values.date),
        relatedPartyId: values.relatedPartyId || '',
        category: values.category,
        amount: Number(values.amount),
        description: values.description || '',
        paymentType: values.paymentType || '',
        userId: values.userId,
        userName: selectedUser?.username || '',
      });

      notice({
        variant: 'success',
        title: 'Başarılı',
        message: 'Gider başarıyla eklendi',
        buttonTitle: 'Tamam',
      });

      addForm.reset();
      setOpenDialog(false);
      await loadExpenses();
    } catch (error) {
      console.error('❌ Expense add error:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Gider eklenirken hata oluştu',
        buttonTitle: 'Tamam',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleEditExpense = (expense: Expense) => {
    setEditingExpenseId(expense.id || null);
    const date = expense.date?.toDate ? expense.date.toDate() : new Date();
    editForm.reset({
      date: calendarDay(date),
      relatedPartyId: expense.relatedPartyId || '',
      category: expense.category,
      amount: expense.amount,
      paymentType: expense.paymentType || '',
      userId: expense.userId || '',
      description: expense.description || '',
    });
    setOpenDialog(true);
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handleUpdateExpense = async (values: any) => {
    if (!editingExpenseId) return;

    try {
      setLoading(true);
      const selectedUser = users.find((u) => u.id === values.userId);
      await expenseService.updateExpense(editingExpenseId, {
        date: new Date(values.date),
        relatedPartyId: values.relatedPartyId || '',
        category: values.category,
        amount: Number(values.amount),
        description: values.description || '',
        paymentType: values.paymentType || '',
        userId: values.userId,
        userName: selectedUser?.username || '',
      });

      notice({
        variant: 'success',
        title: 'Başarılı',
        message: 'Gider başarıyla güncellendi',
        buttonTitle: 'Tamam',
      });

      setEditingExpenseId(null);
      editForm.reset();
      setOpenDialog(false);
      await loadExpenses();
    } catch (error) {
      console.error('❌ Expense update error:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Gider güncellenirken hata oluştu',
        buttonTitle: 'Tamam',
      });
    } finally {
      setLoading(false);
    }
  };

  const categoryLabel = (x: Expense) =>
    activeOptions.find((o) => categoryKey(o.id) === categoryKey(x.category))?.name || labelCategory(x.category);
  const paymentLabel = (x: Expense) => paymentTypeOptions.find((o) => o.id === x.paymentType)?.name || x.paymentType;
  const expenseTotal = filteredExpenses.reduce((n, x) => n + Number(x.amount), 0);
  useQuickEntry(() => setOpenDialog(true));

  return (
    <Box sx={{ p: { xs: 2, sm: 3 } }}>
      {!catalog.loading && (catalog.error || !activeOptions.length) && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Gider kategorileri {catalog.error ? 'okunamadı' : 'henüz tanımlı değil'}.{' '}
          <Link to="/expense-categories">Gider kategorilerini yönet</Link>
        </Alert>
      )}
      <Workspace
        title="Giderler"
        label="Gider tarihi"
        loading={loading}
        count={filteredExpenses.length}
        total={'Toplam ' + currency(expenseTotal)}
        series={[
          group('Kategoriye göre gider', filteredExpenses, categoryLabel, (x) => x.amount),
          group(
            'Aylık giderler',
            filteredExpenses,
            (x) => calendarMonth(x.date),
            (x) => x.amount,
          ),
          group('Ödeme tipi', filteredExpenses, paymentLabel, (x) => x.amount),
          group(
            'Kullanıcı giderleri',
            filteredExpenses,
            (x) => x.userName,
            (x) => x.amount,
          ),
        ]}
        action={
          <Button
            variant="contained"
            disabled={catalog.loading || !!catalog.error || !activeOptions.length}
            onClick={() => setOpenDialog(true)}
          >
            ＋ Yeni gider
          </Button>
        }
        filters={
          <FilterBar query={query} setQuery={setQuery} active={activeFilterCount} clear={() => filterForm.reset()}>
            <select aria-label="Müşteri" {...filterForm.register('relatedPartyId')}>
              <option value="">Tüm müşteriler</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select aria-label="Kategori" {...filterForm.register('category')}>
              <option value="">Kategori</option>
              {filterOptions.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
            <select aria-label="Ödeme tipi" {...filterForm.register('paymentType')}>
              <option value="">Ödeme tipi</option>
              {paymentTypeOptions.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
            <select aria-label="Kullanıcı" {...filterForm.register('userId')}>
              <option value="">Kullanıcı</option>
              {users.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.username}
                </option>
              ))}
            </select>
            <input
              aria-label="Başlangıç tarihi"
              title="Başlangıç tarihi"
              type="date"
              {...filterForm.register('startDate')}
            />
            <input aria-label="Bitiş tarihi" title="Bitiş tarihi" type="date" {...filterForm.register('endDate')} />
          </FilterBar>
        }
      >
        <RecordTable
          rows={filteredExpenses}
          columns={[
            ['Açıklama', (x) => x.description || '—', (x) => x.description],
            ['Tarih', (x) => displayDate(x.date), (x) => calendarDay(x.date)],
            ['Kategori', (x) => <span className="bom-tag warm">{categoryLabel(x)}</span>, categoryLabel],
            ['Müşteri', (x) => customers.find((c) => c.id === x.relatedPartyId)?.name || '—'],
            ['Ödeme', paymentLabel],
            ['Kullanıcı', (x) => x.userName, (x) => x.userName],
            ['Tutar', (x) => <b>{currency(x.amount)}</b>, (x) => x.amount],
          ]}
          actions={(x) => (
            <RecordActions edit={() => handleEditExpense(x)} remove={() => x.id && handleDeleteExpense(x.id)} />
          )}
        />
        <Dialog
          className="bom-editor"
          open={openDialog}
          onClose={() => {
            setOpenDialog(false);
            setEditingExpenseId(null);
            addForm.reset();
            editForm.reset();
          }}
          maxWidth="sm"
          fullWidth
        >
          <DialogTitle sx={{ fontWeight: 600, color: theme.palette.dark[800] }}>
            {editingExpenseId ? 'Gider Güncelle' : 'Yeni Gider Ekle'}
          </DialogTitle>
          <DialogContent sx={{ pt: 3 }}>
            <Form
              key={`expense-form-${users.length}-${editingExpenseId || 'new'}`}
              form={editingExpenseId ? editForm : addForm}
              schema={expenseSchema}
              onSubmit={(e) => {
                e.preventDefault();
                if (editingExpenseId) {
                  editForm.handleSubmit(handleUpdateExpense)();
                } else {
                  addForm.handleSubmit(handleAddExpense)();
                }
              }}
            />
          </DialogContent>
          <DialogActions sx={{ p: 2 }}>
            <Button
              onClick={() => {
                setOpenDialog(false);
                setEditingExpenseId(null);
                addForm.reset();
                editForm.reset();
              }}
            >
              İptal
            </Button>
            <Button
              onClick={() => {
                if (editingExpenseId) {
                  editForm.handleSubmit(handleUpdateExpense)();
                } else {
                  addForm.handleSubmit(handleAddExpense)();
                }
              }}
              disabled={
                loading ||
                catalog.loading ||
                !!catalog.error ||
                (!editingExpenseId && !activeOptions.length) ||
                addForm.formState.isSubmitting ||
                editForm.formState.isSubmitting
              }
              variant="contained"
            >
              {editingExpenseId ? 'Güncelle' : 'Ekle'}
            </Button>
          </DialogActions>
        </Dialog>
      </Workspace>
    </Box>
  );
};

export default ExpensesPage;
