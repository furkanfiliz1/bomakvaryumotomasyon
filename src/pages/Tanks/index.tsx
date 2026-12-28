import { useNavigate } from 'react-router-dom';
import { RecordTable, RecordActions } from 'src/components/shared/RecordTable';
import { Workspace, FilterBar, matchesSearch, usePeriod, group } from 'src/components/Workspace';
import { inPeriod } from 'src/utils/reportPeriod';
import { useState, useEffect, useMemo } from 'react';
import { Box, Button, Dialog, DialogTitle, DialogContent, DialogActions, IconButton } from '@mui/material';
import BlockIcon from '@mui/icons-material/Block';
import { tankService } from '../../services/tankService';
import { Tank } from '../../types/tank';
import { breedingService } from '../../services/breedingService';
import { isFryTank } from '../../utils/partitions';
import { tankListRows, type TankListRow } from '../../utils/tankList';
import { Form, useNotice } from '@components';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { tankSchema, TankFormData } from './tanks.validation';
import { useBulkDelete, useDeleteBlocks } from 'src/hooks/useDelete';
import { deleteRecords } from 'src/services/deleteService';

const TanksPage = () => {
  const notice = useNotice();

  const [tanks, setTanks] = useState<TankListRow[]>([]);
  const [managed, setManaged] = useState(false);
  const [scope, setScope] = useState<TankListRow['scope']>('current');
  const [loading, setLoading] = useState(false);
  const [openDialog, setOpenDialog] = useState(false);
  const [editingTankId, setEditingTankId] = useState<string | null>(null);
  const [filterName, setFilterName] = useState<string>('');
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
  const { period } = usePeriod();
  const matchedRows = useMemo(() => {
    let filtered = [...tanks];

    // Filter by name
    if (filterName) {
      filtered = filtered.filter((tank) => tank.id === filterName);
    }

    // Filter by code
    if (filterCode) {
      filtered = filtered.filter((tank) => tank.id === filterCode);
    }

    return filtered;
  }, [tanks, filterName, filterCode]);
  const [status, setStatus] = useState('');
  const [fryOnly, setFryOnly] = useState(false);
  const filteredTanks = matchedRows.filter(
    (x) =>
      inPeriod(x.createdAt, period) &&
      matchesSearch(query, x.code, x.name, x.physicalCode, x.roomName) &&
      x.scope === scope && (!fryOnly || isFryTank(x, x.slot)) && (!status || (x.isActive ? 'active' : 'inactive') === status),
  );
  const usage = (x: TankListRow) => x.usage;
  // Count active filters
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filterName) count++;
    if (filterCode) count++;
    return count;
  }, [filterName, filterCode]);

  useEffect(() => {
    loadTanks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadTanks = async () => {
    setLoading(true);
    try {
      const [data, pairs, batches] = await Promise.all([
        tankService.getInventoryView(), breedingService.getPairs(), breedingService.getBatches(),
      ]);
      setManaged(!!data.published);
      setTanks(tankListRows(data.tanks, [...data.stocks, ...(data.archivedStocks || [])], pairs, batches, data.published));
    } catch (error) {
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

  const navigate = useNavigate();
  const persistedDeleteReason = useDeleteBlocks('tank', tanks);
  const deleteReason = (x: TankListRow) =>
    x.slot ? 'Yerleşim planında' : persistedDeleteReason({ id: x.tankId });
  const bulkDelete = useBulkDelete<TankListRow>(
    (x) => x.code || x.name,
    (ids) => deleteRecords('tank', ids),
    loadTanks,
  );
  return (
    <Box sx={{ p: { xs: 2, sm: 3 } }}>
      <Workspace
        title="Tanklar"
        label="Kayıt tarihi"
        loading={loading}
        count={filteredTanks.length}
        action={
          <Button variant="contained" onClick={() => (managed ? navigate('/layout') : handleOpenDialog())}>
            {managed ? 'Yerleşimi aç' : '＋ Yeni tank'}
          </Button>
        }
        series={[
          group('Tank durumu', filteredTanks, (x) => (x.isActive ? 'Aktif' : 'Pasif')),
          group('Tank kullanımı', filteredTanks, (x) => x.usage === 'Boş' ? 'Boş' : x.usage === 'Konum belirsiz' ? 'Kontrol gerekli' : 'Dolu'),
        ]}
        filters={
          <FilterBar
            query={query}
            setQuery={setQuery}
            active={activeFilterCount + Number(!!status) + Number(scope !== 'current') + Number(fryOnly)}
            clear={() => {
              setFilterCode('');
              setFilterName('');
              setStatus('');
              setScope('current');
              setFryOnly(false);
            }}
          >
            {(managed || tanks.some((t) => t.scope === 'archive')) && (
              <select aria-label="Tank kapsamı" value={scope} onChange={(e) => {
                setScope(e.target.value as TankListRow['scope']);
                setFilterName('');
                setFilterCode('');
                setStatus('');
              }}>
                <option value="current">Plandaki bölümler ({tanks.filter((t) => t.scope === 'current').length})</option>
                <option value="unplaced">Plan dışı tanklar ({tanks.filter((t) => t.scope === 'unplaced').length})</option>
                <option value="archive">Eski tanklar ({tanks.filter((t) => t.scope === 'archive').length})</option>
              </select>
            )}
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <input type="checkbox" checked={fryOnly} onChange={(e) => setFryOnly(e.target.checked)} />
              Yavru tankları
            </label>
            <select aria-label="Tank adı" value={filterName} onChange={(e) => setFilterName(e.target.value)}>
              <option value="">Tank adı</option>
              {tanks
                .filter((t) => t.scope === scope)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
            </select>
            <select aria-label="Tank kodu" value={filterCode} onChange={(e) => setFilterCode(e.target.value)}>
              <option value="">Tank kodu</option>
              {tanks
                .filter((t) => t.scope === scope)
                .map((t) => (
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
                setFilterName('');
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
        <RecordTable
          rows={filteredTanks}
          columns={[
            ['Tank kodu', (x) => <b>{x.code}</b>, (x) => x.code],
            ['Oda / Tank', (x) => x.roomName || x.name, (x) => x.roomName || x.name],
            [
              'Durum',
              (x) => <span className={'bom-tag ' + (x.isActive ? '' : 'warm')}>{x.isActive ? 'Aktif' : 'Pasif'}</span>,
              (x) => Number(x.isActive),
            ],
            ['Kullanım', (x) => usage(x) + (isFryTank(x, x.slot) ? ' · Yavru tankı' : ''), usage],
          ]}
          actions={(x) => (
            <>
              {x.scope === 'current' && x.isActive && (
                <Button size="small" disabled={loading} onClick={async () => {
                  setLoading(true);
                  try {
                    await tankService.setFryTankPreference(x.tankId, x.slot || 'main', !isFryTank(x, x.slot));
                    await loadTanks();
                  } catch (e) {
                    notice({ variant: 'error', title: 'Hata', message: (e as Error).message, buttonTitle: 'Tamam' });
                    setLoading(false);
                  }
                }}>{isFryTank(x, x.slot) ? 'Yavru işaretini kaldır' : 'Yavru tankı yap'}</Button>
              )}
              {x.slot ? (
                <Button onClick={() => navigate('/layout', { state: { tank: x.tankId, slot: x.slot } })}>Planda aç</Button>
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
              {!x.slot && <RecordActions remove={() => bulkDelete.remove([x])} removeReason={deleteReason(x)} />}
            </>
          )}
          bulk={managed && scope === 'current' ? undefined : { ...bulkDelete, reason: deleteReason }}
        />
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

