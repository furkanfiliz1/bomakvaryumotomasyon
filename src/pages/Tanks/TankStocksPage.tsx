import { LegacyStocksPanel } from './LegacyStocksPanel';
import { useSaleCart } from '../../components/sales/SaleCartProvider';
import SearchSelect from '../../components/shared/SearchSelect';
import { StockDialog, FishTask } from './layout/StockDialog';
import { breedingService } from '../../services/breedingService';
import { fryOccupancy } from '../../utils/tankRisk';
import { pairOccupancy } from '../../utils/layoutOccupancy';
import type { FryBatch, BreedingPair } from '../../types/breeding';
import { StockPurposeDialog } from './layout/StockPurposeDialog';
import { includedInSaleValue, purposeLabels, stockPurpose } from '../../utils/stockPurpose';
import { stockSpeciesSeries } from '../../utils/stockAnalysis';
import { useRef, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { newId } from '../../services/layoutService';
import { recount } from '../../services/stockMovementService';
import { watchInventory } from '../../services/tankService';
import {
  locations,
  partitions,
  locationName,
  destination,
  stockLabel,
  portion,
  resolveSection,
  grades,
  gradeLabel,
} from '../../utils/partitions';
import { formatTurkishCurrency as currency } from 'src/utils/currency';
import { RecordTable, RecordActions, RowActionMenu, RowAction } from 'src/components/shared/RecordTable';
import { displayDate } from 'src/utils/reportPeriod';
import { Workspace, FilterBar, matchesSearch, group, Summary } from 'src/components/Workspace';
import { countAlerts } from '../../utils/dashboardAlerts';
import { pendingLegacyTanks, stockListState } from '../../utils/stockListPresentation';
import { useQuickEntry } from '../../hooks/useQuickEntry';
import { useState, useEffect } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Stack,
  MenuItem,
  Grid,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import { fishService } from '../../services/fishService';
import { Tank, TankStock } from '../../types/tank';
import type { Published } from '../../types/layout';
import { Fish } from '../../types/fish';
import { useNotice } from '@components';
import { useBulkDelete, useDeleteBlocks } from 'src/hooks/useDelete';
import { deleteRecords } from 'src/services/deleteService';

const TankStocksPage = () => {
  const cart = useSaleCart();
  const notice = useNotice();
  const location = useLocation();
  const navigate = useNavigate();
  const openedAlert = useRef('');
  const [inventoryReady, setInventoryReady] = useState(false);
  const [published, setPublished] = useState<Published>();

  const [tanks, setTanks] = useState<Tank[]>([]);
  const [archiveTanks, setArchiveTanks] = useState<Tank[]>([]);
  const [archiveStocks, setArchiveStocks] = useState<TankStock[]>([]);
  const [legacyView, setLegacyView] = useState(false);
  const [tankStocks, setTankStocks] = useState<TankStock[]>([]);
  const [fishes, setFishes] = useState<Fish[]>([]);
  const [pairs, setPairs] = useState<BreedingPair[]>([]);
  const [batches, setBatches] = useState<FryBatch[]>([]);
  const [task, setTask] = useState<FishTask>();
  const [entryTarget, setEntryTarget] = useState('');
  useEffect(() => breedingService.watchActivePairs(setPairs, console.warn), []);
  useEffect(() => breedingService.watchOpenBatches(setBatches, console.warn), []);
  const [loading, setLoading] = useState(false);
  const [openDialog, setOpenDialog] = useState(false);
  const [openAddDialog, setOpenAddDialog] = useState(false);
  const [selectedTankId, setSelectedTankId] = useState<string>('');

  const op = useRef('');
  useEffect(
    () =>
      watchInventory(
        ({ tanks, stocks, archivedStocks, published }) => {
          setPublished(published);
          setArchiveTanks(tanks.filter((t) => t.archived));
          setArchiveStocks(archivedStocks || []);
          setTanks(tanks.filter((t) => t.isActive));
          setTankStocks(stocks);
          setInventoryReady(true);
        },
        (e) => console.warn(e.message),
      ),
    [],
  );
  const [purposeStock, setPurposeStock] = useState<TankStock>();
  // Form state for editing stock
  const [editingStock, setEditingStock] = useState<{
    tankId: string;
    source: TankStock;
    tankName: string;
    fishTypeId: string;
    fishTypeName: string;
    categoryName: string;
    currentQuantity: number;
    newQuantity: number;
    unitCost: number;
    estimatedPrice: number;
    deathCount: number;
    newDeathCount: number;
    size: 'small' | 'medium' | 'large';
  } | null>(null);

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const fishesData = await fishService.getAllFishes();
      setFishes(fishesData);
    } catch (error) {
      console.log('Error loading data:', error);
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

  const [estimated, setEstimated] = useState(false);
  const countField = (
    <TextField
      select
      fullWidth
      label="Sayım türü"
      sx={{ my: 2 }}
      value={estimated ? 'estimate' : 'exact'}
      onChange={(e) => setEstimated(e.target.value === 'estimate')}
    >
      <MenuItem value="exact">Net · sayıldı</MenuItem>
      <MenuItem value="estimate">Tahmini · henüz sayılmadı</MenuItem>
    </TextField>
  );
  const handleOpenEditDialog = useCallback((stock: TankStock) => {
    setEstimated(!!stock.estimated);
    op.current = newId();
    setEditingStock({
      source: stock,
      tankId: stock.tankId,
      tankName: [stock.tankName, stock.sectionName].filter(Boolean).join(' / '),
      fishTypeId: stock.fishTypeId,
      fishTypeName: stock.fishTypeName || '',
      categoryName: stock.categoryName || '',
      currentQuantity: stock.quantity,
      newQuantity: stock.quantity,
      unitCost: stock.unitCost || 0,
      estimatedPrice: stock.estimatedPrice || 0,
      deathCount: stock.deathCount || 0,
      newDeathCount: 0,
      size: stock.size || 'medium',
    });
    setOpenDialog(true);
  }, []);

  useEffect(() => {
    const request = location.state?.stockAlert;
    if (!inventoryReady || !request || openedAlert.current === location.key) return;
    openedAlert.current = location.key;
    const source = tankStocks.find((s) => s.id === request.id);
    const target = tanks.find((t) => t.id === source?.tankId);
    const part = resolveSection(target, source?.sectionId);
    if (source && target && part && (source.unknown || source.quantity > 0)) {
      if (request.kind === 'count') handleOpenEditDialog(source);
      else if (request.kind === 'regrade' && !source.unknown) {
        setTask({ kind: 'regrade', target, source, slot: part.id, width: 1 });
      }
    }
    navigate(location.pathname + location.search, {
      replace: true,
      state: null,
    });
  }, [inventoryReady, tankStocks, tanks, location, navigate, handleOpenEditDialog]);

  const handleCloseDialog = () => {
    setOpenDialog(false);
    setEditingStock(null);
  };

  const handleOpenAddDialog = () => {
    setEntryTarget('');
    setOpenAddDialog(true);
  };
  const handleCloseAddDialog = () => setOpenAddDialog(false);

  const handleSaveStock = async () => {
    if (!editingStock) return;

    // Calculate final values

    const finalQuantity = editingStock.newQuantity - editingStock.newDeathCount;

    if (finalQuantity < 0) {
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Ölüm sayısı miktardan fazla olamaz',
        buttonTitle: 'Tamam',
      });
      return;
    }

    setLoading(true);
    try {
      await recount(
        editingStock.source,
        editingStock.newQuantity,
        editingStock.newDeathCount,
        estimated,
        editingStock.estimatedPrice,
        op.current,
      );
      notice({
        variant: 'success',
        title: 'Başarılı',
        message: 'Stok güncellendi',
        buttonTitle: 'Tamam',
      });

      handleCloseDialog();
      loadData();
    } catch (error) {
      console.error('Error updating stock:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: error instanceof Error ? error.message : 'Stok güncellenirken hata oluştu',
        buttonTitle: 'Tamam',
      });
    } finally {
      setLoading(false);
    }
  };

  const [query, setQuery] = useState('');
  const [fish, setFish] = useState('');
  const [size, setSize] = useState('');
  const [precision, setPrecision] = useState('');
  const [category, setCategory] = useState('');
  const [purposeFilter, setPurposeFilter] = useState('');
  const [originFilter, setOriginFilter] = useState('');
  const [stockState, setStockState] = useState('');
  const [roomFilter, setRoomFilter] = useState('');
  const sizeText = stockLabel;
  const sourceKind = (x: TankStock) => (x.origin === 'purchase' || x.unitCost ? 'purchase' : 'own');
  const needsCount = new Set(countAlerts(tankStocks).rows);
  const [filterTank, filterSection] = selectedTankId.split('|');
  const tankOptions = tanks
    .flatMap((t) => {
      if (!t.id) return [];
      const parts = partitions(t);
      const names = parts.map((p) => locationName(t, p.id));
      return [
        { id: t.id, name: parts.length > 1 ? names[0] + '–' + names[names.length - 1] + ' (tüm bölümler)' : names[0] },
        ...(parts.length > 1 ? parts.map((p, i) => ({ id: t.id + '|' + p.id, name: names[i] })) : []),
      ];
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'tr', { numeric: true }));
  const rackRooms = new Map(published?.plan.racks.map((r) => [r.id, r.roomId]));
  const tankRooms = new Map(published?.plan.tanks.map((t) => [t.id, rackRooms.get(t.rackId)]));
  const roomOptions = (published?.plan.rooms || []).map((r) => ({
    id: r.id,
    name: [published?.plan.floors?.find((f) => f.id === r.floorId)?.name, r.name].filter(Boolean).join(' / '),
  }));
  const pendingLegacyCount = pendingLegacyTanks(archiveTanks, archiveStocks).length;
  const filteredStocks = tankStocks.filter(
    (x) =>
      (!roomFilter || tankRooms.get(x.tankId) === roomFilter) &&
      (!filterTank || x.tankId === filterTank) &&
      (!filterSection ||
        resolveSection(
          tanks.find((t) => t.id === x.tankId),
          x.sectionId,
        )?.id === filterSection) &&
      (!purposeFilter || stockPurpose(x) === purposeFilter) &&
      (!originFilter || sourceKind(x) === originFilter) &&
      (!stockState || stockListState(x) === stockState) &&
      (!fish || x.fishTypeId === fish) &&
      (!category || x.categoryName === category) &&
      (!size || (size.startsWith('grade:') ? x.grade === size.slice(6) : !x.grade && (x.size || 'medium') === size)) &&
      (!precision ||
        (precision === 'needs-count'
          ? needsCount.has(x)
          : (x.unknown ? 'unknown' : x.estimated ? 'estimated' : 'exact') === precision)) &&
      matchesSearch(
        query,
        x.tankName,
        x.fishTypeName,
        x.categoryName,
        sizeText(x),
        tanks.find((t) => t.id === x.tankId)?.code,
      ),
  );
  const exact = filteredStocks.filter((x) => !x.estimated && !x.unknown);
  const estimates = filteredStocks.filter((x) => x.estimated && !x.unknown);
  const quantity = (rows: TankStock[]) => rows.reduce((n, x) => n + x.quantity, 0).toLocaleString('tr-TR');
  useQuickEntry(() => {
    setLegacyView(false);
    handleOpenAddDialog();
  });
  const deleteReason = useDeleteBlocks('stock', tankStocks);
  // The inventory listener refreshes the list after a delete.
  const bulkDelete = useBulkDelete<TankStock>(
    (x) => `${x.tankName} · ${x.fishTypeName}`,
    (ids) => deleteRecords('stock', ids),
  );

  if (legacyView)
    return (
      <Box sx={{ p: { xs: 2, sm: 3 } }}>
        <LegacyStocksPanel
          tanks={archiveTanks}
          stocks={archiveStocks}
          fishes={fishes}
          onBack={() => setLegacyView(false)}
        />
      </Box>
    );
  return (
    <Box sx={{ p: { xs: 2, sm: 3 } }}>
      {pendingLegacyCount > 0 && (
        <Box display="flex" justifyContent="flex-end" mb={1}>
          <Button variant="outlined" onClick={() => setLegacyView(true)}>
            Eski stoklar ve tanklar ({pendingLegacyCount})
          </Button>
        </Box>
      )}
      <Workspace
        title="Stok yönetimi"
        label="Güncel envanter"
        showPeriod={false}
        count={filteredStocks.length}
        loading={loading}
        series={[
          stockSpeciesSeries('Türlere göre net adet', exact),
          stockSpeciesSeries('Türlere göre tahmini adet', estimates),
          group(
            'Kullanım amacı · net adet',
            exact,
            (x) => purposeLabels[stockPurpose(x)],
            (x) => x.quantity,
            false,
          ),
          group(
            'Kullanım amacı · tahmini adet',
            estimates,
            (x) => purposeLabels[stockPurpose(x)],
            (x) => x.quantity,
            false,
          ),
          group(
            'Kayıp sayısı',
            filteredStocks,
            (x) => x.fishTypeName,
            (x) => x.deathCount || 0,
            false,
          ),
        ]}
        summary={
          <Summary
            items={[
              ['Net adet', quantity(exact)],
              ['Tahmini adet', '≈ ' + quantity(estimates)],
              ['Net alış maliyeti', currency(exact.reduce((n, x) => n + x.quantity * (x.unitCost || 0), 0))],
              ['Sayım gereken grup', filteredStocks.filter((x) => needsCount.has(x)).length],
              ['Balık ölümü', filteredStocks.reduce((n, x) => n + (x.deathCount || 0), 0)],
              ['Kayıp alış maliyeti', currency(filteredStocks.reduce((n, x) => n + (x.totalDeathLoss || 0), 0))],
            ]}
          />
        }
        filters={
          <FilterBar
            advanced
            showPeriod={false}
            query={query}
            setQuery={setQuery}
            active={
              [
                selectedTankId,
                fish,
                category,
                size,
                precision,
                purposeFilter,
                originFilter,
                stockState,
                roomFilter,
              ].filter(Boolean).length
            }
            clear={() => {
              setSelectedTankId('');
              setFish('');
              setCategory('');
              setSize('');
              setPrecision('');
              setPurposeFilter('');
              setOriginFilter('');
              setStockState('');
              setRoomFilter('');
            }}
          >
            {roomOptions.length > 0 && (
              <SearchSelect
                compact
                label="Kat / oda"
                options={roomOptions}
                value={roomFilter}
                onChange={setRoomFilter}
              />
            )}
            <SearchSelect
              compact
              label="Tank / bölüm"
              options={tankOptions}
              value={selectedTankId}
              onChange={setSelectedTankId}
            />
            <SearchSelect
              compact
              label="Kategori"
              value={category}
              onChange={setCategory}
              options={[...new Set(tankStocks.map((x) => x.categoryName || '').filter(Boolean))].map((name) => ({
                id: name,
                name,
              }))}
            />
            <SearchSelect
              compact
              label="Balık türü"
              value={fish}
              onChange={setFish}
              options={fishes.filter((f) => f.id).map((f) => ({ id: f.id!, name: f.name }))}
            />
            <SearchSelect
              compact
              label="Boy grubu"
              value={size}
              onChange={setSize}
              options={[
                ...grades.map((g) => ({ id: 'grade:' + g, name: gradeLabel(g) })),
                { id: 'small', name: 'Küçük (eski)' },
                { id: 'medium', name: 'Orta (eski)' },
                { id: 'large', name: 'Büyük (eski)' },
              ]}
            />
            <SearchSelect
              compact
              label="Sayım"
              value={precision}
              onChange={setPrecision}
              options={[
                { id: 'exact', name: 'Net' },
                { id: 'estimated', name: 'Tahmini' },
                { id: 'unknown', name: 'Sayılmadı' },
                { id: 'needs-count', name: 'Sayım gerekli' },
              ]}
            />
            <SearchSelect
              compact
              label="Kullanım amacı"
              value={purposeFilter}
              onChange={setPurposeFilter}
              options={Object.entries(purposeLabels).map(([id, name]) => ({ id, name }))}
            />
            <SearchSelect
              compact
              label="Kaynak"
              value={originFilter}
              onChange={setOriginFilter}
              options={[
                { id: 'own', name: 'Üretim' },
                { id: 'purchase', name: 'Alış' },
              ]}
            />
            <SearchSelect
              compact
              label="Stok durumu"
              value={stockState}
              onChange={setStockState}
              options={[
                { id: 'present', name: 'Mevcut / sayılmamış' },
                { id: 'zero', name: 'Sıfır adet' },
              ]}
            />
          </FilterBar>
        }
        action={
          <Button variant="contained" onClick={handleOpenAddDialog}>
            ＋ Yeni stok
          </Button>
        }
      >
        <RecordTable
          rows={filteredStocks}
          columns={[
            [
              'Tank',
              (x) => (
                <>
                  {x.tankName}
                  <small className="bom-nowrap">{displayDate(x.lastUpdated)}</small>
                </>
              ),
              (x) => x.tankName,
            ],
            [
              'Balık türü',
              (x) => (
                <>
                  {x.fishTypeName}
                  <small>
                    {x.categoryName} · {sizeText(x)}
                  </small>
                </>
              ),
              (x) => x.fishTypeName,
            ],
            [
              'Adet',
              (x) => (
                <b
                  className={
                    'bom-nowrap ' + (x.estimated || x.unknown ? 'bom-stock-count-estimate' : 'bom-stock-count-net')
                  }
                >
                  {portion(x)}
                  {!x.unknown && <small>{x.estimated ? 'Tahmini' : 'Net'}</small>}
                </b>
              ),
              (x) => x.quantity,
            ],
            ['Birim alış', (x) => (x.unitCost === 0 ? 'Kendi üretim' : currency(x.unitCost)), (x) => x.unitCost],
            ['Toplam alış', (x) => currency(x.totalCost || x.quantity * (x.unitCost || 0)), (x) => x.totalCost],
            ['Kullanım amacı', (x) => purposeLabels[stockPurpose(x)]],
            [
              'Satış fiyatı (tahmini)',
              (x) => (includedInSaleValue(x) ? currency(x.estimatedPrice) : 'Hesap dışı'),
              (x) => (includedInSaleValue(x) ? x.estimatedPrice : 0),
            ],
            ['Ölüm', (x) => x.deathCount || 0, (x) => x.deathCount],
            ['Kayıp maliyeti', (x) => currency(x.totalDeathLoss), (x) => x.totalDeathLoss],
          ]}
          actions={(x) => {
            const target = tanks.find((t) => t.id === x.tankId);
            const part = resolveSection(target, x.sectionId);
            const present = x.quantity > 0 || x.unknown;
            const canSell = !x.unknown && x.quantity > 0;
            const openTask = (kind: 'remove' | 'add' | 'regrade' | 'move' | 'pair') => {
              if (target && part) setTask({ kind, target, source: x, slot: part.id, width: 1 });
            };
            const items: RowAction[] = [
              ...(present ? [{ label: 'Kopyala', onClick: () => openTask('add'), disabled: !target || !part }] : []),
              ...(canSell
                ? [
                    { label: 'Boy değiştir', onClick: () => openTask('regrade'), disabled: !target || !part },
                    { label: 'Taşı', onClick: () => openTask('move'), disabled: !target || !part },
                    ...(x.colony && x.quantity >= 2
                      ? [{ label: 'Çift ayır', onClick: () => openTask('pair'), disabled: !target || !part }]
                      : []),
                  ]
                : []),
              { label: 'Kullanım amacı', onClick: () => setPurposeStock(x) },
              ...(present
                ? [
                    {
                      label: 'Stoku kaldır',
                      onClick: () => openTask('remove'),
                      danger: true,
                      disabled: !target || !part,
                    },
                  ]
                : []),
            ];
            return (
              <>
                <RecordActions
                  edit={() => handleOpenEditDialog(x)}
                  remove={present ? undefined : () => bulkDelete.remove([x])}
                  removeReason={present ? undefined : deleteReason(x)}
                />
                {canSell && (
                  <Button
                    size="small"
                    disabled={!x.id || x.quantity <= cart.reserved(x.id)}
                    onClick={() => cart.openStock(x.id!)}
                  >
                    Sat{cart.reserved(x.id || '') > 0 ? ' · Sepette ' + cart.reserved(x.id || '') : ''}
                  </Button>
                )}
                <RowActionMenu items={items} />
              </>
            );
          }}
          bulk={{ ...bulkDelete, reason: deleteReason }}
        />
        {purposeStock && (
          <StockPurposeDialog
            stock={purposeStock}
            close={() => setPurposeStock(undefined)}
            done={() => {
              setPurposeStock(undefined);
              void loadData();
            }}
          />
        )}
        <Dialog className="bom-editor" open={openDialog} onClose={handleCloseDialog} maxWidth="sm" fullWidth>
          <DialogTitle>Stok Düzenle</DialogTitle>
          <DialogContent>
            {editingStock && (
              <Stack spacing={2} sx={{ mt: 1 }}>
                <TextField label="Tank" value={editingStock.tankName} disabled fullWidth />
                <TextField label="Balık Türü" value={editingStock.fishTypeName} disabled fullWidth />
                <TextField label="Kategori" value={editingStock.categoryName} disabled fullWidth />
                {countField}
                <TextField label="Mevcut Miktar" value={editingStock.currentQuantity} disabled fullWidth />
                <TextField
                  label="Yeni Miktar"
                  type="number"
                  value={editingStock.newQuantity}
                  onChange={(e) =>
                    setEditingStock({
                      ...editingStock,
                      newQuantity: Number(e.target.value),
                    })
                  }
                  fullWidth
                  inputProps={{ min: 0 }}
                />
                <TextField
                  label="Tahmini Satış Fiyatı (₺)"
                  type="number"
                  value={editingStock.estimatedPrice}
                  onChange={(e) => {
                    const value = e.target.value === '' ? 0 : Number(e.target.value);
                    setEditingStock({
                      ...editingStock,
                      estimatedPrice: isNaN(value) ? 0 : value,
                    });
                  }}
                  fullWidth
                  inputProps={{ min: 0, step: 0.01 }}
                />
                <TextField
                  label="Yeni Ölüm Sayısı"
                  type="number"
                  value={editingStock.newDeathCount}
                  onChange={(e) =>
                    setEditingStock({
                      ...editingStock,
                      newDeathCount: Number(e.target.value),
                    })
                  }
                  fullWidth
                  inputProps={{ min: 0 }}
                  helperText={
                    `Önceki Toplam Ölüm: ${editingStock.deathCount} | ` +
                    `Yeni Toplam: ${editingStock.deathCount + editingStock.newDeathCount} | ` +
                    `Ölüm Zararı: ₺${(editingStock.newDeathCount * editingStock.unitCost).toFixed(2)}`
                  }
                />
                <Grid container spacing={1}>
                  <Grid item xs={6} sm={3}>
                    <Button
                      fullWidth
                      variant="outlined"
                      startIcon={<RemoveIcon />}
                      onClick={() =>
                        setEditingStock({
                          ...editingStock,
                          newQuantity: Math.max(0, editingStock.newQuantity - 10),
                        })
                      }
                    >
                      -10
                    </Button>
                  </Grid>
                  <Grid item xs={6} sm={3}>
                    <Button
                      fullWidth
                      variant="outlined"
                      startIcon={<RemoveIcon />}
                      onClick={() =>
                        setEditingStock({
                          ...editingStock,
                          newQuantity: Math.max(0, editingStock.newQuantity - 1),
                        })
                      }
                    >
                      -1
                    </Button>
                  </Grid>
                  <Grid item xs={6} sm={3}>
                    <Button
                      fullWidth
                      variant="outlined"
                      startIcon={<AddIcon />}
                      onClick={() =>
                        setEditingStock({
                          ...editingStock,
                          newQuantity: editingStock.newQuantity + 1,
                        })
                      }
                    >
                      +1
                    </Button>
                  </Grid>
                  <Grid item xs={6} sm={3}>
                    <Button
                      fullWidth
                      variant="outlined"
                      startIcon={<AddIcon />}
                      onClick={() =>
                        setEditingStock({
                          ...editingStock,
                          newQuantity: editingStock.newQuantity + 10,
                        })
                      }
                    >
                      +10
                    </Button>
                  </Grid>
                </Grid>
              </Stack>
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={handleCloseDialog}>İptal</Button>
            <Button onClick={handleSaveStock} variant="contained" disabled={loading}>
              Kaydet
            </Button>
          </DialogActions>
        </Dialog>

        <Dialog className="bom-editor" open={openAddDialog} onClose={handleCloseAddDialog} maxWidth="sm" fullWidth>
          <DialogTitle>Yeni stok / üretim girişi</DialogTitle>
          <DialogContent sx={{ pt: 2 }}>
            <SearchSelect
              label="Tank ve bölüm"
              options={locations(tanks)}
              value={entryTarget}
              onChange={setEntryTarget}
              required
            />
          </DialogContent>
          <DialogActions>
            <Button onClick={handleCloseAddDialog}>İptal</Button>
            <Button
              disabled={!entryTarget}
              variant="contained"
              onClick={() => {
                const dest = destination(entryTarget);
                const target = tanks.find((t) => t.id === dest.tankId);
                if (target) {
                  setTask({
                    kind: 'add',
                    target,
                    slot: dest.sectionId,
                    width: 1,
                  });
                  setOpenAddDialog(false);
                }
              }}
            >
              Devam
            </Button>
          </DialogActions>
        </Dialog>
        {task && (
          <StockDialog
            task={task}
            geometry={[]}
            occupancy={[...fryOccupancy(batches), ...pairOccupancy(pairs)]}
            stocks={tankStocks}
            tanks={tanks}
            fishes={fishes}
            author="stock"
            close={() => setTask(undefined)}
            done={(msg) => {
              setTask(undefined);
              loadData();
              notice({
                variant: 'success',
                title: 'Başarılı',
                message: msg,
                buttonTitle: 'Tamam',
              });
            }}
          />
        )}
      </Workspace>
    </Box>
  );
};

export default TankStocksPage;
