import { useCallback, useEffect, useState } from 'react';
import { useNotice } from '@components';
import { deleteBlocks, DeleteKind } from '../services/deleteService';

// Returns why a record cannot be deleted. `data` is the loaded list; a new one triggers a fresh check.
export function useDeleteBlocks(kind: DeleteKind, data: unknown) {
  const [blocks, setBlocks] = useState<Map<string, string> | string>('Kontrol ediliyor');
  useEffect(() => {
    let live = true;
    deleteBlocks(kind)
      .then((found) => live && setBlocks(found))
      .catch(() => live && setBlocks('Kullanım okunamadı'));
    return () => {
      live = false;
    };
  }, [kind, data]);
  return useCallback(
    (row: { id?: string }) => (typeof blocks === 'string' ? blocks : blocks.get(row.id || '')),
    [blocks],
  );
}

export const oneByOne = (remove: (id: string) => Promise<unknown>) => async (ids: string[]) => {
  const failed = new Map<string, string>();
  for (const id of ids) {
    try {
      await remove(id);
    } catch (error) {
      failed.set(id, error instanceof Error ? error.message : 'Silinemedi');
    }
  }
  return failed;
};

export function useBulkDelete<T extends { id?: string }>(
  label: (row: T) => string,
  remove: (ids: string[]) => Promise<Map<string, string>>,
  reload?: () => unknown,
) {
  const notice = useNotice();
  const [busy, setBusy] = useState(false);

  async function run(rows: T[]) {
    const targets = rows.filter((r) => r.id);
    if (!targets.length || busy) return;
    const question =
      targets.length === 1
        ? `"${label(targets[0])}" kalıcı olarak silinsin mi?`
        : `${targets.length} kayıt kalıcı olarak silinsin mi?`;
    if (!window.confirm(question)) return;
    setBusy(true);
    try {
      const failed = await remove(targets.map((r) => r.id!));
      const deleted = targets.length - failed.size;
      const reasons = targets
        .filter((r) => failed.has(r.id!))
        .map((r) => `${label(r)}: ${failed.get(r.id!)}`);
      notice({
        variant: failed.size ? 'error' : 'success',
        title: failed.size ? 'Silinemeyen kayıt var' : 'Başarılı',
        message: failed.size
          ? `${deleted} kayıt silindi, ${failed.size} kayıt silinemedi. ${reasons.slice(0, 5).join(' · ')}${reasons.length > 5 ? ' …' : ''}`
          : `${deleted} kayıt silindi`,
        buttonTitle: 'Tamam',
      });
      await reload?.();
    } catch (error) {
      console.error('Delete error:', error);
      notice({
        variant: 'error',
        title: 'Hata',
        message: error instanceof Error ? error.message : 'Silme işlemi tamamlanamadı',
        buttonTitle: 'Tamam',
      });
    } finally {
      setBusy(false);
    }
  }

  return { busy, remove: run };
}
