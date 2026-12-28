import { CollectionSaleDetail } from './CollectionSaleDetail';
import { tankService } from '../../services/tankService';
import type { Tank } from '../../types/tank';
import { customerService } from '../../services/customerService';
import { Customer } from '../../types/customer';
import { Tabs, Tab } from '@mui/material';
import { useLocation, useNavigate } from 'react-router-dom';
import { RecordTable, RecordActions } from 'src/components/shared/RecordTable';
import { displayDate, calendarDay, inDateRange } from 'src/utils/reportPeriod';
import { Workspace, FilterBar, matchesSearch, usePeriod, group, Summary } from 'src/components/Workspace';
import { inPeriod } from 'src/utils/reportPeriod';
import {
  Box,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Typography,
  useTheme,
  TextField,
} from '@mui/material';
import { useState, useEffect, useRef } from 'react';
import { useNotice } from '@components';
import { collectionService } from '../../services/collectionService';
import { salesService } from '../../services/salesService';
import { Collection } from '../../types/collection';
import { Sale } from '../../types/sale';
import { formatTurkishCurrency as currency } from '@utils';
import { oneByOne, useBulkDelete } from '../../hooks/useDelete';

interface SaleWithCollection extends Sale {
  totalCollected: number;
  remainingAmount: number;
}

