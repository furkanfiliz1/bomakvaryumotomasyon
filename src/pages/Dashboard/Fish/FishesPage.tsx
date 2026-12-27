import { fishVisualStatus } from '../../Tanks/layout/fishSprites';
import { RecordTable, RecordActions } from 'src/components/shared/RecordTable';
import { displayDate, calendarDay } from 'src/utils/reportPeriod';
import { Workspace, FilterBar, matchesSearch, usePeriod, group } from 'src/components/Workspace';
import { inPeriod } from 'src/utils/reportPeriod';
import {
  Box,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Stack,
  useTheme,
} from '@mui/material';
import { useState, useEffect, useMemo } from 'react';
import { Form, useNotice } from '@components';
import { db } from '../../../config/firebase';
import { collection, addDoc, getDocs, doc, updateDoc } from 'firebase/firestore';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { createFishSpeciesSchema, createFishFilterSchema, FishSpeciesFormData } from './fish.validation';
import { useBulkDelete, useDeleteBlocks } from 'src/hooks/useDelete';
import { grades, gradeLabel } from '../../../utils/partitions';
import { deleteRecords } from 'src/services/deleteService';

interface FishCategory {
  id?: string;
  name: string;
  description?: string;
  createdAt?: Date;
}

interface Fish {
  id?: string;
  name: string;
  categoryId: string;
  categoryName?: string;
  availableSizes?: string[];
  gradePrices?: Record<string, number>;
  createdAt?: Date;
}

