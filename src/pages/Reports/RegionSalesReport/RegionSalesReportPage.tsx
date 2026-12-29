import { ResponsiveTable } from '../components/ResponsiveTable';
import { Workspace, group, usePeriod, FilterBar, matchesSearch } from 'src/components/Workspace';
import { periodBounds } from 'src/utils/reportPeriod';
import {
  Box,
  CircularProgress,
  Typography,
  Grid,
  Card,
  CardContent,
  Button,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
} from '@mui/material';
import { useState, useEffect } from 'react';
import { useNotice } from '@components';
import { salesService } from '../../../services/salesService';
import { customerService } from '../../../services/customerService';
import { Sale } from '../../../types/sale';
import { Customer } from '../../../types/customer';
import { formatTurkishCurrency } from '../../../utils/currency';
import { calculateRegionSalesReport } from '../utils/reportCalculations';
import { RegionSalesData } from '../types';
import { DateRangeFilter } from '../components/DateRangeFilter';
import { ReportCard } from '../components/ReportCard';
import { Download } from '@mui/icons-material';

const RegionSalesReportPage = () => {
  const notice = useNotice();

  const [loading, setLoading] = useState(false);
  const [sales, setSales] = useState<Sale[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [sourceData, setReportData] = useState<RegionSalesData[]>([]);

  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('');
  const reportData = sourceData.filter((x) => (!selected || x.city === selected) && matchesSearch(query, x.city));
  const { period } = usePeriod();
  const [startDate, setStartDate] = useState<Date | null>(() => periodBounds(period)[0]);
  const [endDate, setEndDate] = useState<Date | null>(() => periodBounds(period)[1]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [salesData, customersData] = await Promise.all([
        salesService.getAllSales(),
        customerService.getAllCustomers(),
      ]);
      setSales(salesData);
      setCustomers(customersData);
    } catch (error) {
      console.error('Rapor verileri yüklenirken hata:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Rapor verileri yüklenirken hata oluştu',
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

  useEffect(() => {
    if (sales.length > 0 && customers.length > 0) {
      const data = calculateRegionSalesReport(sales, customers, startDate || undefined, endDate || undefined);
      setReportData(data);
    }
  }, [sales, customers, startDate, endDate]);

  const totalRevenue = reportData.reduce((sum, item) => sum + item.totalRevenue, 0);
  const totalSales = reportData.reduce((sum, item) => sum + item.totalSales, 0);
  const totalCustomers = reportData.reduce((sum, item) => sum + item.customerCount, 0);

  const handleExport = () => {
    const headers = ['Şehir', 'Toplam Satış', 'Toplam Gelir', 'Müşteri Sayısı', 'Müşteri Başı Ort. Gelir'];
    const rows = reportData.map((item) => [
      item.city,
      item.totalSales,
      item.totalRevenue,
      item.customerCount,
      item.avgRevenuePerCustomer.toFixed(2),
    ]);

    const csvContent = [headers, ...rows].map((row) => row.join(',')).join('\\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `bolge-satis-raporu-${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '400px' }}>
        <CircularProgress size={60} />
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <Workspace
        title="Bölge Satış Raporu"
        action={
          <Button variant="outlined" startIcon={<Download />} onClick={handleExport} disabled={reportData.length === 0}>
            CSV İndir
          </Button>
        }
        filters={
          <FilterBar
            query={query}
            setQuery={setQuery}
            clear={() => {
              setSelected('');
              setStartDate(null);
              setEndDate(null);
            }}
            active={Number(!!selected) + Number(!!startDate) + Number(!!endDate)}
          >
            <select aria-label="Şehir" value={selected} onChange={(e) => setSelected(e.target.value)}>
              <option value="">Şehir</option>
              {selected && !sourceData.some((x) => x.city === selected) && (
                <option value={selected}>Bu dönemde kayıt yok</option>
              )}
              {sourceData.map((x) => (
                <option key={x.city} value={x.city}>
                  {x.city}
                </option>
              ))}
            </select>
            <DateRangeFilter
              startDate={startDate}
              endDate={endDate}
              onStartDateChange={setStartDate}
              onEndDateChange={setEndDate}
            />
          </FilterBar>
        }
        label="Dönem"
        count={reportData.length}
        loading={loading}
        series={[
          group(
            'Şehre göre satış',
            reportData,
            (x) => x.city,
            (x) => x.totalRevenue,
          ),
          group(
            'Müşteri sayısı',
            reportData,
            (x) => x.city,
            (x) => x.customerCount,
            false,
          ),
        ]}
        onPeriod={(p) => {
          const [start, end] = periodBounds(p);
          setStartDate(start);
          setEndDate(end);
        }}
      >
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={12} sm={6} md={4}>
            <ReportCard
              title="Toplam Gelir"
              value={totalRevenue}
              subtitle={`${reportData.length} şehir`}
              color="success"
            />
          </Grid>
          <Grid item xs={12} sm={6} md={4}>
            <ReportCard title="Toplam Satış" value={`${totalSales} adet`} subtitle="Tüm bölgeler" color="info" />
          </Grid>
          <Grid item xs={12} sm={6} md={4}>
            <ReportCard
              title="Toplam Müşteri"
              value={`${totalCustomers} müşteri`}
              subtitle="Aktif müşteriler"
              color="primary"
            />
          </Grid>
        </Grid>

        <Card>
          <CardContent>
            <Typography variant="h6" sx={{ mb: 2, fontWeight: 600 }}>
              Şehir Bazlı Satış Listesi
            </Typography>
            <TableContainer component={Paper} variant="outlined">
              <ResponsiveTable size="small">
                <TableHead>
                  <TableRow sx={{ bgcolor: 'grey.100' }}>
                    <TableCell sx={{ fontWeight: 600 }}>Şehir</TableCell>
                    <TableCell sx={{ fontWeight: 600 }} align="right">
                      Toplam Satış
                    </TableCell>
                    <TableCell sx={{ fontWeight: 600 }} align="right">
                      Toplam Gelir
                    </TableCell>
                    <TableCell sx={{ fontWeight: 600 }} align="center">
                      Müşteri Sayısı
                    </TableCell>
                    <TableCell sx={{ fontWeight: 600 }} align="right">
                      Müşteri Başı Ort.
                    </TableCell>
                    <TableCell sx={{ fontWeight: 600 }} align="right">
                      Gelir Payı
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {reportData.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} align="center" sx={{ py: 3 }}>
                        <Typography color="text.secondary">Seçilen tarih aralığında satış bulunamadı</Typography>
                      </TableCell>
                    </TableRow>
                  ) : (
                    reportData.map((item, index) => {
                      const percentage = totalRevenue > 0 ? (item.totalRevenue / totalRevenue) * 100 : 0;
                      return (
                        <TableRow key={index} hover>
                          <TableCell>
                            <Typography fontWeight={600}>{item.city}</Typography>
                          </TableCell>
                          <TableCell align="right">{item.totalSales} adet</TableCell>
                          <TableCell align="right">{formatTurkishCurrency(item.totalRevenue)}</TableCell>
                          <TableCell align="center">{item.customerCount}</TableCell>
                          <TableCell align="right">{formatTurkishCurrency(item.avgRevenuePerCustomer)}</TableCell>
                          <TableCell align="right">
                            <Typography
                              fontWeight={600}
                              color={
                                percentage > 20 ? 'success.main' : percentage > 10 ? 'info.main' : 'text.secondary'
                              }
                            >
                              %{percentage.toFixed(1)}
                            </Typography>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </ResponsiveTable>
            </TableContainer>
          </CardContent>
        </Card>
      </Workspace>
    </Box>
  );
};

export default RegionSalesReportPage;
