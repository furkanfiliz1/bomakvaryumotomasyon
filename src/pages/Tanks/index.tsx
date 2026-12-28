import { useNavigate } from 'react-router-dom';
import { RecordTable, RecordActions } from 'src/components/shared/RecordTable';
import { Workspace, FilterBar, group } from 'src/components/Workspace';
import { useState, useEffect, useMemo } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  IconButton,
  Alert,
  Stack,
  Typography,
} from '@mui/material';
import BlockIcon from '@mui/icons-material/Block';
import { tankService } from '../../services/tankService';
import { Tank, TankStock } from '../../types/tank';
import { breedingService } from '../../services/breedingService';
import { isFryTank, portion, stockLabel } from '../../utils/partitions';
import {
  tankListRows,
  rowsForTankScope,
  matchesTankSearch,
  tankListSummary,
  canRemoveLegacyTank,
  type TankListRow,
  type TankListScope,
} from '../../utils/tankList';
import { Form, useNotice } from '@components';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { tankSchema, TankFormData } from './tanks.validation';
import { useBulkDelete, useDeleteBlocks } from 'src/hooks/useDelete';
import { newId } from '../../services/layoutService';
import { useSaleCart } from '../../components/sales/SaleCartProvider';
import { deleteRecords } from 'src/services/deleteService';

