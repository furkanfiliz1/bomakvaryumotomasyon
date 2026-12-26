import { StockPurposeDialog } from './layout/StockPurposeDialog';
import { includedInSaleValue, purposeLabels, stockPurpose } from '../../utils/stockPurpose';
import { useRef } from 'react';
import { newId } from '../../services/layoutService';
import { receive, recount } from '../../services/stockMovementService';
import { watchInventory } from '../../services/tankService';
import { locations, destination, stockLabel, portion } from '../../utils/partitions';
import { formatTurkishCurrency as currency } from 'src/utils/currency';
import { RecordTable, RecordActions } from 'src/components/shared/RecordTable';
import { displayDate } from 'src/utils/reportPeriod';
import { Workspace, FilterBar, matchesSearch, usePeriod, group, Summary } from 'src/components/Workspace';
import { inPeriod } from 'src/utils/reportPeriod';
import { useQuickEntry } from '../../hooks/useQuickEntry';
import { useState, useEffect, useMemo } from 'react';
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
import { Tank, TankStock, StockPurpose } from '../../types/tank';
import { Fish, FishCategory } from '../../types/fish';
import { useNotice, Form } from '@components';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { createTankStockSchema, TankStockFormData } from './tank-stock.validation';
import { useBulkDelete, useDeleteBlocks } from 'src/hooks/useDelete';
import { deleteRecords } from 'src/services/deleteService';