const CollectionsPage = () => {
  const theme = useTheme();
  const notice = useNotice();

  const [tanks, setTanks] = useState<Tank[]>([]);
  const [allSales, setAllSales] = useState<Sale[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [salesWithCollections, setSalesWithCollections] = useState<SaleWithCollection[]>([]);
  const [loading, setLoading] = useState(false);
  const [openDialog, setOpenDialog] = useState(false);
  const [selectedSale, setSelectedSale] = useState<SaleWithCollection | null>(null);
  const [collectionAmount, setCollectionAmount] = useState<number>(0);
  const [collectionNotes, setCollectionNotes] = useState<string>('');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [filterCustomerId, setFilterCustomerId] = useState<string>('');
  const [filterStartDate, setFilterStartDate] = useState<string>('');
  const [filterEndDate, setFilterEndDate] = useState<string>('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [collectionsData, salesData, customersData, tankData] = await Promise.all([
        collectionService.getAllCollections(),
        salesService.getAllSales(),
        customerService.getAllCustomers().catch(() => []),
        tankService.getAllTanks().catch(() => []),
      ]);

      setTanks(tankData);
      setCollections(collectionsData);
      setAllSales(salesData);
      setCustomers(customersData);

      // Satışları tahsilatlarla birleştir
      const salesWithCollectionsData: SaleWithCollection[] = salesData.map((sale) => {
        const saleCollections = collectionsData.filter((c) => c.saleId === sale.id);
        const totalCollected = saleCollections.reduce((sum, c) => sum + c.collectedAmount, 0);
        const remainingAmount = sale.total - totalCollected;

        return {
          ...sale,
          totalCollected,
          remainingAmount,
        };
      });

      // Sadece alacağı olanları filtrele
      const receivables = salesWithCollectionsData.filter((s) => s.remainingAmount > 0);
      setSalesWithCollections(receivables);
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

  const paymentOperation = useRef('');
  const handleOpenPartialPayment = (sale: SaleWithCollection) => {
    paymentOperation.current = crypto.randomUUID();
    setSelectedSale(sale);
    setCollectionAmount(0);
    setCollectionNotes('');
    setOpenDialog(true);
  };

  const handleOpenFullPayment = (sale: SaleWithCollection) => {
    paymentOperation.current = crypto.randomUUID();
    setSelectedSale(sale);
    setCollectionAmount(sale.remainingAmount);
    setCollectionNotes('Tam Tahsilat');
    setOpenDialog(true);
  };

  const handleAddCollection = async () => {
    if (loading) return;
    if (!selectedSale || collectionAmount <= 0) {
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Lütfen geçerli bir tutar giriniz',
        buttonTitle: 'Tamam',
      });
      return;
    }

    if (collectionAmount > selectedSale.remainingAmount) {
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Tahsilat tutarı kalan tutardan fazla olamaz',
        buttonTitle: 'Tamam',
      });
      return;
    }

    try {
      setLoading(true);
      await collectionService.addCollection(
        {
          saleId: selectedSale.id || '',
          customerId: selectedSale.customerId,
          customerName: selectedSale.customerName,
          saleTotal: selectedSale.total,
          collectedAmount: collectionAmount,
          date: new Date(),
          notes: collectionNotes,
        },
        paymentOperation.current,
      );

      notice({
        variant: 'success',
        title: 'Başarılı',
        message: 'Tahsilat başarıyla kaydedildi ve kasaya eklendi',
        buttonTitle: 'Tamam',
      });

      setOpenDialog(false);
      setSelectedSale(null);
      await loadData();
    } catch (error) {
      console.error('❌ Collection add error:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: error instanceof Error ? error.message : 'Tahsilat eklenirken hata oluştu',
        buttonTitle: 'Tamam',
      });
    } finally {
      setLoading(false);
    }
  };

  const bulkDelete = useBulkDelete<Collection>(
    (x) => x.customerName,
    oneByOne((id) => collectionService.deleteCollection(id)),
    loadData,
  );

  // Filtered sales with collections
  const [query, setQuery] = useState('');
  const { period } = usePeriod();
  const [history, setHistory] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if (!location.state?.saleId) return;
    const sale = salesWithCollections.find((x) => x.id === location.state.saleId);
    if (sale) {
      paymentOperation.current = crypto.randomUUID();
      setSelectedSale(sale);
      setCollectionAmount(0);
      setCollectionNotes('');
      setOpenDialog(true);
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location, navigate, salesWithCollections]);
  const customerOptions = new Map<string, string>();
  const customerKey = (x: Sale | Collection) => x.customerId || 'legacy:' + x.customerName;
  for (const x of [...collections, ...salesWithCollections]) {
    if (x.customerName) customerOptions.set(customerKey(x), x.customerName);
  }
  for (const c of customers) if (c.id) customerOptions.set(c.id, c.name);
  const matches = (x: Sale | Collection) =>
    inPeriod(x.date, period) &&
    inDateRange(x.date, filterStartDate, filterEndDate) &&
    (!filterCustomerId || customerKey(x) === filterCustomerId) &&
    matchesSearch(query, x.customerName, x.notes);
  const filteredSalesWithCollections = salesWithCollections.filter(matches);
  const visiblePayments = collections.filter(matches);
  const totalCollected = visiblePayments.reduce((sum, c) => sum + Number(c.collectedAmount), 0);
  const totalReceivables = filteredSalesWithCollections.reduce((sum, x) => sum + x.remainingAmount, 0);
  return (
    <Box sx={{ p: 3 }}>
      <Workspace
        title="Tahsilatlar"
        count={history ? visiblePayments.length : filteredSalesWithCollections.length}
        label={history ? 'Tahsilat tarihi' : 'Satış tarihi'}
        loading={loading}
        tabs={
          <Tabs value={Number(history)} onChange={(_, v) => setHistory(v === 1)} aria-label="Tahsilat işlemleri">
            <Tab label="Açık alacaklar" />
            <Tab label="Tahsilat geçmişi" />
          </Tabs>
        }
        summary={
          <Summary
            items={[
              ['Toplam tahsilat', currency(totalCollected)],
              ['Toplam alacak', currency(totalReceivables)],
            ]}
          />
        }
        series={
          history
            ? [
                group(
                  'Müşteriye göre tahsilat',
                  visiblePayments,
                  (x) => x.customerName,
                  (x) => x.collectedAmount,
                ),
              ]
            : [
                group(
                  'Müşteriye göre alacak',
                  filteredSalesWithCollections,
                  (x) => x.customerName,
                  (x) => x.remainingAmount,
                ),
              ]
        }
        filters={
          <FilterBar
            query={query}
            setQuery={setQuery}
            active={[filterCustomerId, filterStartDate, filterEndDate].filter(Boolean).length}
            clear={() => {
              setFilterCustomerId('');
              setFilterStartDate('');
              setFilterEndDate('');
            }}
          >
            <select aria-label="Müşteri" value={filterCustomerId} onChange={(e) => setFilterCustomerId(e.target.value)}>
              <option value="">Tüm müşteriler</option>
              {[...customerOptions]
                .sort((a, b) => a[1].localeCompare(b[1], 'tr'))
                .map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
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
      >
        {history ? (
          <RecordTable
            rows={visiblePayments}
            columns={[
              ['Müşteri', (x) => x.customerName, (x) => x.customerName],
              ['Tarih', (x) => displayDate(x.date), (x) => calendarDay(x.date)],
              ['Satış toplamı', (x) => currency(x.saleTotal), (x) => x.saleTotal],
              ['Tahsilat', (x) => <b>{currency(x.collectedAmount)}</b>, (x) => x.collectedAmount],
              ['Not', (x) => x.notes],
            ]}
            actions={(x) => <RecordActions remove={() => bulkDelete.remove([x])} />}
            bulk={bulkDelete}
            detail={(x) => <CollectionSaleDetail sale={allSales.find((sale) => sale.id === x.saleId)} tanks={tanks} />}
          />
        ) : (
          <RecordTable
            rows={filteredSalesWithCollections}
            detail={(x) => <CollectionSaleDetail sale={x} tanks={tanks} />}
            columns={[
              [
                'Müşteri',
                (x) => (
                  <>
                    {x.customerName}
                    <small>{x.notes}</small>
                  </>
                ),
                (x) => x.customerName,
              ],
              ['Tarih', (x) => displayDate(x.date), (x) => calendarDay(x.date)],
              ['Satış toplamı', (x) => currency(x.total), (x) => x.total],
              ['Tahsil edilen', (x) => currency(x.totalCollected), (x) => x.totalCollected],
              ['Kalan', (x) => <b>{currency(x.remainingAmount)}</b>, (x) => x.remainingAmount],
            ]}
            actions={(x) => (
              <>
                <Button onClick={() => handleOpenPartialPayment(x)}>Kısmi tahsilat</Button>
                <Button onClick={() => handleOpenFullPayment(x)}>Tam tahsilat</Button>
              </>
            )}
          />
        )}
        <Dialog className="bom-editor" open={openDialog} onClose={() => setOpenDialog(false)} maxWidth="sm" fullWidth>
          <DialogTitle sx={{ fontWeight: 600, color: theme.palette.dark[800] }}>
            Tahsilat Ekle - {selectedSale?.customerName}
          </DialogTitle>
          <DialogContent sx={{ pt: 3 }}>
            <Box sx={{ mb: 2 }}>
              <Typography variant="body2" color="text.secondary">
                Satış Toplamı: {currency(selectedSale?.total)}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Tahsil Edilen: {currency(selectedSale?.totalCollected)}
              </Typography>
              <Typography variant="body1" sx={{ fontWeight: 600, color: theme.palette.warning.main }}>
                Kalan Tutar: {currency(selectedSale?.remainingAmount)}
              </Typography>
            </Box>

            <TextField
              fullWidth
              label="Tahsilat Tutarı"
              type="number"
              value={collectionAmount}
              onChange={(e) => setCollectionAmount(Number(e.target.value))}
              sx={{ mb: 2 }}
              inputProps={{ min: 0, max: selectedSale?.remainingAmount, step: 0.01 }}
            />

            <TextField
              fullWidth
              label="Not"
              multiline
              rows={3}
              value={collectionNotes}
              onChange={(e) => setCollectionNotes(e.target.value)}
            />
          </DialogContent>
          <DialogActions sx={{ p: 2 }}>
            <Button
              onClick={() => {
                setOpenDialog(false);
                setSelectedSale(null);
              }}
              color="inherit"
            >
              İptal
            </Button>
            <Button variant="contained" onClick={handleAddCollection} disabled={loading}>
              Tahsilat Ekle
            </Button>
          </DialogActions>
        </Dialog>
      </Workspace>
    </Box>
  );
};

export default CollectionsPage;

