import { fishService } from '../../../services/fishService';
import { Fish } from '../../../types/fish';
import { RecordTable, RecordActions } from 'src/components/shared/RecordTable';
import { displayDate, calendarDay } from 'src/utils/reportPeriod';
import { Workspace, FilterBar, matchesSearch, usePeriod, group } from 'src/components/Workspace';
import { inPeriod, calendarMonth } from 'src/utils/reportPeriod';
import { Box, Button, Dialog, DialogTitle, DialogContent, DialogActions, useTheme } from '@mui/material';
import { useState, useEffect } from 'react';
import { Form, useNotice } from '@components';
import { db } from '../../../config/firebase';
import { collection, addDoc, getDocs, deleteDoc, doc, updateDoc } from 'firebase/firestore';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { fishCategorySchema, FishCategoryFormData } from './fish.validation';

interface FishCategory {
  id?: string;
  name: string;
  description?: string;
  createdAt?: Date;
}

const CategoriesPage = () => {
  const theme = useTheme();
  const notice = useNotice();

  const [categories, setCategories] = useState<FishCategory[]>([]);
  const [loading, setLoading] = useState(false);

  // Category Dialog
  const [openCategoryDialog, setOpenCategoryDialog] = useState(false);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);

  // Add Category Form
  const addCategoryForm = useForm<FishCategoryFormData>({
    defaultValues: { name: '', description: '' },
    resolver: yupResolver(fishCategorySchema),
  });

  // Edit Category Form
  const editCategoryForm = useForm<FishCategoryFormData>({
    defaultValues: { name: '', description: '' },
    resolver: yupResolver(fishCategorySchema),
  });

  const loadCategories = async () => {
    setLoading(true);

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
    } finally {
      setLoading(false);
    }
  };

  // Load categories on mount
  useEffect(() => {
    loadCategories();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAddCategory = async (values: FishCategoryFormData) => {
    try {
      setLoading(true);
      console.log('➕ Kategori ekleniyor:', values.name);

      const categoryData = {
        name: values.name,
        description: values.description || '',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      console.log('📝 Category data to save:', categoryData);

      const categoriesCollection = collection(db, 'fishCategories');
      const docRef = await addDoc(categoriesCollection, categoryData);
      console.log('🆔 New category ID:', docRef.id);
      console.log('✅ Category saved successfully');

      notice({
        variant: 'success',
        title: 'Başarılı',
        message: 'Kategori başarıyla eklendi',
        buttonTitle: 'Tamam',
      });

      addCategoryForm.reset();
      setOpenCategoryDialog(false);

      await loadCategories();
    } catch (error) {
      console.error('❌ Category add error:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Kategori eklenirken hata oluştu',
        buttonTitle: 'Tamam',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteCategory = async (id: string) => {
    try {
      setLoading(true);
      console.log('❌ Kategori siliniyor:', id);

      const categoryDoc = doc(db, 'fishCategories', id);
      await deleteDoc(categoryDoc);
      console.log('✅ Category deleted successfully');

      notice({
        variant: 'success',
        title: 'Başarılı',
        message: 'Kategori silindi',
        buttonTitle: 'Tamam',
      });

      await loadCategories();
    } catch (error) {
      console.error('❌ Category delete error:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Kategori silinirken hata oluştu',
        buttonTitle: 'Tamam',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleEditCategory = (category: FishCategory) => {
    setEditingCategoryId(category.id || null);
    editCategoryForm.reset({
      name: category.name,
      description: category.description || '',
    });
    setOpenCategoryDialog(true);
  };

  const handleUpdateCategory = async (values: FishCategoryFormData) => {
    if (!editingCategoryId) return;

    try {
      setLoading(true);
      console.log('✏️ Kategori güncelleniyor:', editingCategoryId);

      const categoryData = {
        name: values.name,
        description: values.description || '',
        updatedAt: new Date(),
      };

      console.log('📝 Category data to update:', categoryData);

      const categoryDoc = doc(db, 'fishCategories', editingCategoryId);
      await updateDoc(categoryDoc, categoryData);
      console.log('✅ Category updated successfully');

      notice({
        variant: 'success',
        title: 'Başarılı',
        message: 'Kategori başarıyla güncellendi',
        buttonTitle: 'Tamam',
      });

      setEditingCategoryId(null);
      editCategoryForm.reset();
      setOpenCategoryDialog(false);

      await loadCategories();
    } catch (error) {
      console.error('❌ Category update error:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Kategori güncellenirken hata oluştu',
        buttonTitle: 'Tamam',
      });
    } finally {
      setLoading(false);
    }
  };
  const [query, setQuery] = useState('');
  const { period } = usePeriod();
  const [species, setSpecies] = useState<Fish[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    fishService
      .getAllFishes()
      .then(setSpecies)
      .catch(() => setFailed(true));
  }, []);
  const visibleCategories = categories
    .filter((x) => inPeriod(x.createdAt, period) && matchesSearch(query, x.name, x.description))
    .map((x) => ({ ...x, count: species?.filter((f) => f.categoryId === x.id).length }));

  return (
    <Box sx={{ p: { xs: 2, sm: 3 } }}>
      <Workspace
        title="Balık kategorileri"
        label="Kayıt tarihi"
        loading={loading}
        count={visibleCategories.length}
        action={
          <Button variant="contained" onClick={() => setOpenCategoryDialog(true)}>
            ＋ Yeni kategori
          </Button>
        }
        filters={<FilterBar query={query} setQuery={setQuery} />}
        total={failed ? 'Tür bilgileri alınamadı' : undefined}
        series={[
          group(
            'Kategori başına tür',
            species ? visibleCategories : [],
            (x) => x.name,
            (x) => x.count || 0,
            false,
          ),
          group('Kayıt yılı', visibleCategories, (x) => calendarMonth(x.createdAt).slice(0, 4)),
        ]}
      >
        <RecordTable
          rows={visibleCategories}
          columns={[
            ['Kategori', (x) => <b>{x.name}</b>, (x) => x.name],
            ['Açıklama', (x) => x.description],
            ['Tür sayısı', (x) => x.count, (x) => x.count],
            ['Kayıt tarihi', (x) => displayDate(x.createdAt), (x) => calendarDay(x.createdAt)],
          ]}
          actions={(x) => (
            <RecordActions edit={() => handleEditCategory(x)} remove={() => x.id && handleDeleteCategory(x.id)} />
          )}
        />
        <Dialog
          className="bom-editor"
          open={openCategoryDialog}
          onClose={() => {
            setOpenCategoryDialog(false);
            setEditingCategoryId(null);
            addCategoryForm.reset();
            editCategoryForm.reset();
          }}
          maxWidth="sm"
          fullWidth
        >
          <DialogTitle sx={{ fontWeight: 600, color: theme.palette.dark[800] }}>
            {editingCategoryId ? 'Kategori Güncelle' : 'Yeni Balık Kategorisi'}
          </DialogTitle>
          <DialogContent sx={{ pt: 3 }}>
            <Form
              form={editingCategoryId ? editCategoryForm : addCategoryForm}
              schema={fishCategorySchema}
              onSubmit={(e) => {
                e.preventDefault();
                if (editingCategoryId) {
                  editCategoryForm.handleSubmit(handleUpdateCategory)();
                } else {
                  addCategoryForm.handleSubmit(handleAddCategory)();
                }
              }}
            />
          </DialogContent>
          <DialogActions sx={{ p: 2 }}>
            <Button
              onClick={() => {
                setOpenCategoryDialog(false);
                setEditingCategoryId(null);
                addCategoryForm.reset();
                editCategoryForm.reset();
              }}
            >
              İptal
            </Button>
            <Button
              onClick={() => {
                if (editingCategoryId) {
                  editCategoryForm.handleSubmit(handleUpdateCategory)();
                } else {
                  addCategoryForm.handleSubmit(handleAddCategory)();
                }
              }}
              variant="contained"
            >
              {editingCategoryId ? 'Güncelle' : 'Ekle'}
            </Button>
          </DialogActions>
        </Dialog>
      </Workspace>
    </Box>
  );
};

export default CategoriesPage;