const TankStocksPage = () => {
  const notice = useNotice();

  const [tanks, setTanks] = useState<Tank[]>([]);
  const [tankStocks, setTankStocks] = useState<TankStock[]>([]);
  const [fishes, setFishes] = useState<Fish[]>([]);
  const [categories, setCategories] = useState<FishCategory[]>([]);
  const [loading, setLoading] = useState(false);
  const [openDialog, setOpenDialog] = useState(false);
  const [openAddDialog, setOpenAddDialog] = useState(false);
  const [selectedTankId, setSelectedTankId] = useState<string>('');

  const op = useRef('');
  useEffect(
    () =>
      watchInventory(
        ({ tanks, stocks }) => {
          setTanks(tanks.filter((t) => t.isActive));
          setTankStocks(stocks);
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

  // Create dynamic options for form selects
  const tankOptions = useMemo(() => locations(tanks), [tanks]);
  const categoryOptions = useMemo(() => categories.map((cat) => ({ id: cat.id!, name: cat.name })), [categories]);

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');

  const fishOptions = useMemo(
    () =>
      fishes
        .filter((fish) => !selectedCategoryId || fish.categoryId === selectedCategoryId)
        .map((fish) => ({ id: fish.id!, name: fish.name })),
    [fishes, selectedCategoryId],
  );

  // Log options for debugging
  useEffect(() => {
    console.log('📊 Options updated:', {
      tanks: tankOptions.length,
      categories: categoryOptions.length,
      fishes: fishOptions.length,
    });
  }, [tankOptions, categoryOptions, fishOptions]);

  // Create schema with current options
  const tankStockSchema = useMemo(
    () => createTankStockSchema(tankOptions, categoryOptions, fishOptions, !selectedCategoryId),
    [tankOptions, categoryOptions, fishOptions, selectedCategoryId],
  );

  // Form for adding new stock - recreate when schema changes
  const addStockForm = useForm<TankStockFormData>({
    resolver: yupResolver(tankStockSchema),
    defaultValues: {
      tankId: '',
      categoryId: '',
      fishId: '',
      size: 'medium',
      quantity: 0,
      estimatedPrice: 0,
      purpose: 'sale',
    },
  });

  // Reset resolver when schema changes
  useEffect(() => {
    const subscription = addStockForm.watch(() => {});
    return () => subscription.unsubscribe();
  }, [addStockForm, tankStockSchema]);

  // Watch categoryId changes to filter fish options
  const watchedCategoryId = addStockForm.watch('categoryId');

  useEffect(() => {
    const categoryId = String(watchedCategoryId || '');
    if (categoryId !== selectedCategoryId) {
      setSelectedCategoryId(categoryId);
      if (categoryId) {
        addStockForm.setValue('fishId', '');
      }
    }
  }, [watchedCategoryId, selectedCategoryId, addStockForm]);

  // Update resolver when schema changes
  useEffect(() => {
    addStockForm.clearErrors();
  }, [tankStockSchema, addStockForm]);

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const fishesData = await fishService.getAllFishes();
      const categoriesData = await fishService.getAllCategories();
      setFishes(fishesData);
      setCategories(categoriesData);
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
  const handleOpenEditDialog = (stock: TankStock) => {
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
  };

  const handleCloseDialog = () => {
    setOpenDialog(false);
    setEditingStock(null);
  };

  const handleOpenAddDialog = () => {
    op.current = newId();
    setEstimated(false);
    setSelectedCategoryId('');
    addStockForm.reset({
      tankId: '',
      categoryId: '',
      fishId: '',
      quantity: 0,
      estimatedPrice: 0,
      purpose: 'sale',
    });
    setOpenAddDialog(true);
  };

  const handleCloseAddDialog = () => {
    setOpenAddDialog(false);
    setSelectedCategoryId('');
    addStockForm.reset();
  };

  const handleAddNewStock = async (data: TankStockFormData) => {
    setLoading(true);
    try {
      const dest = destination(String(data.tankId));
      const tank = tanks.find((t) => t.id === dest.tankId);
      const fish = fishes.find((f) => f.id === data.fishId);
      const category = categories.find((c) => c.id === fish?.categoryId);

      if (!tank || !fish) {
        throw new Error('Tank veya balık bulunamadı');
      }

      await receive(
        {
          ...dest,
          fishTypeId: fish.id!,
          categoryName: category?.name || '',
          quantity: Number(data.quantity),
          size: data.size as 'small' | 'medium' | 'large',
          estimatedPrice: data.estimatedPrice || 0,
          purpose: data.purpose as StockPurpose,
          estimated,
        },
        op.current,
      );
      notice({
        variant: 'success',
        title: 'Başarılı',
        message: 'Stok eklendi',
        buttonTitle: 'Tamam',
      });

      handleCloseAddDialog();
      loadData();
    } catch (error) {
      console.error('Error adding stock:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: error instanceof Error ? error.message : 'Stok eklenirken hata oluştu',
        buttonTitle: 'Tamam',
      });
    } finally {
      setLoading(false);
    }
  };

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
  const { period } = usePeriod();
  const [fish, setFish] = useState('');
  const [size, setSize] = useState('');
  const [precision, setPrecision] = useState('');
  const [category, setCategory] = useState('');
  const sizeText = stockLabel;
  const filteredStocks = tankStocks.filter(
    (x) =>
      inPeriod(x.lastUpdated, period) &&
      (!selectedTankId || x.tankId === selectedTankId) &&
      (!fish || x.fishTypeId === fish) &&
      (!category || x.categoryName === category) &&
      (!size || (x.size || 'medium') === size) &&
      (!precision || (x.unknown ? 'unknown' : x.estimated ? 'estimated' : 'exact') === precision) &&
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
  const estimates = filteredStocks.filter((x) => x.estimated);
  const quantity = (rows: TankStock[]) => rows.reduce((n, x) => n + x.quantity, 0).toLocaleString('tr-TR');
  useQuickEntry(handleOpenAddDialog);
  const deleteReason = useDeleteBlocks('stock', tankStocks);
  // The inventory listener refreshes the list after a delete.
  const bulkDelete = useBulkDelete<TankStock>(
    (x) => `${x.tankName} · ${x.fishTypeName}`,
    (ids) => deleteRecords('stock', ids),
  );

  return (
    <Box sx={{ p: { xs: 2, sm: 3 } }}>
      <Workspace
        title="Stok yönetimi"
        label="Son güncelleme"
        count={filteredStocks.length}
        loading={loading}
        series={[
          group(
            'Türlere göre net adet',
            exact,
            (x) => x.fishTypeName,
            (x) => x.quantity,
            false,
          ),
          group(
            'Türlere göre tahmini adet',
            estimates,
            (x) => x.fishTypeName,
            (x) => x.quantity,
            false,
          ),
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
          group(
            'Boy ve sayım türü',
            filteredStocks,
            (x) => sizeText(x) + (x.estimated ? ' · Tahmini' : ' · Net'),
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
              ['Net stok değeri', currency(exact.reduce((n, x) => n + x.quantity * (x.unitCost || 0), 0))],
              ['Balık ölümü', filteredStocks.reduce((n, x) => n + (x.deathCount || 0), 0)],
              ['Ölüm zararı', currency(filteredStocks.reduce((n, x) => n + (x.totalDeathLoss || 0), 0))],
            ]}
          />
        }
        filters={
          <FilterBar
            query={query}
            setQuery={setQuery}
            active={[selectedTankId, fish, category, size, precision].filter(Boolean).length}
            clear={() => {
              setSelectedTankId('');
              setFish('');
              setCategory('');
              setSize('');
              setPrecision('');
            }}
          >
            <select aria-label="Tank" value={selectedTankId} onChange={(e) => setSelectedTankId(e.target.value)}>
              <option value="">Tüm tanklar</option>
              {tanks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.code} · {t.name}
                </option>
              ))}
            </select>
            <select aria-label="Kategori" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">Kategori</option>
              {[...new Set(tankStocks.map((x) => x.categoryName).filter(Boolean))].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <select aria-label="Balık türü" value={fish} onChange={(e) => setFish(e.target.value)}>
              <option value="">Balık türü</option>
              {fishes.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
            <select aria-label="Boy" value={size} onChange={(e) => setSize(e.target.value)}>
              <option value="">Boy</option>
              <option value="small">Küçük</option>
              <option value="medium">Orta</option>
              <option value="large">Büyük</option>
            </select>
            <select aria-label="Sayım" value={precision} onChange={(e) => setPrecision(e.target.value)}>
              <option value="">Sayım</option>
              <option value="exact">Net</option>
              <option value="estimated">Tahmini</option>
              <option value="unknown">Sayılmadı</option>
            </select>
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
                  <small>
                    {tanks.find((t) => t.id === x.tankId)?.code} · {displayDate(x.lastUpdated)}
                  </small>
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
                <b>
                  {portion(x)}
                  <small>{x.unknown ? 'Sayılmadı' : x.estimated ? 'Tahmini' : 'Net'}</small>
                </b>
              ),
              (x) => x.quantity,
            ],
            ['Birim maliyet', (x) => (x.unitCost === 0 ? 'Kendi üretim' : currency(x.unitCost)), (x) => x.unitCost],
            ['Toplam maliyet', (x) => currency(x.totalCost || x.quantity * (x.unitCost || 0)), (x) => x.totalCost],
            ['Kullanım amacı', (x) => purposeLabels[stockPurpose(x)]],
            [
              'Tahmini fiyat',
              (x) => (includedInSaleValue(x) ? currency(x.estimatedPrice) : 'Hesap dışı'),
              (x) => (includedInSaleValue(x) ? x.estimatedPrice : 0),
            ],
            ['Ölüm', (x) => x.deathCount || 0, (x) => x.deathCount],
            ['Zarar', (x) => currency(x.totalDeathLoss), (x) => x.totalDeathLoss],
          ]}
          actions={(x) => (
            <>
              <RecordActions
                edit={() => handleOpenEditDialog(x)}
                remove={() => bulkDelete.remove([x])}
                removeReason={deleteReason(x)}
              />
              <Button size="small" onClick={() => setPurposeStock(x)}>
                Kullanım amacı
              </Button>
            </>
          )}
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

        {/* Add New Stock Dialog */}
        <Dialog className="bom-editor" open={openAddDialog} onClose={handleCloseAddDialog} maxWidth="sm" fullWidth>
          <DialogTitle>Yeni Stok Ekle</DialogTitle>
          <DialogContent>
            <Box sx={{ mt: 2 }}>
              {countField}
              <Form
                id="stock-add"
                form={addStockForm}
                schema={tankStockSchema}
                onSubmit={addStockForm.handleSubmit(handleAddNewStock)}
              />
            </Box>
          </DialogContent>
          <DialogActions>
            <Button onClick={handleCloseAddDialog}>İptal</Button>
            <Button form="stock-add" type="submit" variant="contained" disabled={loading}>
              Ekle
            </Button>
          </DialogActions>
        </Dialog>
      </Workspace>
    </Box>
  );
};

export default TankStocksPage;
