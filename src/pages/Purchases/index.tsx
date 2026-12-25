import { useRef } from 'react';
import { newId } from '../../services/layoutService';
import { locations, destination, locationName } from '../../utils/partitions';
import { RecordTable, RecordActions } from 'src/components/shared/RecordTable';
import { displayDate, calendarDay, inDateRange } from 'src/utils/reportPeriod';
import { Workspace, FilterBar, matchesSearch, usePeriod, group, Summary } from 'src/components/Workspace';
import { inPeriod, dayNumber } from 'src/utils/reportPeriod';
import { formatTurkishCurrency as currency } from 'src/utils/currency';
import { useQuickEntry } from '../../hooks/useQuickEntry';
import {
  Box,
  Paper,
  Typography,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  IconButton,
  CircularProgress,
  Stack,
  TextField,
  Tabs,
  Tab,
} from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { useNotice, Form } from '@components';
import { useTheme } from '@mui/material/styles';
import { purchaseService } from '../../services/purchaseService';
import { purchasePaymentService } from '../../services/purchasePaymentService';
import { fishService } from '../../services/fishService';
import { tankService } from '../../services/tankService';
import { supplierService } from '../../services/supplierService';
import { Purchase, PurchaseItem } from '../../types/purchase';
import { PurchasePayment } from '../../types/purchasePayment';
import { Fish, FishCategory } from '../../types/fish';
import { Tank } from '../../types/tank';
import { Supplier } from '../../types/supplier';
import { Timestamp } from 'firebase/firestore';
import {
  createPurchaseFilterSchema,
  createPurchaseItemSchema,
  createPurchaseFormSchema,
  PurchaseFormData,
} from './purchases.validation';
import { useMemo } from 'react';

