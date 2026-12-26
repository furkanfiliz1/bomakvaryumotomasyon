import { useEffect, useState } from 'react';
import { expenseCategoryService, ExpenseCategoryRecord } from '../services/expenseCategoryService';
export function useExpenseCategories() {
  const [categories, setCategories] = useState<ExpenseCategoryRecord[]>([]);
  const [loading, setLoading] = useState(true),
    [error, setError] = useState('');
  useEffect(
    () =>
      expenseCategoryService.watch(
        (rows) => {
          setCategories(rows);
          setLoading(false);
          setError('');
        },
        (e) => {
          setError(e.message || 'Kategoriler alınamadı.');
          setLoading(false);
        },
      ),
    [],
  );
  return { categories, loading, error };
}
