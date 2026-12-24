import { purchaseService } from '../../services/purchaseService';
import { Purchase } from '../../types/purchase';
import { formatTurkishCurrency as currency } from '../../utils/currency';
import { RecordTable, RecordActions } from 'src/components/shared/RecordTable';
import { Workspace, FilterBar, matchesSearch, usePeriod, group } from 'src/components/Workspace';
import { inPeriod } from 'src/utils/reportPeriod';
import { Box, Button, Dialog, DialogTitle, DialogContent, DialogActions, CircularProgress } from '@mui/material';
import { useState, useEffect, useMemo } from 'react';
import { Form, useNotice } from '@components';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { supplierSchema, supplierFilterSchema, SupplierFormData, SupplierFilterFormData } from './suppliers.validation';
import { supplierService } from '../../services/supplierService';
import { fishService } from '../../services/fishService';
import { Supplier } from '../../types/supplier';
import { Fish } from '../../types/fish';

const SuppliersPage = () => {
  const notice = useNotice();

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [fishes, setFishes] = useState<Fish[]>([]);
  const [loading, setLoading] = useState(false);

  // Supplier Dialog
  const [openDialog, setOpenDialog] = useState(false);
  const [editingSupplierId, setEditingSupplierId] = useState<string | null>(null);

  // Fish options for form
  const fishOptions = useMemo(() => fishes.map((fish) => ({ value: fish.id || '', label: fish.name })), [fishes]);

  // Filter Form
  const filterForm = useForm<SupplierFilterFormData>({
    defaultValues: { name: '', fishId: '' },
    resolver: yupResolver(supplierFilterSchema(fishOptions)),
  });

  const watchFilters = filterForm.watch();

  // Count active filters
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (watchFilters.name) count++;
    if (watchFilters.fishId) count++;
    return count;
  }, [watchFilters]);

  // Filtered suppliers based on form filters
  const [query, setQuery] = useState('');
  const { period } = usePeriod();
  const matchedRows = useMemo(() => {
    return suppliers.filter((supplier) => {
      const nameMatch = !watchFilters.name || supplier.id === watchFilters.name;
      const fishMatch = !watchFilters.fishId || supplier.fishIds?.includes(String(watchFilters.fishId));
      return nameMatch && fishMatch;
    });
  }, [suppliers, watchFilters]);
  const filteredSuppliers = useMemo(
    () =>
      matchedRows.filter(
        (r) =>
          inPeriod(r.createdAt, period) &&
          matchesSearch(
            query,
            r.name,
            r.phone,
            r.address,
            r.notes,
            ...(r.fishIds || []).map((id) => fishes.find((f) => f.id === id)?.name),
          ),
      ),
    [matchedRows, period, query, fishes],
  );

  const [purchases, setPurchases] = useState<Purchase[]>();
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    purchaseService
      .getAllPurchases()
      .then(setPurchases)
      .catch(() => setUnavailable(true));
  }, []);
  const totals = useMemo(() => {
    const result = new Map<string, number>();
    for (const x of purchases || [])
      if (x.supplierId && inPeriod(x.date, period))
        result.set(x.supplierId, (result.get(x.supplierId) || 0) + Number(x.totalCostWithShipping || 0));
    return result;
  }, [purchases, period]);
  const rows = filteredSuppliers.map((x) => ({ ...x, total: totals.get(x.id || '') || 0 }));
  // Add Supplier Form
  const addForm = useForm<SupplierFormData>({
    defaultValues: { name: '', fishIds: [], phone: '', address: '', notes: '' },
    resolver: yupResolver(supplierSchema(fishOptions)),
  });

  // Edit Supplier Form
  const editForm = useForm<SupplierFormData>({
    defaultValues: { name: '', fishIds: [], phone: '', address: '', notes: '' },
    resolver: yupResolver(supplierSchema(fishOptions)),
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [suppliersData, fishesData] = await Promise.all([
        supplierService.getAllSuppliers(),
        fishService.getAllFishes(),
      ]);
      setSuppliers(suppliersData);
      setFishes(fishesData);
    } catch (error) {
      console.error('❌ Data loading error:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Veriler yüklenirken hata oluştu',
        buttonTitle: 'Tamam',
      });
      setSuppliers([]);
      setFishes([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAddSupplier = async (values: SupplierFormData) => {
    try {
      setLoading(true);
      await supplierService.addSupplier({
        name: values.name,
        fishIds: values.fishIds.map(String),
        phone: values.phone,
        address: values.address,
        notes: values.notes,
      });

      notice({
        variant: 'success',
        title: 'Başarılı',
        message: 'Tedarikçi başarıyla eklendi',
        buttonTitle: 'Tamam',
      });

      addForm.reset();
      setOpenDialog(false);
      await loadData();
    } catch (error) {
      console.error('❌ Supplier add error:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Tedarikçi eklenirken hata oluştu',
        buttonTitle: 'Tamam',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSupplier = async (id: string) => {
    try {
      setLoading(true);
      await supplierService.deleteSupplier(id);

      notice({
        variant: 'success',
        title: 'Başarılı',
        message: 'Tedarikçi silindi',
        buttonTitle: 'Tamam',
      });

      await loadData();
    } catch (error) {
      console.error('❌ Supplier delete error:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Tedarikçi silinirken hata oluştu',
        buttonTitle: 'Tamam',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleEditSupplier = (supplier: Supplier) => {
    setEditingSupplierId(supplier.id || null);
    editForm.reset({
      name: supplier.name,
      fishIds: supplier.fishIds,
      phone: supplier.phone || '',
      address: supplier.address || '',
      notes: supplier.notes || '',
    });
    setOpenDialog(true);
  };

  const handleUpdateSupplier = async (values: SupplierFormData) => {
    if (!editingSupplierId) return;

    try {
      setLoading(true);
      await supplierService.updateSupplier(editingSupplierId, {
        name: values.name,
        fishIds: values.fishIds.map(String),
        phone: values.phone,
        address: values.address,
        notes: values.notes,
      });

      notice({
        variant: 'success',
        title: 'Başarılı',
        message: 'Tedarikçi başarıyla güncellendi',
        buttonTitle: 'Tamam',
      });

      setEditingSupplierId(null);
      editForm.reset();
      setOpenDialog(false);
      await loadData();
    } catch (error) {
      console.error('❌ Supplier update error:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Tedarikçi güncellenirken hata oluştu',
        buttonTitle: 'Tamam',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box sx={{ p: { xs: 2, sm: 3 } }}>
      <Workspace
        title="Tedarikçiler"
        label="Kayıt tarihi"
        loading={loading}
        count={rows.length}
        action={
          <Button
            variant="contained"
            onClick={() => {
              setEditingSupplierId(null);
              addForm.reset();
              setOpenDialog(true);
            }}
          >
            ＋ Yeni tedarikçi
          </Button>
        }
        filters={
          <FilterBar query={query} setQuery={setQuery} active={activeFilterCount} clear={() => filterForm.reset()}>
            <select aria-label="Tedarikçi adı" {...filterForm.register('name')}>
              <option value="">Tedarikçi adı</option>
              {suppliers.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
            <select aria-label="Balık türü" {...filterForm.register('fishId')}>
              <option value="">Balık türü</option>
              {fishOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </FilterBar>
        }
        total={unavailable ? 'Alış bilgileri alınamadı' : undefined}
        series={[
          group(
            'Tedarikçiye göre alış',
            rows.filter((x) => x.total),
            (x) => x.name,
            (x) => x.total,
          ),
          group(
            'Türe göre tedarikçi sayısı',
            rows.flatMap((x) => x.fishIds || []),
            (id) => fishes.find((f) => f.id === id)?.name,
          ),
          group(
            'Tedarikçi başına tür sayısı',
            rows,
            (x) => x.name,
            (x) => x.fishIds?.length || 0,
            false,
          ),
        ]}
      >
        <RecordTable
          rows={rows}
          columns={[
            ['Tedarikçi', (x) => <b>{x.name}</b>, (x) => x.name],
            ['Telefon', (x) => x.phone],
            ['Adres', (x) => x.address],
            [
              'Ürettiği türler',
              (x) => x.fishIds?.map((id) => fishes.find((f) => f.id === id)?.name || 'Bilinmeyen').join(', '),
            ],
            ['Notlar', (x) => x.notes],
            ['Alış', (x) => (purchases ? currency(x.total) : '—'), (x) => x.total],
          ]}
          actions={(x) => (
            <RecordActions edit={() => handleEditSupplier(x)} remove={() => x.id && handleDeleteSupplier(x.id)} />
          )}
        />
        <Dialog
          className="bom-editor"
          open={openDialog}
          onClose={() => {
            setOpenDialog(false);
            setEditingSupplierId(null);
            addForm.reset();
            editForm.reset();
          }}
          maxWidth="sm"
          fullWidth
        >
          <DialogTitle>{editingSupplierId ? 'Tedarikçi Düzenle' : 'Yeni Tedarikçi Ekle'}</DialogTitle>
          <DialogContent dividers>
            <Form form={editingSupplierId ? editForm : addForm} schema={supplierSchema(fishOptions)} />
          </DialogContent>
          <DialogActions>
            <Button
              onClick={() => {
                setOpenDialog(false);
                setEditingSupplierId(null);
                addForm.reset();
                editForm.reset();
              }}
              disabled={loading}
            >
              İptal
            </Button>
            <Button
              onClick={
                editingSupplierId
                  ? editForm.handleSubmit(handleUpdateSupplier)
                  : addForm.handleSubmit(handleAddSupplier)
              }
              variant="contained"
              disabled={loading}
            >
              {loading ? <CircularProgress size={24} /> : editingSupplierId ? 'Güncelle' : 'Ekle'}
            </Button>
          </DialogActions>
        </Dialog>
      </Workspace>
    </Box>
  );
};

export default SuppliersPage;
