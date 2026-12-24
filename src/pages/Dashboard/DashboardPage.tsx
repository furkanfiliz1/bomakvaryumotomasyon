import {
  Box,
  CircularProgress,
  Grid,
  Menu,
  Button,
  MenuItem,
  Typography,
  useTheme,
  Fade,
  Tabs,
  Tab,
  Alert,
} from '@mui/material';
import { calendarMonth, inPeriod } from '../../utils/reportPeriod';
import { PeriodPicker, usePeriod, Summary, group, Breakdown } from '../../components/Workspace';
import { useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { useNotice } from '@components';
import { salesService } from '../../services/salesService';
import { purchaseService } from '../../services/purchaseService';
import { fishService } from '../../services/fishService';
import { expenseService } from '../../services/expenseService';
import { collectionService } from '../../services/collectionService';
import { cashService } from '../../services/cashService';
import { tankService } from '../../services/tankService';
import { Sale } from '../../types/sale';
import { Purchase } from '../../types/purchase';
import { Fish } from '../../types/fish';
import { Expense } from '../../types/expense';
import { Collection } from '../../types/collection';
import { CashTransaction } from '../../types/cash';
import { Tank, TankStock } from '../../types/tank';
import { formatTurkishCurrency } from '../../utils/currency';

// Analytics utilities
import {
  calculateMonthlyRevenue,
  calculateCategoryExpenses,
  calculateCustomerCollections,
  calculateDashboardStats,
  getTopProducts,
  getRecentActivities,
} from './dashboard-analytics.utils';

// Components
import { StatCard } from './components/StatCard';
import { MonthlyTrendChart } from './components/MonthlyTrendChart';
import { ExpenseCategoryChart } from './components/ExpenseCategoryChart';
import { ExpenseCategorySummary } from './components/ExpenseCategorySummary';
import { CustomerCollectionChart } from './components/CustomerCollectionChart';
import { ProfitMarginChart } from './components/ProfitMarginChart';
import { TopProductsChart } from './components/TopProductsChart';
import { RecentActivitiesList } from './components/RecentActivitiesList';
import { TankOverview } from './components/TankOverview';
import { TankStockDistribution } from './components/TankStockDistribution';
import { TopFishSalesList } from './components/TopFishSalesList';

const DashboardPage = () => {
  const theme = useTheme();
  const notice = useNotice();

  const [loading, setLoading] = useState(false);
  const [allSales, setSales] = useState<Sale[]>([]);
  const [allPurchases, setPurchases] = useState<Purchase[]>([]);
  const [fishes, setFishes] = useState<Fish[]>([]);
  const [allExpenses, setExpenses] = useState<Expense[]>([]);
  const [allCollections, setCollections] = useState<Collection[]>([]);
  const [cashTransactions, setCashTransactions] = useState<CashTransaction[]>([]);
  const [tanks, setTanks] = useState<Tank[]>([]);
  const [allStocks, setTankStocks] = useState<TankStock[]>([]);

  const navigate = useNavigate();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const { period } = usePeriod();
  const [section, setSection] = useState('overview');
  const sales = allSales.filter((x) => inPeriod(x.date, period));
  const purchases = allPurchases.filter((x) => inPeriod(x.date, period));
  const expenses = allExpenses.filter((x) => inPeriod(x.date, period));
  const collections = allCollections.filter((x) => inPeriod(x.date, period));
  const tankStocks = allStocks.filter((x) => inPeriod(x.lastUpdated, period));
  const exact = tankStocks.filter((x) => !x.estimated);
  const estimates = tankStocks.filter((x) => x.estimated);
  const quantity = (list: TankStock[]) => list.reduce((n, x) => n + Number(x.quantity), 0).toLocaleString('tr-TR');
  const occupied = new Set(tankStocks.filter((x) => x.quantity > 0).map((x) => x.tankId)).size;
  const inventory = section === 'stock' || section === 'production';
  const collected = collections.reduce((sum, item) => sum + Number(item.collectedAmount || 0), 0);
  const hasActivity = sales.length + purchases.length + expenses.length + collections.length > 0;

  const loadData = async () => {
    setLoading(true);
    try {
      const [salesData, purchasesData, fishesData, expensesData, collectionsData, cashData, tanksData, tankStocksData] =
        await Promise.all([
          salesService.getAllSales(),
          purchaseService.getAllPurchases(),
          fishService.getAllFishes(),
          expenseService.getAllExpenses(),
          collectionService.getAllCollections(),
          cashService.getAllTransactions(),
          tankService.getAllTanks(),
          tankService.getAllTankStocks(),
        ]);
      setSales(salesData);
      setPurchases(purchasesData);
      setFishes(fishesData);
      setExpenses(expensesData);
      setCollections(collectionsData);
      setCashTransactions(cashData);
      setTanks(tanksData);
      setTankStocks(tankStocksData);
    } catch (error) {
      console.error('Dashboard verileri yüklenirken hata:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Dashboard verileri yüklenirken hata oluştu',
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

  // Hesaplamalar
  const stats = calculateDashboardStats(sales, purchases, expenses, collections, fishes, cashTransactions, tankStocks);
  const keys = new Set(
    [...sales, ...purchases, ...expenses, ...collections].map((x) => calendarMonth(x.date)).filter(Boolean),
  );
  const years = [...new Set(Array.from(keys, (k) => Number(k.slice(0, 4))))].sort();
  const monthlyRevenue = years.flatMap((year) =>
    calculateMonthlyRevenue(sales, purchases, expenses, collections, year)
      .map((r, i) => ({ ...r, month: r.month + ' ' + year, key: year + '-' + String(i + 1).padStart(2, '0') }))
      .filter((r) => keys.has(r.key)),
  );
  const profitMargins = monthlyRevenue.map((r) => ({
    period: r.month,
    revenue: r.sales,
    cost: r.purchases + r.expenses,
    profit: r.profit,
    margin: r.sales ? (100 * r.profit) / r.sales : 0,
  }));

  const categoryExpenses = calculateCategoryExpenses(expenses);
  const customerCollections = calculateCustomerCollections(sales, collections);

  const topProducts = getTopProducts(sales, fishes, 5);

  const allFishSales = getTopProducts(sales, fishes, 9999); // Tüm balıklar
  const recentActivities = getRecentActivities(sales, purchases, expenses, collections, 5);

  // Kendi üretim ve al-sat balıkları ayırma
  const ownProductionFish = allFishSales.filter((fish) => fish.saleType === 'own-production');
  const resaleFish = allFishSales.filter((fish) => fish.saleType === 'resale');

  // Kendi üretim toplamları
  const ownProductionTotalSales = ownProductionFish.reduce((sum, fish) => sum + fish.totalAmount, 0);

  // Al-sat toplamları
  const resaleTotalSales = resaleFish.reduce((sum, fish) => sum + fish.totalAmount, 0);
  const resaleTotalProfit = resaleFish.reduce((sum, fish) => sum + fish.totalProfit, 0);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '400px' }}>
        <CircularProgress size={60} />
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <div className="bom-heading">
        <div>
          <Typography variant="h4" fontWeight={700} color={theme.palette.dark[800]}>
            Genel bakış
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {inventory ? 'Son güncellemeye göre stok kayıtları' : 'Bom Akvaryum · İşletme özeti'}
          </Typography>
        </div>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <PeriodPicker label={inventory ? 'Son güncelleme' : 'Dönem'} />
          <Button variant="contained" onClick={(e) => setAnchor(e.currentTarget)}>
            + Hızlı işlem
          </Button>
          <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
            {Object.entries({
              '/sales': 'Satış yap',
              '/collections': 'Tahsilat al',
              '/expenses': 'Gider ekle',
              '/purchases': 'Alış gir',
              '/cash': 'Kasa hareketi',
              '/tank-stocks': 'Stok ekle',
              '/customers': 'Müşteri ekle',
            }).map(([url, label]) => (
              <MenuItem
                key={url}
                onClick={() => {
                  setAnchor(null);
                  navigate(url, { state: { bomCreate: url !== '/collections' } });
                }}
              >
                {label}
              </MenuItem>
            ))}
          </Menu>
        </Box>
      </div>
      <Fade in timeout={500}>
        <Box>
          <Tabs
            value={section}
            onChange={(_, next) => setSection(next)}
            variant="scrollable"
            sx={{ mb: 3 }}
            aria-label="Gösterge paneli"
          >
            <Tab value="overview" label="Özet" />
            <Tab value="details" label="Finans" />
            <Tab value="stock" label="Stok" />
            <Tab value="production" label="Üretim" />
          </Tabs>
          {!inventory && !hasActivity && (
            <Alert severity="info" sx={{ mb: 2 }}>
              Seçili dönemde satış, alış, gider veya tahsilat kaydı yok.
            </Alert>
          )}
          {section === 'overview' && (
            <>
              <Grid container spacing={3} sx={{ mb: 3 }}>
                <Grid item xs={12} sm={6} md={3}>
                  <StatCard
                    title="Toplam Satış Geliri"
                    value={formatTurkishCurrency(stats.totalRevenue)}
                    subtitle={`${stats.salesCount} satış`}
                    icon="revenue"
                    color="success"
                  />
                </Grid>
                <Grid item xs={12} sm={6} md={3}>
                  <StatCard
                    title="Tahsilat"
                    value={formatTurkishCurrency(collected)}
                    subtitle={`${stats.collectionCount} tahsilat`}
                    icon="sales"
                    color="success"
                  />
                </Grid>
                <Grid item xs={12} sm={6} md={3}>
                  <StatCard
                    title="Toplam Gider"
                    value={formatTurkishCurrency(stats.totalExpensesOnly)}
                    subtitle={`${stats.expenseCount} gider`}
                    icon="expense"
                    color="error"
                  />
                </Grid>
                <Grid item xs={12} sm={6} md={3}>
                  <StatCard
                    title="Ana kasa"
                    value={formatTurkishCurrency(stats.totalCashBalance)}
                    subtitle="Tüm dönemler"
                    icon="cash"
                    color="info"
                  />
                </Grid>
              </Grid>
              <Grid container spacing={2} mb={3}>
                <Grid item xs={12} md={8}>
                  {monthlyRevenue.length > 0 ? (
                    <MonthlyTrendChart data={monthlyRevenue} />
                  ) : (
                    <Alert severity="info">Grafik için dönem kaydı yok.</Alert>
                  )}
                </Grid>
                <Grid item xs={12} md={4}>
                  <div className="bom-water">
                    <h3>Üretim özeti</h3>
                    <strong>{quantity(exact)}</strong> Net stok · ≈ {quantity(estimates)} tahmini
                  </div>
                  <div className="bom-links">
                    <Button onClick={() => navigate('/tanks')}>Tanklar · {tanks.length}</Button>
                    <Button onClick={() => navigate('/tank-stocks')}>Stoklu tank · {occupied}</Button>
                    <Button onClick={() => setSection('production')}>Üretime git →</Button>
                  </div>
                </Grid>
              </Grid>
              <RecentActivitiesList data={recentActivities} />
            </>
          )}
          {section === 'details' && hasActivity && (
            <>
              <Grid container spacing={3} sx={{ mb: 3 }}>
                <Grid item xs={12} sm={6} md={3}>
                  <StatCard
                    title="Kendi Üretim Satış"
                    value={formatTurkishCurrency(ownProductionTotalSales)}
                    subtitle={`${ownProductionFish.length} farklı balık türü`}
                    icon="revenue"
                    color="success"
                  />
                </Grid>
                <Grid item xs={12} sm={6} md={3}>
                  <StatCard
                    title="Al-Sat Balığı Satış"
                    value={formatTurkishCurrency(resaleTotalSales)}
                    subtitle={`${resaleFish.length} farklı balık türü`}
                    icon="revenue"
                    color="info"
                  />
                </Grid>
                <Grid item xs={12} sm={6} md={3}>
                  <StatCard
                    title="Al-Sat Balığı Kar"
                    value={formatTurkishCurrency(resaleTotalProfit)}
                    subtitle={`%${resaleTotalSales > 0 ? ((resaleTotalProfit / resaleTotalSales) * 100).toFixed(1) : 0} kar marjı`}
                    icon="profit"
                    color="info"
                  />
                </Grid>
                <Grid item xs={12} sm={6} md={3}>
                  <StatCard
                    title="Toplam Alış"
                    value={formatTurkishCurrency(stats.totalPurchases)}
                    subtitle={`${stats.purchaseCount} alış`}
                    icon="expense"
                    color="warning"
                  />
                </Grid>
              </Grid>{' '}
              <Summary
                items={[
                  ['Net satış', formatTurkishCurrency(stats.totalRevenue)],
                  ['Gider', formatTurkishCurrency(stats.totalExpensesOnly)],
                  ['Brüt kâr', formatTurkishCurrency(allFishSales.reduce((n, x) => n + x.totalProfit, 0))],
                ]}
              />
              <ProfitMarginChart data={profitMargins} />
              <Grid container spacing={3} sx={{ mb: 4 }}>
                <Grid item xs={12}>
                  <TopFishSalesList data={allFishSales} />
                </Grid>
              </Grid>
              {/* Ana Chart'lar */}
              <Grid container spacing={3} sx={{ mb: 4 }}>
                <Grid item xs={12} lg={8}>
                  <MonthlyTrendChart data={monthlyRevenue} />
                </Grid>
                <Grid item xs={12} lg={4}>
                  <ExpenseCategoryChart data={categoryExpenses} />
                </Grid>
              </Grid>
              {/* Gider Kategorileri Özeti */}
              <Grid container spacing={3} sx={{ mb: 4 }}>
                <Grid item xs={12}>
                  <ExpenseCategorySummary data={categoryExpenses} />
                </Grid>
              </Grid>
              {/* İkinci Sıra Chart'lar */}
              <Grid container spacing={3} sx={{ mb: 4 }}>
                <Grid item xs={12} lg={6}>
                  <CustomerCollectionChart data={customerCollections} />
                </Grid>
                <Grid item xs={12} lg={6}>
                  <TopProductsChart data={topProducts} />
                </Grid>
              </Grid>
            </>
          )}
          {inventory && (
            <Summary
              items={[
                ['Net adet', quantity(exact)],
                ['Tahmini adet', '≈ ' + quantity(estimates)],
                ['Stoklu tank', occupied],
                ['Kayıp', stats.totalFishDeaths],
              ]}
            />
          )}
          {section === 'production' && (
            <>
              <Breakdown
                series={[
                  group(
                    'Tanklara göre net adet',
                    exact,
                    (x) => x.tankName,
                    (x) => x.quantity,
                    false,
                  ),
                  group(
                    'Tanklara göre tahmini adet',
                    estimates,
                    (x) => x.tankName,
                    (x) => x.quantity,
                    false,
                  ),
                ]}
              />
              <Button onClick={() => navigate('/tank-stocks')}>Stok yönetimine git →</Button>
            </>
          )}
          {section === 'stock' && (
            <>
              <Breakdown
                series={[
                  group(
                    'Net stok · türler',
                    exact,
                    (x) => x.fishTypeName,
                    (x) => x.quantity,
                    false,
                  ),
                  group(
                    'Tahmini stok · türler',
                    estimates,
                    (x) => x.fishTypeName,
                    (x) => x.quantity,
                    false,
                  ),
                ]}
              />
              <Typography mb={2} variant="body2">
                Aşağıdaki değerler ve dağılımlar net sayımları esas alır. Kayıplar tüm sayımları kapsar.
              </Typography>
              {/* İkinci Sıra İstatistikler */}
              <Grid container spacing={3} sx={{ mb: 4 }}>
                <Grid item xs={12} sm={6} md={3}>
                  <StatCard
                    title="Stok Değeri"
                    value={formatTurkishCurrency(exact.reduce((n, x) => n + x.quantity * (x.unitCost || 0), 0))}
                    subtitle={`${quantity(exact)} adet ürün`}
                    icon="stock"
                    color="primary"
                  />
                </Grid>
                <Grid item xs={12} sm={6} md={3}>
                  <StatCard
                    title="Tahmini Satış Değeri"
                    value={formatTurkishCurrency(
                      exact.reduce((sum, s) => sum + s.quantity * (s.estimatedPrice || 0), 0),
                    )}
                    subtitle={`${exact.filter((s) => (s.estimatedPrice || 0) > 0).length} fiyatlı stok`}
                    icon="revenue"
                    color="info"
                  />
                </Grid>
                <Grid item xs={12} sm={6} md={3}>
                  <StatCard
                    title="Düşük Stok"
                    value={exact.filter((x) => x.quantity < 50).length}
                    subtitle="50 adedin altındaki kayıtlar"
                    icon="warning"
                    color="warning"
                  />
                </Grid>
                <Grid item xs={12} sm={6} md={3}>
                  <StatCard
                    title="Balık Ölümü"
                    value={stats.totalFishDeaths}
                    subtitle={`${formatTurkishCurrency(stats.totalDeathLoss)} zarar`}
                    icon="warning"
                    color="error"
                  />
                </Grid>
              </Grid>
              {/* Tank Analizi */}
              <Grid container spacing={3}>
                <Grid item xs={12} lg={6}>
                  <TankOverview tanks={tanks} tankStocks={exact} />
                </Grid>
                <Grid item xs={12} lg={6}>
                  <TankStockDistribution tankStocks={exact} />
                </Grid>
              </Grid>
            </>
          )}
        </Box>
      </Fade>
    </Box>
  );
};

export default DashboardPage;