const PurchasesPage = () => {
  const notice = useNotice();
  const theme = useTheme();

  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [payments, setPayments] = useState<PurchasePayment[]>([]);
  const [purchasesWithPayments, setPurchasesWithPayments] = useState<
    Array<Purchase & { totalPaid: number; remainingAmount: number }>
  >([]);
  const [categories, setCategories] = useState<FishCategory[]>([]);
  const [fishes, setFishes] = useState<Fish[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);

  console.log('suppliers', suppliers);
  const [tanks, setTanks] = useState<Tank[]>([]);
  const [filteredFishes, setFilteredFishes] = useState<Fish[]>([]);
  const [loading, setLoading] = useState(false);
  const [openDialog, setOpenDialog] = useState(false);
  const [openPaymentDialog, setOpenPaymentDialog] = useState(false);
  const [selectedPurchase, setSelectedPurchase] = useState<
    (Purchase & { totalPaid: number; remainingAmount: number }) | null
  >(null);
  const [paymentAmount, setPaymentAmount] = useState<number>(0);
  const [paymentNotes, setPaymentNotes] = useState<string>('');
  const [editingPurchaseId, setEditingPurchaseId] = useState<string | null>(null);
  const [currentTab, setCurrentTab] = useState(0);

  // Items state
  const [purchaseItems, setPurchaseItems] = useState<
    {
      categoryId: string;
      fishTypeId: string;
      size: 'small' | 'medium' | 'large';
      qty: number;
      unitPrice: number;
      unitCost: number; // Stok maliyeti (0 = kendi üretim)
      lineTotal: number;
      note?: string;
      tankId?: string;
      sectionId?: string;
      stockId?: string;
      tankName?: string;
      grade?: string;
    }[]
  >([]);

  // Form with proper typing
  const form = useForm<PurchaseFormData>({
    defaultValues: {
      date: calendarDay(new Date()),
      supplierId: '',
      travelCost: undefined,
      notes: '',
    },
    mode: 'onChange',
  });

  // Item Form - initialize with basic defaults, resolver will be set dynamically
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const itemForm = useForm<any>({
    defaultValues: {
      categoryId: '',
      fishTypeId: '',
      size: 'medium',
      qty: 1,
      unitPrice: 0,
      note: '',
      tankId: '',
    },
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  });

  const watchTravelCost = form.watch('travelCost');
  const watchSupplierId = form.watch('supplierId');

  // Category and Fish options for filter
  const categoryOptions = categories.map((cat) => ({
    value: cat.id || '',
    label: cat.name,
  }));

  const fishOptions = fishes.map((fish) => ({
    value: fish.id || '',
    label: fish.name,
  }));

  const supplierOptions = suppliers.map((supplier) => ({
    value: supplier.id || '',
    label: supplier.name,
  }));

  const submission = useRef('');
  const paymentOperation = useRef('');
  const tankOptions = locations(tanks).map((t) => ({ value: t.id, label: t.name }));

  // Watch item form fields
  const watchItemCategory = itemForm.watch('categoryId');
  const watchItemFish = itemForm.watch('fishTypeId');

  // Filter categories based on selected supplier's fish
  const filteredCategories = useMemo(() => {
    if (!watchSupplierId) {
      return categories; // Show all if no supplier selected
    }
    const selectedSupplier = suppliers.find((s) => s.id === watchSupplierId);
    if (!selectedSupplier) {
      return categories;
    }
    // Get unique category IDs from supplier's fish
    const supplierFish = fishes.filter((fish) => selectedSupplier.fishIds.includes(fish.id || ''));
    const uniqueCategoryIds = [...new Set(supplierFish.map((fish) => fish.categoryId))];
    return categories.filter((cat) => uniqueCategoryIds.includes(cat.id || ''));
  }, [watchSupplierId, suppliers, categories, fishes]);

  const filteredCategoryOptions = useMemo(
    () => filteredCategories.map((cat) => ({ value: cat.id || '', label: cat.name })),
    [filteredCategories],
  );

  // Purchase form schema with options
  const purchaseFormSchemaWithOptions = useMemo(() => createPurchaseFormSchema(supplierOptions), [supplierOptions]);

  // Item form schema with options - use filtered categories
  const itemSchemaWithOptions = useMemo(
    () =>
      createPurchaseItemSchema(
        filteredCategoryOptions,
        filteredFishes.map((f) => ({ value: f.id || '', label: f.name })),
        tankOptions,
      ),
    [filteredCategoryOptions, filteredFishes, tankOptions],
  );

  // Create filter schema with options
  const purchaseFilterSchemaWithOptions = useMemo(
    () => createPurchaseFilterSchema(categoryOptions, fishOptions, supplierOptions),
    [categoryOptions, fishOptions, supplierOptions],
  );

  // Filter Form
  const filterForm = useForm({
    defaultValues: { supplierId: '', categoryId: '', fishTypeId: '', startDate: '', endDate: '' },
    resolver: yupResolver(purchaseFilterSchemaWithOptions),
  });

  const filterSupplierId = filterForm.watch('supplierId');
  const filterCategoryId = filterForm.watch('categoryId');
  const filterFishTypeId = filterForm.watch('fishTypeId');
  const filterStartDate = filterForm.watch('startDate');
  const filterEndDate = filterForm.watch('endDate');

  // Count active filters
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filterSupplierId) count++;
    if (filterCategoryId) count++;
    if (filterFishTypeId) count++;
    if (filterStartDate) count++;
    if (filterEndDate) count++;
    return count;
  }, [filterSupplierId, filterCategoryId, filterFishTypeId, filterStartDate, filterEndDate]);

  // Filtered purchases based on form filters
  const [query, setQuery] = useState('');
  const { period } = usePeriod();
  const matchedRows = useMemo(() => {
    let filtered = [...purchasesWithPayments];

    // Filter by supplier
    if (filterSupplierId) {
      filtered = filtered.filter((purchase) => purchase.supplierId === filterSupplierId);
    }

    // Filter by category
    if (filterCategoryId) {
      filtered = filtered.filter((purchase) =>
        purchase.items?.some((item) => {
          const fish = fishes.find((f) => f.id === item.fishTypeId);
          return fish?.categoryId === filterCategoryId;
        }),
      );
    }

    // Filter by fish type
    if (filterFishTypeId) {
      filtered = filtered.filter((purchase) => purchase.items?.some((item) => item.fishTypeId === filterFishTypeId));
    }

    // Filter by start date
    if (filterStartDate) {
      filtered = filtered.filter((purchase) => {
        const purchaseDate =
          purchase.date instanceof Timestamp ? purchase.date.toDate() : new Date(purchase.date as unknown as string);
        return dayNumber(purchaseDate) >= dayNumber(filterStartDate);
      });
    }

    // Filter by end date
    if (filterEndDate) {
      filtered = filtered.filter((purchase) => {
        const purchaseDate =
          purchase.date instanceof Timestamp ? purchase.date.toDate() : new Date(purchase.date as unknown as string);
        return dayNumber(purchaseDate) <= dayNumber(filterEndDate);
      });
    }

    return filtered;
  }, [
    purchasesWithPayments,
    filterSupplierId,
    filterCategoryId,
    filterFishTypeId,
    filterStartDate,
    filterEndDate,
    fishes,
  ]);
  const supplierName = (x: Purchase) => suppliers.find((s) => s.id === x.supplierId)?.name || x.supplierId || '—';
  const fishName = (id: string) => fishes.find((f) => f.id === id)?.name || 'Bilinmeyen';
  const filteredPurchases = useMemo(
    () =>
      matchedRows.filter(
        (x) =>
          inPeriod(x.date, period) &&
          (currentTab !== 1 || x.remainingAmount > 0) &&
          matchesSearch(
            query,
            suppliers.find((s) => s.id === x.supplierId)?.name,
            x.notes,
            ...(x.items || []).flatMap((i) => [fishes.find((f) => f.id === i.fishTypeId)?.name, i.note]),
          ),
      ),
    [matchedRows, period, query, currentTab, suppliers, fishes],
  );
  // Calculate statistics
  const statistics = useMemo(() => {
    // Group by fish type
    const fishTypeStats: Record<
      string,
      {
        fishName: string;
        totalQty: number;
        totalAmount: number;
        categoryId: string;
        categoryName: string;
      }
    > = {};

    filteredPurchases.forEach((purchase) => {
      purchase.items?.forEach((item) => {
        const fishId = item.fishTypeId;
        if (!fishTypeStats[fishId]) {
          const fish = fishes.find((f) => f.id === fishId);
          const category = categories.find((c) => c.id === fish?.categoryId);
          fishTypeStats[fishId] = {
            fishName: fish?.name || 'Bilinmeyen',
            totalQty: 0,
            totalAmount: 0,
            categoryId: fish?.categoryId || '',
            categoryName: category?.name || 'Kategori Yok',
          };
        }
        fishTypeStats[fishId].totalQty += item.qty;
        fishTypeStats[fishId].totalAmount += item.lineTotal;
      });
    });

    // Convert to array and sort by totalAmount descending
    const fishTypeArray = Object.entries(fishTypeStats)
      .map(([fishId, stats]) => ({
        fishId,
        ...stats,
      }))
      .sort((a, b) => b.totalAmount - a.totalAmount);

    // Group by category
    const categorizedFishTypes: Record<string, typeof fishTypeArray> = {};
    fishTypeArray.forEach((fishType) => {
      const categoryKey = fishType.categoryId || 'uncategorized';
      if (!categorizedFishTypes[categoryKey]) {
        categorizedFishTypes[categoryKey] = [];
      }
      categorizedFishTypes[categoryKey].push(fishType);
    });

    // Calculate totals
    const totalFishTypes = fishTypeArray.length;
    const totalQuantity = fishTypeArray.reduce((sum, item) => sum + item.totalQty, 0);
    const totalAmount = filteredPurchases.reduce((sum, purchase) => sum + purchase.totalCostWithShipping, 0);
    const totalPaid = filteredPurchases.reduce((sum, purchase) => sum + purchase.totalPaid, 0);
    const totalPayable = filteredPurchases.reduce((sum, purchase) => sum + purchase.remainingAmount, 0);

    return {
      fishTypeArray,
      categorizedFishTypes,
      totalFishTypes,
      totalQuantity,
      totalAmount,
      totalPaid,
      totalPayable,
    };
  }, [filteredPurchases, fishes, categories]);

  // Load data
  useEffect(() => {
    loadData();
    loadCategories();
    loadFishes();
    loadSuppliers();
    loadTanks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const [purchasesData, paymentsData] = await Promise.all([
        purchaseService.getAllPurchases(),
        purchasePaymentService.getAllPayments(),
      ]);

      setPurchases(purchasesData);
      setPayments(paymentsData);

      // Satın alımları ödemelerle birleştir
      const purchasesWithPaymentsData = purchasesData.map((purchase) => {
        const purchasePayments = paymentsData.filter((p) => p.purchaseId === purchase.id);
        const totalPaid = purchasePayments.reduce((sum, p) => sum + p.paidAmount, 0);
        const remainingAmount = purchase.totalCostWithShipping - totalPaid;

        return {
          ...purchase,
          totalPaid,
          remainingAmount,
        };
      });

      setPurchasesWithPayments(purchasesWithPaymentsData);
    } catch (error) {
      console.error('Error loading data:', error);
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

  const loadCategories = async () => {
    try {
      const data = await fishService.getAllCategories();
      setCategories(data);
    } catch (error) {
      console.error('Error loading categories:', error);
    }
  };

  const loadFishes = async () => {
    try {
      const data = await fishService.getAllFishes();
      setFishes(data);
    } catch (error) {
      console.error('Error loading fishes:', error);
    }
  };

  const loadSuppliers = async () => {
    try {
      const data = await supplierService.getAllSuppliers();
      setSuppliers(data);
    } catch (error) {
      console.error('Error loading suppliers:', error);
    }
  };

  const loadTanks = async () => {
    try {
      const data = await tankService.getAllTanks();
      setTanks(data);
    } catch (error) {
      console.error('Error loading tanks:', error);
    }
  };

  // Watch category change to filter fishes
  useEffect(() => {
    if (watchItemCategory) {
      let filtered = fishes.filter((fish) => fish.categoryId === watchItemCategory);

      // If supplier is selected, only show fish from that supplier
      if (watchSupplierId) {
        const selectedSupplier = suppliers.find((s) => s.id === watchSupplierId);
        if (selectedSupplier) {
          filtered = filtered.filter((fish) => selectedSupplier.fishIds.includes(fish.id || ''));
        }
      }

      setFilteredFishes(filtered);
      itemForm.setValue('fishTypeId', ''); // Reset fish selection
    } else {
      setFilteredFishes([]);
    }
  }, [watchItemCategory, fishes, itemForm, watchSupplierId, suppliers]);

  // Reset category selection when supplier changes
  useEffect(() => {
    itemForm.setValue('categoryId', '');
    itemForm.setValue('fishTypeId', '');
  }, [watchSupplierId, itemForm]);

  // Watch fish change to set unit price
  useEffect(() => {
    if (watchItemFish) {
      const selectedFish = fishes.find((fish) => fish.id === watchItemFish);
      if (selectedFish && selectedFish.unitPrice) {
        itemForm.setValue('unitPrice', selectedFish.unitPrice);
      }
    }
  }, [watchItemFish, fishes, itemForm]);

  // Add item to purchase
  const handleAddItem = itemForm.handleSubmit((data) => {
    const qty = Number(data.qty);
    const unitPrice = Number(data.unitPrice);
    const lineTotal = qty * unitPrice;
    setPurchaseItems([
      ...purchaseItems,
      {
        categoryId: data.categoryId,
        fishTypeId: data.fishTypeId,
        size: data.size || 'medium',
        qty,
        unitPrice,
        unitCost: unitPrice,
        lineTotal,
        note: data.note,
        ...destination(data.tankId || ''),
      },
    ]);

    // Reset form
    itemForm.reset({
      categoryId: '',
      fishTypeId: '',
      size: 'medium',
      qty: 1,
      unitPrice: 0,
      note: '',
      tankId: '',
    });
    setFilteredFishes([]);
  });

  // Remove item
  const handleRemoveItem = (index: number) => {
    setPurchaseItems(purchaseItems.filter((_, i) => i !== index));
  };

  // Calculate totals
  const grossTotal = purchaseItems.reduce((sum, item) => sum + Number(item.lineTotal), 0);
  const travelCost = Number(watchTravelCost) || 0;
  const totalCostWithShipping = grossTotal + travelCost;

  // Handle add purchase
  const handleAddPurchase = async (data: PurchaseFormData) => {
    if (purchaseItems.length === 0) {
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'En az bir ürün eklemelisiniz',
        buttonTitle: 'Tamam',
      });
      return;
    }

    try {
      setLoading(true);

      const purchaseDate = new Date(data.date);
      const year = purchaseDate.getFullYear();
      const month = String(purchaseDate.getMonth() + 1).padStart(2, '0');
      const monthKey = `${year}-${month}`;

      const items: PurchaseItem[] = purchaseItems.map((item) => ({
        fishTypeId: item.fishTypeId,
        size: item.size,
        qty: Number(item.qty),
        unitPrice: Number(item.unitPrice),
        unitCost: Number(item.unitPrice),
        lineTotal: Number(item.lineTotal),
        note: item.note || '',
        tankId: item.tankId || '',
        ...(item.stockId ? { stockId: item.stockId } : {}),
        ...(item.sectionId ? { sectionId: item.sectionId } : {}),
        ...(item.grade ? { grade: item.grade } : {}),
        tankName:
          item.tankName ||
          (item.tankId
            ? locationName(
                tanks.find((t) => t.id === item.tankId),
                item.sectionId,
              )
            : ''),
        fishName: fishes.find((f) => f.id === item.fishTypeId)?.name || '',
        categoryName: categories.find((c) => c.id === fishes.find((f) => f.id === item.fishTypeId)?.categoryId)?.name || '',
      }));

      const purchaseData: Omit<Purchase, 'id' | 'createdAt'> = {
        date: Timestamp.fromDate(purchaseDate),
        monthKey,
        year,
        items,
        grossTotal: Number(grossTotal),
        totalCostWithShipping: Number(totalCostWithShipping),
        createdBy: '',
      };

      if (editingPurchaseId) {
        purchaseData.supplierId = data.supplierId || '';
        purchaseData.notes = data.notes || '';
        purchaseData.travelCost = Number(data.travelCost || 0);
        purchaseData.createdBy = purchases.find((x) => x.id === editingPurchaseId)?.createdBy || '';
      }
      // Only add optional fields if they have values
      if (data.supplierId) {
        purchaseData.supplierId = data.supplierId;
      }
      if (data.travelCost && data.travelCost > 0) {
        purchaseData.travelCost = Number(data.travelCost);
      }
      if (data.notes) {
        purchaseData.notes = data.notes;
      }

      if (editingPurchaseId) {
        await purchaseService.updatePurchase(editingPurchaseId, purchaseData);
        notice({
          variant: 'success',
          title: 'Başarılı',
          message: 'Alış güncellendi',
          buttonTitle: 'Tamam',
        });
      } else {
        await purchaseService.addPurchase(purchaseData, (submission.current ||= newId()));
        submission.current = '';

        notice({
          variant: 'success',
          title: 'Başarılı',
          message: 'Alış eklendi ve stoklar güncellendi',
          buttonTitle: 'Tamam',
        });
      }

      handleCloseDialog();
      await loadData();
    } catch (error) {
      console.error('Error saving purchase:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: error instanceof Error ? error.message : 'Alış kaydedilirken hata oluştu',
        buttonTitle: 'Tamam',
      });
    } finally {
      setLoading(false);
    }
  };

  // Handle delete purchase
  const handleDeletePurchase = async (id: string) => {
    if (!window.confirm('Bu alışı silmek istediğinize emin misiniz?')) return;

    try {
      setLoading(true);
      await purchaseService.deletePurchase(id);
      notice({
        variant: 'success',
        title: 'Başarılı',
        message: 'Alış silindi',
        buttonTitle: 'Tamam',
      });
      await loadData();
    } catch (error) {
      console.error('Error deleting purchase:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Alış silinirken hata oluştu',
        buttonTitle: 'Tamam',
      });
    } finally {
      setLoading(false);
    }
  };

  // Handle open partial payment
  const handleOpenPartialPayment = (purchase: Purchase & { totalPaid: number; remainingAmount: number }) => {
    paymentOperation.current = newId();
    setSelectedPurchase(purchase);
    setPaymentAmount(0);
    setPaymentNotes('');
    setOpenPaymentDialog(true);
  };

  // Handle open full payment
  const handleOpenFullPayment = (purchase: Purchase & { totalPaid: number; remainingAmount: number }) => {
    paymentOperation.current = newId();
    setSelectedPurchase(purchase);
    setPaymentAmount(purchase.remainingAmount);
    setPaymentNotes('Tam Ödeme');
    setOpenPaymentDialog(true);
  };

  // Handle add payment
  const handleAddPayment = async () => {
    if (loading) return;
    if (!selectedPurchase || paymentAmount <= 0) {
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Lütfen geçerli bir tutar giriniz',
        buttonTitle: 'Tamam',
      });
      return;
    }

    if (paymentAmount > selectedPurchase.remainingAmount) {
      notice({
        variant: 'error',
        title: 'Hata',
        message: 'Ödeme tutarı kalan tutardan fazla olamaz',
        buttonTitle: 'Tamam',
      });
      return;
    }

    try {
      setLoading(true);
      const supplier = suppliers.find((s) => s.id === selectedPurchase.supplierId);

      await purchasePaymentService.addPayment({
        purchaseId: selectedPurchase.id || '',
        supplierId: selectedPurchase.supplierId,
        supplierName: supplier?.name || 'Bilinmeyen Tedarikçi',
        purchaseTotal: selectedPurchase.totalCostWithShipping,
        paidAmount: paymentAmount,
        date: new Date(),
        notes: paymentNotes,
      }, paymentOperation.current);

      notice({
        variant: 'success',
        title: 'Başarılı',
        message: 'Ödeme başarıyla kaydedildi ve kasadan düşüldü',
        buttonTitle: 'Tamam',
      });

      setOpenPaymentDialog(false);
      setSelectedPurchase(null);
      await loadData();
    } catch (error) {
      console.error('❌ Payment add error:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: error instanceof Error ? error.message : 'Ödeme eklenirken hata oluştu',
        buttonTitle: 'Tamam',
      });
    } finally {
      setLoading(false);
    }
  };

  // Handle open dialog
  const handleOpenDialog = () => {
    setOpenDialog(true);
    setEditingPurchaseId(null);
    setPurchaseItems([]);
    form.reset({
      date: calendarDay(new Date()),
      supplierId: '',
      travelCost: 0,
      notes: '',
    });
    // Reload categories and fishes to get latest data
    loadCategories();
    loadFishes();
    loadTanks();
  };

  const editPurchase = (purchase: Purchase) => {
    if (!purchase.id) return;
    setEditingPurchaseId(purchase.id);
    form.reset({
      date: calendarDay(purchase.date),
      supplierId: purchase.supplierId || '',
      travelCost: purchase.travelCost || 0,
      notes: purchase.notes || '',
    });
    setPurchaseItems(
      purchase.items.map((item) => ({
        ...item,
        categoryId: fishes.find((f) => f.id === item.fishTypeId)?.categoryId || '',
        size: item.size || 'medium',
        unitCost: item.unitCost ?? item.unitPrice,
      })),
    );
    setOpenDialog(true);
  };

  // Handle close dialog
  const handleCloseDialog = () => {
    setOpenDialog(false);
    setEditingPurchaseId(null);
    setPurchaseItems([]);
    form.reset();
  };

  useQuickEntry(handleOpenDialog);
  const visiblePayments = payments.filter((p) => {
    if (
      !inPeriod(p.date, period) ||
      !inDateRange(p.date, filterStartDate, filterEndDate) ||
      !matchesSearch(query, p.supplierName, p.notes)
    )
      return false;
    if (filterSupplierId && p.supplierId !== filterSupplierId) return false;
    if (!filterCategoryId && !filterFishTypeId) return true;
    return purchases
      .find((x) => x.id === p.purchaseId)
      ?.items?.some(
        (i) =>
          (!filterFishTypeId || i.fishTypeId === filterFishTypeId) &&
          (!filterCategoryId || fishes.find((f) => f.id === i.fishTypeId)?.categoryId === filterCategoryId),
      );
  });
  const history = currentTab === 2;
  const paidTotal = visiblePayments.reduce((n, x) => n + Number(x.paidAmount), 0);
  return (
    <Box sx={{ p: 2 }}>
      <Workspace
        title="Alışlar"
        count={history ? visiblePayments.length : filteredPurchases.length}
        loading={loading}
        label={history ? 'Ödeme tarihi' : 'Alış tarihi'}
        tabs={
          <Tabs value={currentTab} onChange={(_, v) => setCurrentTab(v)} variant="scrollable" aria-label="Alış durumu">
            <Tab label="Alışlar" />
            <Tab label="Ödenecekler" />
            <Tab label="Ödeme geçmişi" />
          </Tabs>
        }
        total={'Toplam ' + currency(history ? paidTotal : statistics.totalAmount)}
        series={
          history
            ? [
                group(
                  'Tedarikçiye yapılan ödemeler',
                  visiblePayments,
                  (x) => x.supplierName,
                  (x) => x.paidAmount,
                ),
              ]
            : [
                group('Tedarikçiye göre alış', filteredPurchases, supplierName, (x) => x.totalCostWithShipping),
                group(
                  'Balık türü · adet',
                  statistics.fishTypeArray,
                  (x) => x.fishName,
                  (x) => x.totalQty,
                  false,
                ),
                group(
                  'Kategori tutarı · yol hariç',
                  statistics.fishTypeArray,
                  (x) => x.categoryName,
                  (x) => x.totalAmount,
                ),
                group('Tedarikçiye göre yol parası', filteredPurchases, supplierName, (x) => x.travelCost || 0),
              ]
        }
        summary={
          history ? (
            <Summary items={[['Toplam ödeme', currency(paidTotal)]]} />
          ) : (
            <>
              <Summary
                items={[
                  ['Balık türü', statistics.totalFishTypes],
                  ['Toplam adet', statistics.totalQuantity.toLocaleString('tr-TR')],
                  ['Toplam tutar', currency(statistics.totalAmount)],
                  ['Toplam ödenen', currency(statistics.totalPaid)],
                  ['Toplam ödenecek', currency(statistics.totalPayable)],
                ]}
              />
              <details>
                <summary>Kategori ve tür detayları · yol hariç</summary>
                {Object.entries(statistics.categorizedFishTypes).map(([id, items]) => (
                  <div key={id}>
                    <Typography px={2} variant="h6">
                      {items[0].categoryName}
                    </Typography>
                    {items.map((i) => (
                      <Summary
                        key={i.fishId}
                        items={[
                          [i.fishName, i.totalQty.toLocaleString('tr-TR') + ' adet'],
                          ['Tutar', currency(i.totalAmount)],
                        ]}
                      />
                    ))}
                  </div>
                ))}
                <Typography px={2} pb={2}>
                  Yol parası {currency(filteredPurchases.reduce((n, x) => n + Number(x.travelCost || 0), 0))}
                </Typography>
              </details>
            </>
          )
        }
        action={
          <Button variant="contained" onClick={handleOpenDialog}>
            ＋ Yeni alış
          </Button>
        }
        filters={
          <FilterBar query={query} setQuery={setQuery} active={activeFilterCount} clear={() => filterForm.reset()}>
            <select aria-label="Tedarikçi" {...filterForm.register('supplierId')}>
              <option value="">Tedarikçi</option>
              {supplierOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <select aria-label="Kategori" {...filterForm.register('categoryId')}>
              <option value="">Kategori</option>
              {categoryOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <select aria-label="Balık türü" {...filterForm.register('fishTypeId')}>
              <option value="">Balık türü</option>
              {fishOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <input
              aria-label="Başlangıç tarihi"
              title="Başlangıç tarihi"
              type="date"
              {...filterForm.register('startDate')}
            />
            <input aria-label="Bitiş tarihi" title="Bitiş tarihi" type="date" {...filterForm.register('endDate')} />
          </FilterBar>
        }
      >
        {history ? (
          <RecordTable
            rows={visiblePayments}
            columns={[
              ['Tedarikçi', (x) => x.supplierName, (x) => x.supplierName],
              ['Tarih', (x) => displayDate(x.date), (x) => calendarDay(x.date)],
              ['Alış toplamı', (x) => currency(x.purchaseTotal), (x) => x.purchaseTotal],
              ['Ödenen', (x) => currency(x.paidAmount), (x) => x.paidAmount],
              ['Not', (x) => x.notes],
            ]}
          />
        ) : (
          <RecordTable
            rows={filteredPurchases}
            columns={[
              [
                'Tedarikçi',
                (x) => (
                  <>
                    {supplierName(x)}
                    <small>{x.items?.map((i) => fishName(i.fishTypeId)).join(', ')}</small>
                  </>
                ),
                supplierName,
              ],
              ['Tarih', (x) => displayDate(x.date), (x) => calendarDay(x.date)],
              ['Adet', (x) => x.items?.reduce((n, i) => n + Number(i.qty), 0)],
              ['Toplam', (x) => <b>{currency(x.totalCostWithShipping)}</b>, (x) => x.totalCostWithShipping],
              ['Ödenen', (x) => currency(x.totalPaid), (x) => x.totalPaid],
              ['Kalan', (x) => currency(x.remainingAmount), (x) => x.remainingAmount],
              [
                'Durum',
                (x) =>
                  x.remainingAmount > 0 ? (
                    <>
                      <Button size="small" onClick={() => handleOpenPartialPayment(x)}>
                        Kısmi öde
                      </Button>
                      <Button size="small" onClick={() => handleOpenFullPayment(x)}>
                        Tam öde
                      </Button>
                    </>
                  ) : (
                    <span className="bom-tag">Kapandı</span>
                  ),
              ],
            ]}
            actions={(x) => (
              <RecordActions
                edit={() => editPurchase(x)}
                remove={() => x.id && handleDeletePurchase(x.id)}
                reason={
                  x.totalPaid > 0 || payments.some((p) => p.purchaseId === x.id)
                    ? 'Ödeme var'
                    : !x.inventoryVersion && x.items?.some((i) => i.tankId)
                      ? 'Mutabakat gerekli'
                      : undefined
                }
              />
            )}
            detail={(x) => (
              <>
                <Summary
                  items={[
                    ['Ara toplam', currency(x.grossTotal)],
                    ['Yol parası', currency(x.travelCost)],
                    ['Toplam maliyet', currency(x.totalCostWithShipping)],
                  ]}
                />
                {x.items?.map((i, j) => (
                  <p key={j}>
                    <b>{fishName(i.fishTypeId)}</b> · {i.tankName || tanks.find((t) => t.id === i.tankId)?.name || '—'}{' '}
                    · {i.size === 'small' ? 'Küçük' : i.size === 'large' ? 'Büyük' : 'Orta'} · {i.qty} adet ×{' '}
                    {currency(i.unitPrice)} · Maliyet {currency(i.unitCost ?? i.unitPrice)} · {currency(i.lineTotal)}{' '}
                    {i.note}
                  </p>
                ))}
                {x.notes && <p>{x.notes}</p>}
              </>
            )}
          />
        )}
        <Dialog
          className="bom-editor"
          open={openPaymentDialog}
          onClose={() => setOpenPaymentDialog(false)}
          maxWidth="sm"
          fullWidth
        >
          <DialogTitle sx={{ fontWeight: 600, color: theme.palette.dark[800] }}>
            Ödeme Ekle - {selectedPurchase && suppliers.find((s) => s.id === selectedPurchase.supplierId)?.name}
          </DialogTitle>
          <DialogContent sx={{ pt: 3 }}>
            <Box sx={{ mb: 2 }}>
              <Typography variant="body2" color="text.secondary">
                Alış Toplamı: ₺{selectedPurchase?.totalCostWithShipping.toFixed(2)}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Ödenen: ₺{selectedPurchase?.totalPaid.toFixed(2)}
              </Typography>
              <Typography variant="body1" sx={{ fontWeight: 600, color: theme.palette.warning.main }}>
                Kalan Tutar: ₺{selectedPurchase?.remainingAmount.toFixed(2)}
              </Typography>
            </Box>

            <TextField
              fullWidth
              label="Ödeme Tutarı"
              type="number"
              value={paymentAmount}
              onChange={(e) => setPaymentAmount(Number(e.target.value))}
              sx={{ mb: 2 }}
              inputProps={{ min: 0, max: selectedPurchase?.remainingAmount, step: 0.01 }}
            />

            <TextField
              fullWidth
              label="Not"
              multiline
              rows={3}
              value={paymentNotes}
              onChange={(e) => setPaymentNotes(e.target.value)}
            />
          </DialogContent>
          <DialogActions sx={{ p: 2 }}>
            <Button
              onClick={() => {
                setOpenPaymentDialog(false);
                setSelectedPurchase(null);
              }}
              color="inherit"
            >
              İptal
            </Button>
            <Button variant="contained" onClick={handleAddPayment} disabled={loading}>
              Ödeme Ekle
            </Button>
          </DialogActions>
        </Dialog>

        {/* Add/Edit Dialog */}
        <Dialog className="bom-editor" open={openDialog} onClose={handleCloseDialog} maxWidth="md" fullWidth>
          <DialogTitle>{editingPurchaseId ? 'Alışı Düzenle' : 'Yeni Alış Ekle'}</DialogTitle>
          <DialogContent>
            <Box sx={{ mt: 2 }}>
              {/* Purchase Form with validation */}
              <Form form={form} schema={purchaseFormSchemaWithOptions} onSubmit={() => {}} />

              {/* Items Section */}
              <Paper sx={{ p: 2, mt: 2, backgroundColor: 'grey.50' }}>
                <Typography variant="subtitle1" sx={{ mb: 2, fontWeight: 600 }}>
                  Ürün Ekle
                </Typography>

                <Form form={itemForm} schema={itemSchemaWithOptions} onSubmit={handleAddItem} />
                <Button
                  variant="contained"
                  fullWidth
                  sx={{ mt: 2 }}
                  onClick={async () => {
                    try {
                      // Validate manually using yup schema
                      await itemSchemaWithOptions.validate(itemForm.getValues(), { abortEarly: false });
                      // If validation passes, submit
                      handleAddItem();
                    } catch (error) {
                      // Set validation errors manually
                      const validationError = error as { inner?: Array<{ path: string; message: string }> };
                      if (validationError.inner) {
                        validationError.inner.forEach((err) => {
                          itemForm.setError(err.path, {
                            type: 'manual',
                            message: err.message,
                          });
                        });
                      }
                    }
                  }}
                >
                  Ürün Ekle
                </Button>
              </Paper>

              {/* Items List */}
              {purchaseItems.length > 0 && (
                <Box sx={{ mt: 2 }}>
                  <Typography variant="subtitle1" sx={{ mb: 1, fontWeight: 600 }}>
                    Eklenen Ürünler
                  </Typography>
                  <Stack spacing={1}>
                    {purchaseItems.map((item, index) => {
                      const fish = fishes.find((f) => f.id === item.fishTypeId);
                      const category = categories.find((c) => c.id === item.categoryId);
                      const tank = tanks.find((t) => t.id === item.tankId);
                      return (
                        <Paper key={index} sx={{ p: 1.5, backgroundColor: 'grey.100' }}>
                          <Box
                            sx={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                            }}
                          >
                            <Box>
                              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                {fish?.name || '-'}
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                {category?.name || '-'} | Boy:{' '}
                                {item.size === 'small' ? 'Small' : item.size === 'medium' ? 'Medium' : 'Large'} |
                                Miktar: {item.qty} | Birim: ₺{Number(item.unitPrice).toFixed(2)} | Toplam: ₺
                                {Number(item.lineTotal).toFixed(2)}
                              </Typography>
                              <Typography variant="caption" color="text.secondary" display="block">
                                Stok Maliyeti:{' '}
                                {item.unitCost === 0 ? 'Kendi Üretim' : `₺${Number(item.unitCost).toFixed(2)}`}
                              </Typography>
                              {tank && (
                                <Typography variant="caption" color="text.secondary" display="block">
                                  Tank: {tank.name} ({tank.code})
                                </Typography>
                              )}
                              {item.note && (
                                <Typography variant="caption" color="text.secondary" display="block">
                                  Not: {item.note}
                                </Typography>
                              )}
                            </Box>
                            <IconButton size="small" color="error" onClick={() => handleRemoveItem(index)}>
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </Box>
                        </Paper>
                      );
                    })}
                  </Stack>
                </Box>
              )}

              {/* Financial Summary */}
              {purchaseItems.length > 0 && (
                <Paper sx={{ p: 2, mt: 2, backgroundColor: 'primary.50' }}>
                  <Typography variant="body2">Ara Toplam: ₺{grossTotal.toFixed(2)}</Typography>
                  {travelCost > 0 && (
                    <Typography variant="body2" sx={{ mt: 0.5 }}>
                      Yol Parası: ₺{travelCost.toFixed(2)}
                    </Typography>
                  )}
                  <Typography variant="h6" sx={{ mt: 1, fontWeight: 600 }}>
                    Toplam Maliyet: ₺{totalCostWithShipping.toFixed(2)}
                  </Typography>
                </Paper>
              )}
            </Box>
          </DialogContent>
          <DialogActions>
            <Button onClick={handleCloseDialog}>İptal</Button>
            <Button
              onClick={form.handleSubmit(handleAddPurchase)}
              variant="contained"
              disabled={loading || purchaseItems.length === 0}
            >
              {loading ? <CircularProgress size={24} /> : editingPurchaseId ? 'Güncelle' : 'Kaydet'}
            </Button>
          </DialogActions>
        </Dialog>
      </Workspace>
    </Box>
  );
};

export default PurchasesPage;