const TanksPage = () => {
  const notice = useNotice();
  const cart = useSaleCart();
  const [cleanup, setCleanup] = useState(false);
  const [stockReview, setStockReview] = useState<TankListRow>();
  const [allStocks, setAllStocks] = useState<TankStock[]>([]);

  const [tanks, setTanks] = useState<TankListRow[]>([]);
  const [managed, setManaged] = useState(false);
  const [scope, setScope] = useState<TankListScope>('current');
  const [inventorySummary, setInventorySummary] = useState<ReturnType<typeof tankListSummary>>();
  const [loading, setLoading] = useState(false);
  const [openDialog, setOpenDialog] = useState(false);
  const [editingTankId, setEditingTankId] = useState<string | null>(null);
  const [filterCode, setFilterCode] = useState<string>('');

  // Form
  const form = useForm<TankFormData>({
    resolver: yupResolver(tankSchema),
    defaultValues: {
      name: '',
      code: '',
    },
  });

  // Filtered tanks
  const [query, setQuery] = useState('');
  const [showRemoved, setShowRemoved] = useState(false);
  const scopedRows = useMemo(() => rowsForTankScope(tanks, scope, showRemoved), [tanks, scope, showRemoved]);
  const [status, setStatus] = useState('');
  const [fryOnly, setFryOnly] = useState(false);
  const filteredTanks = scopedRows.filter(
    (x) =>
      (!filterCode || x.id === filterCode) &&
      matchesTankSearch(x, query) &&
      (!fryOnly || isFryTank(x, x.slot)) &&
      (!status || (x.isActive ? 'active' : 'inactive') === status),
  );
  const changeScope = (next: TankListScope) => {
    setScope(next);
    setQuery('');
    setFilterCode('');
    setStatus('');
    setFryOnly(false);
    setShowRemoved(false);
  };
  const usage = (x: TankListRow) => x.usage;

  useEffect(() => {
    loadTanks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadTanks = async () => {
    setLoading(true);
    try {
      const [data, pairs, batches] = await Promise.all([
        tankService.getInventoryView(),
        breedingService.getPairs(),
        breedingService.getBatches(),
      ]);
      setManaged(!!data.published);
      const rows = tankListRows(
        data.tanks,
        [...data.stocks, ...(data.archivedStocks || [])],
        pairs,
        batches,
        data.published,
      );
      setTanks(rows);
      setAllStocks([...data.stocks, ...(data.archivedStocks || [])]);
      setInventorySummary(tankListSummary(rows, data.published));
    } catch (error) {
      setInventorySummary(undefined);
      console.error('Error loading tanks:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Tanklar yüklenirken hata oluştu',
        buttonTitle: 'Tamam',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleOpenDialog = (tank?: Tank) => {
    if (tank) {
      setEditingTankId(tank.id || null);
      form.reset({
        name: tank.name,
        code: tank.code,
      });
    } else {
      setEditingTankId(null);
      form.reset({
        name: '',
        code: '',
      });
    }
    setOpenDialog(true);
  };

  const handleCloseDialog = () => {
    setOpenDialog(false);
    setEditingTankId(null);
  };

  const handleSubmit = async (data: TankFormData) => {
    setLoading(true);
    try {
      const tankData = {
        ...data,
        isActive: editingTankId ? (tanks.find((tank) => tank.id === editingTankId)?.isActive ?? true) : true,
      };

      if (editingTankId) {
        await tankService.updateTank(editingTankId, tankData);
        notice({
          variant: 'success',
          title: 'Başarılı',
          message: 'Tank güncellendi',
          buttonTitle: 'Tamam',
        });
      } else {
        await tankService.addTank(tankData);
        notice({
          variant: 'success',
          title: 'Başarılı',
          message: 'Tank eklendi',
          buttonTitle: 'Tamam',
        });
      }
      handleCloseDialog();
      loadTanks();
    } catch (error) {
      console.error('Error saving tank:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Tank kaydedilirken hata oluştu',
        buttonTitle: 'Tamam',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDeactivate = async (id: string) => {
    if (!window.confirm('Bu tankı devre dışı bırakmak istediğinize emin misiniz?')) {
      return;
    }

    setLoading(true);
    try {
      await tankService.deactivateTank(id);
      notice({
        variant: 'success',
        title: 'Başarılı',
        message: 'Tank devre dışı bırakıldı',
        buttonTitle: 'Tamam',
      });
      loadTanks();
    } catch (error) {
      console.error('Error deactivating tank:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: error instanceof Error ? error.message : 'Tank kapatılamadı',
        buttonTitle: 'Tamam',
      });
    } finally {
      setLoading(false);
    }
  };

  async function removeLegacy(rows: TankListRow[], removed: boolean) {
    if (loading || !rows.length) return;
    if (
      !window.confirm(
        removed
          ? rows.length +
              ' boş eski tank listeden kaldırılsın mı? Satış ve tahsilat geçmişi korunur, tank adı gösterilmez.'
          : 'Eski tank tekrar kapalı tanklar listesine alınsın mı?',
      )
    )
      return;
    setLoading(true);
    const failures: string[] = [];
    for (const row of rows) {
      try {
        await tankService.setLegacyTankRemoved(row.tankId, removed);
      } catch (e) {
        failures.push(row.code + ': ' + (e as Error).message);
      }
    }
    await loadTanks();
    if (failures.length)
      notice({
        variant: 'error',
        title: 'Bazı tanklar kaldırılamadı',
        message: failures.join(' · '),
        buttonTitle: 'Tamam',
      });
  }
  const removable = filteredTanks.filter(canRemoveLegacyTank);
  const reviewStocks = allStocks.filter((s) => s.tankId === stockReview?.tankId && (s.quantity > 0 || s.unknown));
  const unplacedDeleteReason = (row: TankListRow) => {
    if (row.scope !== 'unplaced') return 'Yerleşim dışı kayıt değil';
    if (row.usage === 'Çift var' || row.usage === 'Yavru var' || row.usage === 'Konum belirsiz')
      return 'Aktif üretim kaydı var';
    if (allStocks.some((s) => s.tankId === row.tankId && s.id && cart.reserved(s.id) > 0)) return 'Sepette balık var';
    return undefined;
  };
  async function deleteUnplaced(rows: TankListRow[]) {
    if (loading || !rows.length || rows.some(unplacedDeleteReason)) return;
    const codes = rows.map((row) => row.code).join(', ');
    if (
      !window.confirm(
        codes + ' tankları ve içlerindeki deneme stokları silinsin mi? Satış, ölüm ve geçmiş kayıtları değişmez.',
      )
    )
      return;
    setLoading(true);
    const failures: string[] = [];
    for (const row of rows) {
      try {
        await tankService.removeUnplacedTank(
          row.tankId,
          allStocks.filter((s) => s.tankId === row.tankId),
          newId(),
        );
      } catch (e) {
        failures.push(row.code + ': ' + (e as Error).message);
      }
    }
    setStockReview(undefined);
    await loadTanks();
    if (failures.length)
      notice({
        variant: 'error',
        title: 'Bazı tanklar silinemedi',
        message: failures.join(' · '),
        buttonTitle: 'Tamam',
      });
  }
  const cleanupCount = tanks.filter((t) => t.scope !== 'current' && (!t.legacyRemoved || t.usage !== 'Boş')).length;
  const navigate = useNavigate();
  const persistedDeleteReason = useDeleteBlocks('tank', tanks);
  const deleteReason = (x: TankListRow) =>
    x.slot ? 'Yerleşim planında' : x.legacyRemoved ? 'Listeden kaldırıldı' : persistedDeleteReason({ id: x.tankId });
  const bulkDelete = useBulkDelete<TankListRow>(
    (x) => x.code || x.name,
    (ids) => deleteRecords('tank', ids),
    loadTanks,
  );
  return (
    <Box sx={{ p: { xs: 2, sm: 3 } }}>
      <Workspace
        title="Tanklar"
        label="Güncel envanter"
        showPeriod={false}
        loading={loading}
        count={filteredTanks.length}
        action={
          <Button variant="contained" onClick={() => (managed ? navigate('/layout') : handleOpenDialog())}>
            {managed ? 'Yerleşimi aç' : '＋ Yeni tank'}
          </Button>
        }
        summary={
          <Box sx={{ mb: 1.5, display: 'grid', gap: 1 }}>
            {inventorySummary && (
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, fontSize: 13, alignItems: 'center' }}>
                <span>
                  <b>{inventorySummary.physical}</b> fiziksel tank
                </span>
                <span>
                  <b>{inventorySummary.sections}</b> bölüm
                </span>
                <span>
                  <b>{inventorySummary.occupied}</b> dolu
                </span>
                <span>
                  <b>{inventorySummary.empty}</b> boş
                </span>
                {!!inventorySummary.uncertain && (
                  <span>
                    <b>{inventorySummary.uncertain}</b> konum kontrolü
                  </span>
                )}
                {!!inventorySummary.missing && (
                  <span role="alert" style={{ color: '#b45309' }}>
                    {inventorySummary.missing} plan tankının envanter kaydı bulunamadı; bölüm sayısı eksik olabilir.
                  </span>
                )}
              </Box>
            )}
            {(cleanup || cleanupCount > 0) && (
              <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
                <Button
                  size="small"
                  variant="outlined"
                  onClick={() => {
                    setCleanup(!cleanup);
                    changeScope(cleanup ? 'current' : 'unplaced');
                  }}
                >
                  {cleanup ? 'Güncel tanklara dön' : 'Eski kayıtları temizle (' + cleanupCount + ')'}
                </Button>
                {cleanup &&
                  (
                    [
                      ['unplaced', 'Yerleşimden kalanlar'],
                      ['archive', 'Eski manuel tanklar'],
                      ['closedArchive', 'Kapalı eski tanklar'],
                    ] as [TankListScope, string][]
                  ).map(([key, label]) => (
                    <Button
                      key={key}
                      size="small"
                      variant={scope === key ? 'contained' : 'outlined'}
                      aria-pressed={scope === key}
                      onClick={() => changeScope(key)}
                    >
                      {label} ({rowsForTankScope(tanks, key).length})
                    </Button>
                  ))}
              </Box>
            )}
          </Box>
        }
        series={[
          group('Tank durumu', rowsForTankScope(tanks, 'current'), (x) =>
            x.legacyRemoved ? 'Kaldırıldı' : x.legacyClosed ? 'Kapalı' : x.isActive ? 'Aktif' : 'Pasif',
          ),
          group('Tank kullanımı', rowsForTankScope(tanks, 'current'), (x) =>
            x.usage === 'Boş' ? 'Boş' : x.usage === 'Konum belirsiz' ? 'Kontrol gerekli' : 'Dolu',
          ),
        ]}
        filters={
          <FilterBar
            query={query}
            setQuery={setQuery}
            singleRow
            showPeriod={false}
            active={Number(!!filterCode) + Number(!!status) + Number(fryOnly)}
            clear={() => {
              setFilterCode('');
              setStatus('');
              setFryOnly(false);
            }}
          >
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input type="checkbox" checked={fryOnly} onChange={(e) => setFryOnly(e.target.checked)} />
              Yavru tankları
            </label>
            <select aria-label="Tank kodu" value={filterCode} onChange={(e) => setFilterCode(e.target.value)}>
              <option value="">Tank kodu</option>
              {scopedRows.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.code}
                </option>
              ))}
            </select>
            <select
              aria-label="Durum"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setFilterCode('');
              }}
            >
              <option value="">Tüm durumlar</option>
              <option value="active">Aktif</option>
              <option value="inactive">Pasif</option>
            </select>
          </FilterBar>
        }
      >
        {(scope === 'archive' || scope === 'closedArchive') && (
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 1,
              px: 2,
              py: 1,
            }}
          >
            {scope === 'closedArchive' && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input type="checkbox" checked={showRemoved} onChange={(e) => setShowRemoved(e.target.checked)} />
                Kaldırılanları göster
              </label>
            )}
            {!!removable.length && (
              <Button
                color="warning"
                size="small"
                disabled={loading}
                onClick={() => void removeLegacy(removable, true)}
              >
                Boş eski tankları kaldır ({removable.length})
              </Button>
            )}
          </Box>
        )}
        <RecordTable
          key={scope}
          rows={filteredTanks}
          columns={[
            ['Tank kodu', (x) => <b>{x.code}</b>, (x) => x.code],
            ['Oda / Tank', (x) => x.roomName || x.name, (x) => x.roomName || x.name],
            [
              'Durum',
              (x) => (
                <span className={'bom-tag ' + (x.isActive ? '' : 'warm')}>
                  {x.legacyRemoved ? 'Kaldırıldı' : x.legacyClosed ? 'Kapalı' : x.isActive ? 'Aktif' : 'Pasif'}
                </span>
              ),
              (x) => Number(x.isActive),
            ],
            ['Kullanım', (x) => usage(x) + (isFryTank(x, x.slot) ? ' · Yavru tankı' : ''), usage],
          ]}
          actions={(x) => (
            <>
              {x.scope === 'current' && x.isActive && (
                <Button
                  size="small"
                  disabled={loading}
                  onClick={async () => {
                    setLoading(true);
                    try {
                      await tankService.setFryTankPreference(x.tankId, x.slot || 'main', !isFryTank(x, x.slot));
                      await loadTanks();
                    } catch (e) {
                      notice({ variant: 'error', title: 'Hata', message: (e as Error).message, buttonTitle: 'Tamam' });
                      setLoading(false);
                    }
                  }}
                >
                  {isFryTank(x, x.slot) ? 'Yavru işaretini kaldır' : 'Yavru tankı yap'}
                </Button>
              )}
              {x.slot ? (
                <Button onClick={() => navigate('/layout', { state: { tank: x.tankId, slot: x.slot } })}>
                  Planda aç
                </Button>
              ) : managed ? null : (
                <>
                  <IconButton
                    aria-label="Pasife al"
                    title="Pasife al"
                    disabled={!x.isActive}
                    onClick={() => x.id && handleDeactivate(x.id)}
                  >
                    <BlockIcon />
                  </IconButton>
                  <RecordActions edit={() => handleOpenDialog(x)} />
                </>
              )}
              {x.scope === 'unplaced' && x.usage === 'Stoklu' && (
                <Button size="small" onClick={() => setStockReview(x)}>
                  Stokları incele
                </Button>
              )}
              {x.scope === 'unplaced' && (
                <RecordActions remove={() => void deleteUnplaced([x])} removeReason={unplacedDeleteReason(x)} />
              )}
              {canRemoveLegacyTank(x) && (
                <Button size="small" color="warning" disabled={loading} onClick={() => void removeLegacy([x], true)}>
                  Listeden kaldır
                </Button>
              )}
              {x.scope === 'archive' && x.legacyRemoved && !x.inventoryId && (
                <Button size="small" disabled={loading} onClick={() => void removeLegacy([x], false)}>
                  Geri göster
                </Button>
              )}
              {x.scope !== 'unplaced' && !x.slot && !x.legacyRemoved && (
                <RecordActions remove={() => bulkDelete.remove([x])} removeReason={deleteReason(x)} />
              )}
            </>
          )}
          bulk={
            managed && scope === 'current'
              ? undefined
              : scope === 'unplaced'
                ? { remove: (rows) => void deleteUnplaced(rows), busy: loading, reason: unplacedDeleteReason }
                : { ...bulkDelete, reason: deleteReason }
          }
        />
        <Dialog open={!!stockReview} onClose={() => !loading && setStockReview(undefined)} fullWidth maxWidth="sm">
          <DialogTitle>{stockReview?.code} · Yerleşimden kalan stoklar</DialogTitle>
          <DialogContent>
            <Stack spacing={1.5}>
              <Alert severity="warning">
                Sil dediğinde bu tank ve tüm deneme stokları tek işlemde kaldırılır. Gerçek balık varsa önce doğru tanka
                taşı.
              </Alert>
              {!reviewStocks.length && <Typography>Stok kalmadı.</Typography>}
              {reviewStocks.map((s) => (
                <Box key={s.id} display="flex" justifyContent="space-between" alignItems="center" gap={1}>
                  <Box>
                    <Typography fontWeight={600}>
                      {s.fishTypeName} · {portion(s)} adet
                    </Typography>
                    <Typography variant="body2">{stockLabel(s)}</Typography>
                  </Box>
                </Box>
              ))}
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button disabled={loading} onClick={() => setStockReview(undefined)}>
              Kapat
            </Button>
            <Button
              color="error"
              variant="contained"
              disabled={loading || !stockReview || !!unplacedDeleteReason(stockReview)}
              onClick={() => stockReview && void deleteUnplaced([stockReview])}
            >
              Tankı sil
            </Button>
          </DialogActions>
        </Dialog>
        <Dialog className="bom-editor" open={openDialog} onClose={handleCloseDialog} maxWidth="sm" fullWidth>
          <DialogTitle>{editingTankId ? 'Tank Düzenle' : 'Yeni Tank Ekle'}</DialogTitle>
          <DialogContent>
            <Box sx={{ mt: 1 }}>
              <Form
                form={form}
                schema={tankSchema}
                onSubmit={(e) => {
                  e.preventDefault();
                  form.handleSubmit(handleSubmit)();
                }}
              />
            </Box>
          </DialogContent>
          <DialogActions>
            <Button onClick={handleCloseDialog}>İptal</Button>
            <Button onClick={form.handleSubmit(handleSubmit)} variant="contained" disabled={loading}>
              {editingTankId ? 'Güncelle' : 'Ekle'}
            </Button>
          </DialogActions>
        </Dialog>
      </Workspace>
    </Box>
  );
};

export default TanksPage;
