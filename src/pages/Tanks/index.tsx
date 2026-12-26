import { useNavigate } from 'react-router-dom';
import { RecordTable, RecordActions } from 'src/components/shared/RecordTable';
import { Workspace, FilterBar, matchesSearch, usePeriod, group } from 'src/components/Workspace';
import { inPeriod } from 'src/utils/reportPeriod';
import { useState, useEffect, useMemo } from 'react';
import { Box, Button, Dialog, DialogTitle, DialogContent, DialogActions, IconButton } from '@mui/material';
import BlockIcon from '@mui/icons-material/Block';
import { tankService } from '../../services/tankService';
import { Tank } from '../../types/tank';
import { Form, useNotice } from '@components';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { tankSchema, TankFormData } from './tanks.validation';
import { useBulkDelete, useDeleteBlocks } from 'src/hooks/useDelete';
import { deleteRecords } from 'src/services/deleteService';

const TanksPage = () => {
  const notice = useNotice();

  const [tanks, setTanks] = useState<Tank[]>([]);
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
  const [occupied, setOccupied] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState('');
  const filteredTanks = matchedRows.filter(
    (x) =>
      inPeriod(x.createdAt, period) &&
      matchesSearch(query, x.code, x.name) &&
      (status === 'archive'
        ? !!x.archived
        : !x.archived && (!status || (x.isActive ? 'active' : 'inactive') === status)),
  );
  const usage = (x: Tank) => (x.archived ? 'Arşiv' : occupied.has(x.id || '') ? 'Stoklu' : 'Boş');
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
      const [data, stocks] = await Promise.all([tankService.getAllTanks(), tankService.getAllTankStocks()]);
      setOccupied(new Set(stocks.filter((x) => x.quantity > 0).map((x) => x.tankId)));
      setTanks(data);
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
  const deleteReason = useDeleteBlocks('tank', tanks);
  const bulkDelete = useBulkDelete<Tank>(
    (x) => x.code || x.name,
    (ids) => deleteRecords('tank', ids),
    loadTanks,
  );
  const managed = tanks.some((t) => !!t.inventoryId && !t.archived);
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
          group('Tank kullanımı', filteredTanks, usage),
        ]}
        filters={
          <FilterBar
            query={query}
            setQuery={setQuery}
            active={activeFilterCount + Number(!!status)}
            clear={() => {
              setFilterCode('');
              setFilterName('');
              setStatus('');
            }}
          >
            <select aria-label="Tank adı" value={filterName} onChange={(e) => setFilterName(e.target.value)}>
              <option value="">Tank adı</option>
              {tanks
                .filter((t) => (status === 'archive' ? t.archived : !t.archived))
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
            </select>
            <select aria-label="Tank kodu" value={filterCode} onChange={(e) => setFilterCode(e.target.value)}>
              <option value="">Tank kodu</option>
              {tanks
                .filter((t) => (status === 'archive' ? t.archived : !t.archived))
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
              <option value="archive">Eski tanklar · Arşiv</option>
            </select>
          </FilterBar>
        }
      >
        <RecordTable
          rows={filteredTanks}
          columns={[
            ['Tank kodu', (x) => <b>{x.code}</b>, (x) => x.code],
            ['Tank adı', (x) => x.name, (x) => x.name],
            [
              'Durum',
              (x) => <span className={'bom-tag ' + (x.isActive ? '' : 'warm')}>{x.isActive ? 'Aktif' : 'Pasif'}</span>,
              (x) => Number(x.isActive),
            ],
            ['Kullanım', usage, usage],
          ]}
          actions={(x) => (
            <>
              {x.archived ? null : x.inventoryId ? (
                <Button onClick={() => navigate('/layout', { state: { tank: x.id } })}>Planda aç</Button>
              ) : (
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
              <RecordActions remove={() => bulkDelete.remove([x])} removeReason={deleteReason(x)} />
            </>
          )}
          bulk={{ ...bulkDelete, reason: deleteReason }}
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