const FishesPage = () => {
  const theme = useTheme();
  const notice = useNotice();

  const [categories, setCategories] = useState<FishCategory[]>([]);
  const [fishes, setFishes] = useState<Fish[]>([]);
  const [loading, setLoading] = useState(false);

  // Fish Dialog
  const [openFishDialog, setOpenFishDialog] = useState(false);
  const [priceDraft, setPriceDraft] = useState<Record<string, string>>({});
  const [editingFishId, setEditingFishId] = useState<string | null>(null);

  // Create schema with current categories
  const fishSpeciesSchema = createFishSpeciesSchema(categories);

  // Create filter schema
  const fishFilterSchema = useMemo(() => createFishFilterSchema(categories), [categories]);

  // Add Fish Form
  const addFishForm = useForm<FishSpeciesFormData>({
    defaultValues: { name: '', categoryId: '', availableSizes: [] },
    resolver: yupResolver(fishSpeciesSchema),
  });

  // Edit Fish Form
  const editFishForm = useForm<FishSpeciesFormData>({
    defaultValues: { name: '', categoryId: '', availableSizes: [] },
    resolver: yupResolver(fishSpeciesSchema),
  });

  // Filter Form
  const filterForm = useForm({
    defaultValues: { name: '', categoryId: '' },
    resolver: yupResolver(fishFilterSchema),
  });

  const filterName = filterForm.watch('name');
  const filterCategoryId = filterForm.watch('categoryId');

  // Count active filters
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filterName) count++;
    if (filterCategoryId) count++;
    return count;
  }, [filterName, filterCategoryId]);

  // Filtered fishes based on form filters
  const [query, setQuery] = useState('');
  const [visualFilter, setVisualFilter] = useState('');
  const visualStatuses = useMemo(
    () =>
      new Map(
        fishes.map((f) => [
          f.id,
          fishVisualStatus(f.name, categories.find((c) => c.id === f.categoryId)?.name || f.categoryName),
        ]),
      ),
    [fishes, categories],
  );
  const visualCount = (kind: 'specific' | 'generic' | 'missing') =>
    [...visualStatuses.values()].filter((v) => v === kind).length;

  const { period } = usePeriod();
  const matchedRows = useMemo(() => {
    return fishes.filter((fish) => {
      const nameMatch = !filterName || fish.id === filterName;
      const categoryMatch = !filterCategoryId || fish.categoryId === filterCategoryId;
      return nameMatch && categoryMatch;
    });
  }, [fishes, filterName, filterCategoryId]);
  const filteredFishes = useMemo(
    () =>
      matchedRows.filter(
        (r) =>
          inPeriod(r.createdAt, period) &&
          (!visualFilter ||
            (visualFilter === 'needs'
              ? visualStatuses.get(r.id) !== 'specific'
              : visualStatuses.get(r.id) === visualFilter)) &&
          matchesSearch(query, r.name, r.categoryName, categories.find((c) => c.id === r.categoryId)?.name),
      ),
    [matchedRows, period, query, categories, visualFilter, visualStatuses],
  );

  const loadCategories = async () => {
    console.log('🔄 Kategoriler yükleniyor...');

    try {
      const categoriesCollection = collection(db, 'fishCategories');
      const snapshot = await getDocs(categoriesCollection);

      const categoriesArray: FishCategory[] = [];

      snapshot.forEach((doc) => {
        const data = doc.data();
        const category: FishCategory = {
          id: doc.id,
          name: data.name || '',
          description: data.description || '',
          createdAt: data.createdAt?.toDate() || new Date(),
        };
        categoriesArray.push(category);
      });

      setCategories(categoriesArray);
    } catch (error) {
      console.error('❌ Categories loading error:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Kategoriler yüklenirken hata oluştu',
        buttonTitle: 'Tamam',
      });
      setCategories([]);
    }
  };

  const loadFishes = async () => {
    setLoading(true);

    try {
      console.log('🎣 Firestore collection: fishes');

      const fishesCollection = collection(db, 'fishes');
      const snapshot = await getDocs(fishesCollection);

      console.log('🐠 Firestore snapshot:', {
        empty: snapshot.empty,
        size: snapshot.size,
      });

      const fishesArray: Fish[] = [];

      snapshot.forEach((doc) => {
        const data = doc.data();
        console.log(`🐟 Processing fish [${doc.id}]:`, data);

        // Kategori adını bul
        const category = categories.find((c) => c.id === data.categoryId);

        const fish: Fish = {
          id: doc.id,
          name: data.name || '',
          categoryId: data.categoryId || '',
          categoryName: category?.name || 'Bilinmiyor',
          availableSizes: data.availableSizes || [],
          gradePrices: data.gradePrices || {},
          createdAt: data.createdAt?.toDate() || new Date(),
        };

        console.log('✅ Fish processed:', fish);
        fishesArray.push(fish);
      });
      console.log('🎯 Final fishes array:', fishesArray);
      console.log('🔢 Fishes count:', fishesArray.length);

      setFishes(fishesArray);
      console.log('✅ setFishes called with:', fishesArray);
    } catch (error) {
      console.error('❌ Fishes loading error:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Balıklar yüklenirken hata oluştu',
        buttonTitle: 'Tamam',
      });
      setFishes([]);
    } finally {
      setLoading(false);
      console.log('🏁 Fishes loading finished');
    }
  };

  // Load categories on mount
  useEffect(() => {
    console.log('🚀 Fishes component mounting...');
    loadCategories();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load fishes after categories are loaded
  useEffect(() => {
    if (categories.length > 0) {
      console.log('📊 Categories loaded, now loading fishes...');
      loadFishes();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categories.length]);

  function prices() {
    const result: Record<string, number> = {};
    for (const [grade, raw] of Object.entries(priceDraft)) {
      if (!raw.trim()) continue;
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0) throw Error('Boy fiyatları negatif olamaz.');
      result[grade] = n;
    }
    return result;
  }
  const handleAddFish = async (values: FishSpeciesFormData) => {
    try {
      setLoading(true);
      console.log('🐟 Balık ekleniyor:', values.name);

      const fishData = {
        name: values.name,
        categoryId: values.categoryId,
        availableSizes: values.availableSizes || [],
        gradePrices: prices(),
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      console.log('🐠 Fish data to save:', fishData);

      const fishesCollection = collection(db, 'fishes');
      const docRef = await addDoc(fishesCollection, fishData);
      console.log('🆔 New fish ID:', docRef.id);
      console.log('✅ Fish saved successfully');

      notice({
        variant: 'success',
        title: 'Başarılı',
        message: 'Balık başarıyla eklendi',
        buttonTitle: 'Tamam',
      });

      addFishForm.reset();
      setOpenFishDialog(false);

      await loadFishes();
    } catch (error) {
      console.error('❌ Fish add error:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Balık eklenirken hata oluştu',
        buttonTitle: 'Tamam',
      });
    } finally {
      setLoading(false);
    }
  };

  const deleteReason = useDeleteBlocks('fish', fishes);
  const bulkDelete = useBulkDelete<Fish>(
    (x) => x.name,
    (ids) => deleteRecords('fish', ids),
    loadFishes,
  );

  const handleEditFish = (fish: Fish) => {
    setEditingFishId(fish.id || null);
    setPriceDraft(Object.fromEntries(Object.entries(fish.gradePrices || {}).map(([k, v]) => [k, String(v)])));
    editFishForm.reset({
      name: fish.name,
      categoryId: fish.categoryId,
      availableSizes: fish.availableSizes || [],
    });
    setOpenFishDialog(true);
  };

  const handleUpdateFish = async (values: FishSpeciesFormData) => {
    if (!editingFishId) return;

    try {
      setLoading(true);
      console.log('✏️ Balık güncelleniyor:', editingFishId);

      const fishData = {
        name: values.name,
        categoryId: values.categoryId,
        availableSizes: values.availableSizes || [],
        gradePrices: prices(),
        updatedAt: new Date(),
      };

      console.log('📝 Fish data to update:', fishData);

      const fishDoc = doc(db, 'fishes', editingFishId);
      await updateDoc(fishDoc, fishData);
      console.log('✅ Fish updated successfully');

      notice({
        variant: 'success',
        title: 'Başarılı',
        message: 'Balık başarıyla güncellendi',
        buttonTitle: 'Tamam',
      });

      setEditingFishId(null);
      setPriceDraft({});
      editFishForm.reset();
      setOpenFishDialog(false);

      await loadFishes();
    } catch (error) {
      console.error('❌ Fish update error:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Balık güncellenirken hata oluştu',
        buttonTitle: 'Tamam',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box sx={{ p: { xs: 2, sm: 3 } }}>
      <Workspace
        title="Balık türleri"
        label="Kayıt tarihi"
        loading={loading}
        count={filteredFishes.length}
        action={
          <Button
            variant="contained"
            disabled={!categories.length}
            onClick={() => {
              setPriceDraft({});
              setOpenFishDialog(true);
            }}
          >
            ＋ Yeni tür
          </Button>
        }
        filters={
          <FilterBar
            query={query}
            setQuery={setQuery}
            active={activeFilterCount + Number(!!visualFilter)}
            clear={() => {
              filterForm.reset();
              setVisualFilter('');
            }}
          >
            <select aria-label="Balık adı" {...filterForm.register('name')}>
              <option value="">Balık adı</option>
              {fishes.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
            <select aria-label="Kategori" {...filterForm.register('categoryId')}>
              <option value="">Kategori</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select aria-label="Görsel durumu" value={visualFilter} onChange={(e) => setVisualFilter(e.target.value)}>
              <option value="">Tüm görseller</option>
              <option value="needs">Görsel gerekli ({visualCount('generic') + visualCount('missing')})</option>
              <option value="missing">Görsel yok ({visualCount('missing')})</option>
              <option value="generic">Benzer görsel ({visualCount('generic')})</option>
              <option value="specific">Özel görsel ({visualCount('specific')})</option>
            </select>
          </FilterBar>
        }
        total={!loading && !categories.length ? 'Önce bir balık kategorisi ekleyin.' : undefined}
        series={[
          group(
            'Kategori başına tür',
            filteredFishes,
            (x) => categories.find((c) => c.id === x.categoryId)?.name || x.categoryName,
          ),
          group(
            'Boy seçenekleri',
            filteredFishes.flatMap((x) => x.availableSizes || []),
            (x) => ({ small: 'Küçük', medium: 'Orta', large: 'Büyük' })[x],
          ),
        ]}
      >
        <RecordTable
          rows={filteredFishes}
          columns={[
            ['Balık adı', (x) => <b>{x.name}</b>, (x) => x.name],
            [
              'Kategori',
              (x) => categories.find((c) => c.id === x.categoryId)?.name || x.categoryName,
              (x) => x.categoryName,
            ],
            [
              'Mevcut boyutlar',
              (x) =>
                x.availableSizes?.map((v) => ({ small: 'Küçük', medium: 'Orta', large: 'Büyük' })[v] || v).join(', '),
            ],
            [
              'Yerleşim görseli',
              (x) =>
                ({ specific: 'Özel görsel', generic: 'Benzer görsel', missing: 'Görsel yok' })[
                  visualStatuses.get(x.id) || 'missing'
                ],
              (x) => visualStatuses.get(x.id),
            ],
            ['Kayıt tarihi', (x) => displayDate(x.createdAt), (x) => calendarDay(x.createdAt)],
          ]}
          actions={(x) => (
            <RecordActions
              edit={() => handleEditFish(x)}
              remove={() => bulkDelete.remove([x])}
              removeReason={deleteReason(x)}
            />
          )}
          bulk={{ ...bulkDelete, reason: deleteReason }}
        />
        <Dialog
          className="bom-editor"
          open={openFishDialog}
          onClose={() => {
            setOpenFishDialog(false);
            setEditingFishId(null);
            setPriceDraft({});
            addFishForm.reset();
            editFishForm.reset();
          }}
          maxWidth="sm"
          fullWidth
        >
          <DialogTitle sx={{ fontWeight: 600, color: theme.palette.dark[800] }}>
            {editingFishId ? 'Balık Güncelle' : 'Yeni Balık Ekle'}
          </DialogTitle>
          <DialogContent sx={{ pt: 3 }}>
            <Form
              form={editingFishId ? editFishForm : addFishForm}
              schema={fishSpeciesSchema}
              onSubmit={(e) => {
                e.preventDefault();
                if (editingFishId) {
                  editFishForm.handleSubmit(handleUpdateFish)();
                } else {
                  addFishForm.handleSubmit(handleAddFish)();
                }
              }}
            />
            <Stack spacing={1} sx={{ mt: 2 }}>
              <strong>Boy grubuna göre birim satış fiyatı (₺)</strong>
              {grades.map((grade) => (
                <TextField
                  key={grade}
                  size="small"
                  type="number"
                  label={gradeLabel(grade)}
                  inputProps={{ min: 0, step: 0.01 }}
                  value={priceDraft[grade] ?? ''}
                  onChange={(e) => setPriceDraft((old) => ({ ...old, [grade]: e.target.value }))}
                />
              ))}
            </Stack>
          </DialogContent>
          <DialogActions sx={{ p: 2 }}>
            <Button
              onClick={() => {
                setOpenFishDialog(false);
                setEditingFishId(null);
                setPriceDraft({});
                addFishForm.reset();
                editFishForm.reset();
              }}
            >
              İptal
            </Button>
            <Button
              onClick={() => {
                if (editingFishId) {
                  editFishForm.handleSubmit(handleUpdateFish)();
                } else {
                  addFishForm.handleSubmit(handleAddFish)();
                }
              }}
              variant="contained"
            >
              {editingFishId ? 'Güncelle' : 'Ekle'}
            </Button>
          </DialogActions>
        </Dialog>
      </Workspace>
    </Box>
  );
};

export default FishesPage;
