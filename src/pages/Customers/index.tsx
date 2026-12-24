import { salesService } from '../../services/salesService';
import { collectionService } from '../../services/collectionService';
import { calculateCustomerCollections } from '../Dashboard/dashboard-analytics.utils';
import { Sale } from '../../types/sale';
import { Collection } from '../../types/collection';
import { formatTurkishCurrency as currency } from '../../utils/currency';
import { RecordTable, RecordActions } from 'src/components/shared/RecordTable';
import { Workspace, FilterBar, matchesSearch, usePeriod, group } from 'src/components/Workspace';
import { inPeriod } from 'src/utils/reportPeriod';
import { useQuickEntry } from '../../hooks/useQuickEntry';
import { Box, Button, Dialog, DialogTitle, DialogContent, DialogActions, useTheme } from '@mui/material';
import { useState, useEffect } from 'react';
import { Form, useNotice } from '@components';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { customerSchema, customerFilterSchema, CustomerFormData, CustomerFilterFormData } from './customers.validation';
import { customerService } from '../../services/customerService';
import { Customer } from '../../types/customer';
import { useMemo } from 'react';

const CustomersPage = () => {
  const theme = useTheme();
  const notice = useNotice();

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(false);

  // Customer Dialog
  const [openDialog, setOpenDialog] = useState(false);
  const [editingCustomerId, setEditingCustomerId] = useState<string | null>(null);

  // Filter Form
  const filterForm = useForm<CustomerFilterFormData>({
    defaultValues: { name: '', type: '', city: '' },
    resolver: yupResolver(customerFilterSchema),
  });

  const watchFilters = filterForm.watch();

  // Count active filters
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (watchFilters.name) count++;
    if (watchFilters.type) count++;
    if (watchFilters.city) count++;
    return count;
  }, [watchFilters]);

  // Filtered customers based on form filters
  const [query, setQuery] = useState('');
  const { period } = usePeriod();
  const matchedRows = useMemo(() => {
    return customers.filter((customer) => {
      const nameMatch = !watchFilters.name || customer.id === watchFilters.name;
      const typeMatch = !watchFilters.type || customer.type === watchFilters.type;
      const cityMatch = !watchFilters.city || customer.city === watchFilters.city;
      return nameMatch && typeMatch && cityMatch;
    });
  }, [customers, watchFilters]);
  const filteredCustomers = useMemo(
    () =>
      matchedRows.filter(
        (r) => inPeriod(r.createdAt, period) && matchesSearch(query, r.name, r.city, r.phone, r.type, r.notes),
      ),
    [matchedRows, period, query],
  );

  // Add Customer Form
  const addForm = useForm<CustomerFormData>({
    defaultValues: { name: '', type: 'bireysel', phone: '', city: '', notes: '' },
    resolver: yupResolver(customerSchema),
  });

  // Edit Customer Form
  const editForm = useForm<CustomerFormData>({
    defaultValues: { name: '', type: 'bireysel', phone: '', city: '', notes: '' },
    resolver: yupResolver(customerSchema),
  });

  const loadCustomers = async () => {
    setLoading(true);
    try {
      const data = await customerService.getAllCustomers();
      setCustomers(data);
    } catch (error) {
      console.error('❌ Customers loading error:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Müşteriler yüklenirken hata oluştu',
        buttonTitle: 'Tamam',
      });
      setCustomers([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCustomers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAddCustomer = async (values: CustomerFormData) => {
    try {
      setLoading(true);
      await customerService.addCustomer(values);

      notice({
        variant: 'success',
        title: 'Başarılı',
        message: 'Müşteri başarıyla eklendi',
        buttonTitle: 'Tamam',
      });

      addForm.reset();
      setOpenDialog(false);
      await loadCustomers();
    } catch (error) {
      console.error('❌ Customer add error:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Müşteri eklenirken hata oluştu',
        buttonTitle: 'Tamam',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteCustomer = async (id: string) => {
    try {
      setLoading(true);
      await customerService.deleteCustomer(id);

      notice({
        variant: 'success',
        title: 'Başarılı',
        message: 'Müşteri silindi',
        buttonTitle: 'Tamam',
      });

      await loadCustomers();
    } catch (error) {
      console.error('❌ Customer delete error:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Müşteri silinirken hata oluştu',
        buttonTitle: 'Tamam',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleEditCustomer = (customer: Customer) => {
    setEditingCustomerId(customer.id || null);
    editForm.reset({
      name: customer.name,
      type: customer.type,
      phone: customer.phone || '',
      city: customer.city || '',
      notes: customer.notes || '',
    });
    setOpenDialog(true);
  };

  const handleUpdateCustomer = async (values: CustomerFormData) => {
    if (!editingCustomerId) return;

    try {
      setLoading(true);
      await customerService.updateCustomer(editingCustomerId, values);

      notice({
        variant: 'success',
        title: 'Başarılı',
        message: 'Müşteri başarıyla güncellendi',
        buttonTitle: 'Tamam',
      });

      setEditingCustomerId(null);
      editForm.reset();
      setOpenDialog(false);
      await loadCustomers();
    } catch (error) {
      console.error('❌ Customer update error:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Müşteri güncellenirken hata oluştu',
        buttonTitle: 'Tamam',
      });
    } finally {
      setLoading(false);
    }
  };

  const getCustomerTypeLabel = (type: string) => {
    const labels: { [key: string]: string } = {
      arabacı: 'Arabacı',
      toptancı: 'Toptancı',
      alsatcı: 'Al satçı',
      petshop: 'Petshop',
      bireysel: 'Bireysel',
    };
    return labels[type] || type;
  };

  const [totals, setTotals] = useState<[Sale[], Collection[]]>();
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    Promise.all([salesService.getAllSales(), collectionService.getAllCollections()])
      .then(setTotals)
      .catch(() => setUnavailable(true));
  }, []);
  const financials = useMemo(
    () =>
      new Map(
        calculateCustomerCollections(totals?.[0].filter((x) => inPeriod(x.date, period)) || [], totals?.[1] || []).map(
          (x) => [x.customerId, x],
        ),
      ),
    [totals, period],
  );
  const rows = filteredCustomers.map((x) => ({
    ...x,
    sales: financials.get(x.id || '')?.totalSales || 0,
    due: financials.get(x.id || '')?.remaining || 0,
  }));
  useQuickEntry(() => setOpenDialog(true));

  return (
    <Box sx={{ p: { xs: 2, sm: 3 } }}>
      <Workspace
        title="Müşteriler"
        label="Kayıt tarihi"
        loading={loading}
        count={rows.length}
        action={
          <Button variant="contained" onClick={() => setOpenDialog(true)}>
            ＋ Yeni müşteri
          </Button>
        }
        filters={
          <FilterBar query={query} setQuery={setQuery} active={activeFilterCount} clear={() => filterForm.reset()}>
            <select aria-label="Müşteri adı" {...filterForm.register('name')}>
              <option value="">Müşteri adı</option>
              {customers.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
            <select aria-label="Müşteri tipi" {...filterForm.register('type')}>
              <option value="">Müşteri tipi</option>
              {[...new Set(customers.map((x) => x.type))].map((t) => (
                <option key={t} value={t}>
                  {getCustomerTypeLabel(t)}
                </option>
              ))}
            </select>
            <select aria-label="Şehir" {...filterForm.register('city')}>
              <option value="">Tüm şehirler</option>
              {[...new Set(customers.map(c=>c.city).filter(Boolean))].sort().map(city=><option key={city} value={city}>{city}</option>)}
            </select>
          </FilterBar>
        }
        total={unavailable ? 'Satış ve alacak bilgileri alınamadı' : undefined}
        series={[
          group('Şehirler', rows, (x) => x.city),
          group('Müşteri tipleri', rows, (x) => getCustomerTypeLabel(x.type)),
          group(
            'Müşteriye göre satış',
            rows.filter((x) => x.sales),
            (x) => x.name,
            (x) => x.sales,
          ),
          group(
            'Kalan alacak',
            rows.filter((x) => x.due),
            (x) => x.name,
            (x) => x.due,
          ),
        ]}
      >
        <RecordTable
          rows={rows}
          columns={[
            ['Müşteri', (x) => <b>{x.name}</b>, (x) => x.name],
            ['Tip', (x) => <span className="bom-tag">{getCustomerTypeLabel(x.type)}</span>, (x) => x.type],
            ['Telefon', (x) => x.phone],
            ['Şehir', (x) => x.city, (x) => x.city],
            ['Notlar', (x) => x.notes],
            ['Satış', (x) => (totals ? currency(x.sales) : '—'), (x) => x.sales],
            ['Alacak', (x) => (totals ? currency(x.due) : '—'), (x) => x.due],
          ]}
          actions={(x) => (
            <RecordActions edit={() => handleEditCustomer(x)} remove={() => x.id && handleDeleteCustomer(x.id)} />
          )}
        />
        <Dialog
          className="bom-editor"
          open={openDialog}
          onClose={() => {
            setOpenDialog(false);
            setEditingCustomerId(null);
            addForm.reset();
            editForm.reset();
          }}
          maxWidth="sm"
          fullWidth
        >
          <DialogTitle sx={{ fontWeight: 600, color: theme.palette.dark[800] }}>
            {editingCustomerId ? 'Müşteri Güncelle' : 'Yeni Müşteri Ekle'}
          </DialogTitle>
          <DialogContent sx={{ pt: 3 }}>
            <Form
              form={editingCustomerId ? editForm : addForm}
              schema={customerSchema}
              onSubmit={(e) => {
                e.preventDefault();
                if (editingCustomerId) {
                  editForm.handleSubmit(handleUpdateCustomer)();
                } else {
                  addForm.handleSubmit(handleAddCustomer)();
                }
              }}
            />
          </DialogContent>
          <DialogActions sx={{ p: 2 }}>
            <Button
              onClick={() => {
                setOpenDialog(false);
                setEditingCustomerId(null);
                addForm.reset();
                editForm.reset();
              }}
            >
              İptal
            </Button>
            <Button
              onClick={() => {
                if (editingCustomerId) {
                  editForm.handleSubmit(handleUpdateCustomer)();
                } else {
                  addForm.handleSubmit(handleAddCustomer)();
                }
              }}
              variant="contained"
            >
              {editingCustomerId ? 'Güncelle' : 'Ekle'}
            </Button>
          </DialogActions>
        </Dialog>
      </Workspace>
    </Box>
  );
};

export default CustomersPage;
