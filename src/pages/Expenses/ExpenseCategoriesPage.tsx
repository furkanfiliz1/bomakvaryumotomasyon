import { useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Checkbox,
  FormControlLabel,
  Stack,
} from '@mui/material';
import { useExpenseCategories } from '../../hooks/useExpenseCategories';
import { expenseCategoryService, ExpenseCategoryRecord } from '../../services/expenseCategoryService';
import { Workspace, FilterBar, matchesSearch, group } from '../../components/Workspace';
import { RecordTable, RecordActions } from '../../components/shared/RecordTable';
import { useLocation } from 'react-router-dom';
import { useBulkDelete, useDeleteBlocks } from '../../hooks/useDelete';
import { deleteRecords } from '../../services/deleteService';
type Values = { name: string; description: string; isActive: boolean };
export default function ExpenseCategoriesPage() {
  const { categories, loading, error } = useExpenseCategories();
  const location = useLocation();
  const [open, setOpen] = useState(!!location.state?.categoryName);
  const [id, setId] = useState<string>();
  const [status, setStatus] = useState(''),
    [query, setQuery] = useState(''),
    [formError, setFormError] = useState('');
  const {
    register,
    reset,
    watch,
    setValue,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<Values>({ defaultValues: { name: location.state?.categoryName || '', description: '', isActive: true } });
  function edit(row?: ExpenseCategoryRecord) {
    setId(row?.id);
    setFormError('');
    reset(
      row
        ? { name: row.name, description: row.description, isActive: row.isActive }
        : { name: '', description: '', isActive: true },
    );
    setOpen(true);
  }
  const listed = categories.filter(
    (r) => (!status || (r.isActive ? 'active' : 'inactive') === status) && matchesSearch(query, r.name, r.description),
  );
  const deleteReason = useDeleteBlocks('expenseCategory', categories);
  // The category listener refreshes the list after a delete.
  const bulkDelete = useBulkDelete<ExpenseCategoryRecord>(
    (x) => x.name,
    (ids) => deleteRecords('expenseCategory', ids),
  );
  async function save(v: Values) {
    try {
      await expenseCategoryService.save(v, id);
      setOpen(false);
    } catch (e) {
      setFormError((e as Error).message);
    }
  }
  return (
    <Box sx={{ p: { xs: 2, sm: 3 } }}>
      {error && <Alert severity="error">Gider kategorileri okunamadı. {error}</Alert>}
      <Workspace
        title="Gider kategorileri"
        label="Kayıt dönemi"
        count={listed.length}
        loading={loading}
        series={[group('Durum', listed, (r) => (r.isActive ? 'Aktif' : 'Pasif'))]}
        action={
          <Button variant="contained" onClick={() => edit()} disabled={loading || !!error}>
            ＋ Yeni kategori
          </Button>
        }
        filters={
          <FilterBar query={query} setQuery={setQuery} active={Number(!!status)} clear={() => setStatus('')}>
            <select aria-label="Durum" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Tümü</option>
              <option value="active">Aktif</option>
              <option value="inactive">Pasif</option>
            </select>
          </FilterBar>
        }
      >
        <RecordTable
          rows={listed}
          columns={[
            ['Kategori', (r) => r.name],
            ['Açıklama', (r) => r.description || '—'],
            ['Durum', (r) => (r.isActive ? 'Aktif' : 'Pasif')],
          ]}
          actions={(r) => (
            <RecordActions edit={() => edit(r)} remove={() => bulkDelete.remove([r])} removeReason={deleteReason(r)} />
          )}
          bulk={{ ...bulkDelete, reason: deleteReason }}
        />
      </Workspace>
      <Dialog
        className="bom-editor"
        open={open}
        maxWidth="xs"
        fullWidth
        onClose={() => !isSubmitting && setOpen(false)}
      >
        <form onSubmit={handleSubmit(save)}>
          <DialogTitle>{id ? 'Kategori düzenle' : 'Yeni gider kategorisi'}</DialogTitle>
          <DialogContent>
            <Stack gap={2} pt={1}>
              <TextField
                label="Kategori adı"
                required
                InputLabelProps={{ shrink: true }}
                inputProps={{ maxLength: 80 }}
                {...register('name')}
              />
              <TextField
                label="Açıklama"
                multiline
                minRows={2}
                InputLabelProps={{ shrink: true }}
                {...register('description')}
              />
              <FormControlLabel
                label="Yeni giderlerde kullanılabilir"
                control={
                  <Checkbox checked={watch('isActive')} onChange={(e) => setValue('isActive', e.target.checked)} />
                }
              />
              {id && (
                <Alert severity="info">
                  Ad değişikliği veya pasife alma eski giderlerin kategori metnini değiştirmez. Düzenli gider uyarıları
                  kategori adıyla eşleşir.
                </Alert>
              )}
              {formError && <Alert severity="error">{formError}</Alert>}
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button disabled={isSubmitting} onClick={() => setOpen(false)}>
              İptal
            </Button>
            <Button type="submit" variant="contained" disabled={isSubmitting || loading || !!error}>
              Kaydet
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </Box>
  );
}
