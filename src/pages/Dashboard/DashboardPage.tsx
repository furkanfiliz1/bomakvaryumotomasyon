import { estimatedSaleValue, includedInSaleValue } from '../../utils/stockPurpose';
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
import { watchInventory } from '../../services/tankService';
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
import { ProductionTasks } from './components/ProductionTasks';
import { MonthlyExpenses } from './components/MonthlyExpenses';
import { StatCard } from './components/StatCard';
import { MonthlyTrendChart } from './components/MonthlyTrendChart';
import { ExpenseCategorySummary } from './components/ExpenseCategorySummary';
import { CustomerCollectionChart } from './components/CustomerCollectionChart';
import { ProfitMarginChart } from './components/ProfitMarginChart';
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
  const [expenseState, setExpenseState] = useState<'pending' | 'error' | 'ready'>('pending');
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
  const exact = tankStocks.filter((x) => !x.estimated && !x.unknown);
  const estimates = tankStocks.filter((x) => x.estimated);
  const quantity = (list: TankStock[]) => list.reduce((n, x) => n + Number(x.quantity), 0).toLocaleString('tr-TR');
  const occupied = new Set(tankStocks.filter((x) => x.quantity > 0).map((x) => x.tankId)).size;
  const inventory = section === 'stock' || section === 'production';
  const collected = collections.reduce((sum, item) => sum + Number(item.collectedAmount || 0), 0);
  const hasActivity = sales.length + purchases.length + expenses.length + collections.length > 0;

  const loadData = async () => {
    setLoading(true);
    try {
      const [salesData, purchasesData, fishesData, collectionsData, cashData] = await Promise.all([
        salesService.getAllSales(),
        purchaseService.getAllPurchases(),
        fishService.getAllFishes(),
        collectionService.getAllCollections(),
        cashService.getAllTransactions(),
      ]);
      setSales(salesData);
      setPurchases(purchasesData);
      setFishes(fishesData);
      setCollections(collectionsData);
      setCashTransactions(cashData);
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

  useEffect(
    () =>
      expenseService.watchExpenses(
        (values) => {
          setExpenses(values);
          setExpenseState('ready');
        },
        () => setExpenseState('error'),
      ),
    [],
  );
  const [inventoryError, setInventoryError] = useState(false);
  useEffect(
    () =>
      watchInventory(
        ({ tanks, stocks }) => {
          setTanks(tanks.filter((t) => !t.archived));
          setTankStocks(stocks);
        },
        () => setInventoryError(true),
      ),
    [],
  );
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
  const customerCollections = calculateCustomerCollections(sales, allCollections);

  const paidToDate = customerCollections.reduce((sum, c) => sum + c.totalCollected, 0);
  const collectionRate = stats.totalRevenue
    ? (paidToDate / stats.totalRevenue).toLocaleString('tr-TR', { style: 'percent', maximumFractionDigits: 2 })
    : '—';

  const allFishSales = getTopProducts(sales, fishes, Infinity); // Tüm balıklar
  const recentActivities = getRecentActivities(sales, purchases, expenses, collections, Infinity);

  // Kendi üretim ve al-sat balıkları ayırma
  const ownProductionFish = allFishSales.filter((fish) => fish.saleType === 'own-production');
  const resaleFish = allFishSales.filter((fish) => fish.saleType === 'resale');

  // Kendi üretim toplamları
  const ownProductionTotalSales = ownProductionFish.reduce((sum, fish) => sum + fish.totalAmount, 0);

  // Al-sat toplamları
  const resaleTotalSales = resaleFish.reduce((sum, fish) => sum + fish.totalAmount, 0);
  const resaleTotalProfit = resaleFish.reduce((sum, fish) => sum + fish.totalProfit, 0);

  if (loading || expenseState === 'pending') {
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
        <Box className="bom-actions">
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
          <ProductionTasks />
          {inventoryError && (
            <Alert severity="warning">Canlı stok bağlantısı kurulamadı. Stok verilerini kontrol edin.</Alert>
          )}
          {expenseState === 'error' ? (
            <Alert severity="warning">Giderler okunamadı. Gider toplamları ve kâr eksik olabilir.</Alert>
          ) : (
            !inventory && (
              <MonthlyExpenses
                entries={allExpenses}
                saved={() =>
                  cashService
                    .getAllTransactions()
                    .then(setCashTransactions)
                    .catch(() => setExpenseState('error'))
                }
              />
            )
          )}
          {!inventory && !hasActivity && (
            <Alert severity="info" sx={{ mb: 2 }}>
              Seçili dönemde satış, alış, gider veya tahsilat kaydı yok.
            </Alert>
          )}
          {section === 'overview' && (
            <>
              <Grid container spacing={2} sx={{ mb: 2 }}>
                <Grid item xs={6} md={3}>
                  <StatCard
                    title="Satış"
                    onClick={() => navigate('/sales')}
                    value={formatTurkishCurrency(stats.totalRevenue)}
                    subtitle={`${stats.salesCount} satış`}
                    icon="revenue"
                    color="success"
                  />
                </Grid>
                <Grid item xs={6} md={3}>
                  <StatCard
                    title="Tahsilat"
                    onClick={() => navigate('/collections')}
                    value={formatTurkishCurrency(collected)}
                    subtitle={`${stats.collectionCount} tahsilat`}
                    icon="sales"
                    color="success"
                  />
                </Grid>
                <Grid item xs={6} md={3}>
                  <StatCard
                    title="Gider"
                    onClick={() => navigate('/expenses')}
                    value={formatTurkishCurrency(stats.totalExpensesOnly)}
                    subtitle={`${stats.expenseCount} gider`}
                    icon="expense"
                    color="error"
                  />
                </Grid>
                <Grid item xs={6} md={3}>
                  <StatCard
                    title="Ana kasa"
                    onClick={() => navigate('/cash')}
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
                    <MonthlyTrendChart compact data={monthlyRevenue} />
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
                    <Button onClick={() => navigate('/breeding-pairs')}>Damızlık çiftler →</Button>
                    <Button onClick={() => navigate('/fry-batches')}>Yavru takibi →</Button>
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
              <Grid container spacing={2} sx={{ mb: 2 }}>
                <Grid item xs={6} md={3}>
                  <StatCard
                    title="Kendi Üretim Satış"
                    value={formatTurkishCurrency(ownProductionTotalSales)}
                    subtitle={`${ownProductionFish.length} farklı balık türü`}
                    icon="revenue"
                    color="success"
                  />
                </Grid>
                <Grid item xs={6} md={3}>
                  <StatCard
                    title="Al-Sat Balığı Satış"
                    value={formatTurkishCurrency(resaleTotalSales)}
                    subtitle={`${resaleFish.length} farklı balık türü`}
                    icon="revenue"
                    color="info"
                  />
                </Grid>
                <Grid item xs={6} md={3}>
                  <StatCard
                    title="Al-sat balığı kârı"
                    value={formatTurkishCurrency(resaleTotalProfit)}
                    subtitle={`%${resaleTotalSales > 0 ? ((resaleTotalProfit / resaleTotalSales) * 100).toLocaleString('tr-TR', { maximumFractionDigits: 1 }) : 0} kâr marjı`}
                    icon="profit"
                    color="info"
                  />
                </Grid>
                <Grid item xs={6} md={3}>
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
                  ['Toplam satış', formatTurkishCurrency(stats.totalRevenue)],
                  ['Toplam gider', formatTurkishCurrency(stats.totalExpensesOnly)],
                  ['Tahsilat oranı', collectionRate],
                  ['Brüt kâr', formatTurkishCurrency(allFishSales.reduce((n, x) => n + x.totalProfit, 0))],
                ]}
              />
              <Typography variant="body2" color="text.secondary" mb={2}>
                Seçili satışlar için bugüne kadar tahsil edilen tutar {formatTurkishCurrency(paidToDate)}.
              </Typography>
              <div className="bom-charts">
                <ProfitMarginChart data={profitMargins} />
                {monthlyRevenue.length > 0 && <MonthlyTrendChart data={monthlyRevenue} />}
              </div>
              <Breakdown
                series={[
                  group(
                    'Tür bazında satılan adet',
                    allFishSales,
                    (x) => x.name,
                    (x) => x.quantity,
                    false,
                  ),
                  group(
                    'Tür bazında satış cirosu',
                    allFishSales,
                    (x) => x.name,
                    (x) => x.revenue,
                  ),
                  group(
                    'Kategoriye göre giderler',
                    categoryExpenses,
                    (x) => x.category,
                    (x) => x.amount,
                  ),
                  group(
                    'Müşteri tahsilatları',
                    customerCollections,
                    (x) => x.customerName,
                    (x) => x.totalCollected,
                  ),
                ]}
              />
              <details>
                <summary>Tür ve kaynak bazında satış detayları</summary>
                <TopFishSalesList data={allFishSales} />
              </details>
              <details>
                <summary>Müşteriye göre tahsilat oranı ve kalan alacak</summary>
                <CustomerCollectionChart data={customerCollections} />
              </details>
              <details>
                <summary>Gider payları</summary>
                <ExpenseCategorySummary data={categoryExpenses} />
              </details>
            </>
          )}
          {inventory && (
            <Summary
              items={[
                ['Net adet', quantity(exact)],
                ['Tahmini adet', '≈ ' + quantity(estimates)],
                ['Stoklu tank', occupied],
                ['Balık ölümü', stats.totalFishDeaths],
                ['Ölüm zararı', formatTurkishCurrency(stats.totalDeathLoss)],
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
              <Button onClick={() => navigate('/breeding-pairs')}>Damızlık çiftler →</Button>
              <Button onClick={() => navigate('/fry-batches')}>Yavru takibi →</Button>
              <Button onClick={() => navigate('/tank-stocks')}>Stok yönetimine git →</Button>
            </>
          )}
          {section === 'stock' && (
            <>
              <Breakdown
                series={[
                  group(
                    'Tanklara göre net stok',
                    exact,
                    (x) => x.tankName,
                    (x) => x.quantity,
                    false,
                  ),
                  group(
                    'Tanklara göre tahmini stok',
                    estimates,
                    (x) => x.tankName,
                    (x) => x.quantity,
                    false,
                  ),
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
                <Grid item xs={6} md={3}>
                  <StatCard
                    title="Stok Değeri"
                    value={formatTurkishCurrency(exact.reduce((n, x) => n + x.quantity * (x.unitCost || 0), 0))}
                    subtitle={`${quantity(exact)} adet ürün`}
                    icon="stock"
                    color="primary"
                  />
                </Grid>
                <Grid item xs={6} md={3}>
                  <StatCard
                    title="Tahmini Satış Değeri"
                    value={formatTurkishCurrency(exact.reduce((sum, s) => sum + estimatedSaleValue(s), 0))}
                    subtitle={`${exact.filter((s) => includedInSaleValue(s) && (s.estimatedPrice || 0) > 0).length} fiyatlı stok`}
                    icon="revenue"
                    color="info"
                  />
                </Grid>
                <Grid item xs={6} md={3}>
                  <StatCard
                    title="Düşük Stok"
                    value={exact.filter((x) => x.quantity < 50).length}
                    subtitle="50 adedin altındaki kayıtlar"
                    icon="warning"
                    color="warning"
                  />
                </Grid>
                <Grid item xs={6} md={3}>
                  <StatCard
                    title="Balık Ölümü"
                    value={stats.totalFishDeaths}
                    subtitle={`${formatTurkishCurrency(stats.totalDeathLoss)} zarar`}
                    icon="warning"
                    color="error"
                  />
                </Grid>
              </Grid>
              <details>
                <summary>Düşük stoklar · net sayım</summary>
                {exact
                  .filter((x) => x.quantity < 50)
                  .map((x) => (
                    <Typography key={x.id} px={2} pb={1}>
                      {x.tankName} · {x.fishTypeName} · {x.quantity} adet
                    </Typography>
                  ))}
                {!exact.some((x) => x.quantity < 50) && (
                  <Typography px={2} pb={2}>
                    Düşük stok yok.
                  </Typography>
                )}
              </details>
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
