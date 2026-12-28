import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, ReactNode } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Drawer,
  IconButton,
  LinearProgress,
  Paper,
  Snackbar,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import ShoppingCartOutlined from '@mui/icons-material/ShoppingCartOutlined';
import Close from '@mui/icons-material/Close';
import EditOutlined from '@mui/icons-material/EditOutlined';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import Add from '@mui/icons-material/Add';
import SearchSelect from '../shared/SearchSelect';
import { watchInventory, InventoryView } from '../../services/tankService';
import { fishService } from '../../services/fishService';
import { customerService } from '../../services/customerService';
import { salesService } from '../../services/salesService';
import { newId } from '../../services/layoutService';
import { formatTurkishCurrency as currency } from '../../utils/currency';
import { suggestedSalePrice, saleSuggestions } from '../../utils/saleSuggestions';
import { stockLabel, gradeLabel } from '../../utils/partitions';
import {
  appendLegacyCartLine,
  buildCartSale,
  cartReserved,
  cartStockAvailable,
  cartTotals,
  emptyCart,
  lineProblem,
  makeCartLine,
  restoreCart,
} from '../../utils/saleCart';
import type { CartInputs, CartLine, SaleCartDraft } from '../../utils/saleCart';
import type { Tank, TankStock } from '../../types/tank';
import type { Fish } from '../../types/fish';
import type { Customer } from '../../types/customer';
import { SaleLineTotal } from '../../pages/Sales/SaleLineTotal';

type CartContext = {
  openCart: () => void;
  openStock: (id: string) => void;
  openLegacyStock: (id: string) => void;
  addLegacyStock: (stock: TankStock, tank: Tank, inputs: CartInputs) => void;
  reserved: (id: string) => number;
  revision: number;
  mode?: 'legacy' | 'current';
};
const Context = createContext<CartContext>({
  openCart: () => {},
  openStock: () => {},
  openLegacyStock: () => {},
  addLegacyStock: () => {
    throw Error('Satış sepeti kullanılamıyor. Sayfayı yenileyin.');
  },
  reserved: () => 0,
  revision: 0,
});
export const useSaleCart = () => useContext(Context);

const message = (e: unknown) => (e instanceof Error ? e.message : 'İşlem tamamlanamadı.');
const integerText = (value: number) => value.toLocaleString('tr-TR');
const rejectedStock = (e: unknown) =>
  !(e as { code?: string } | undefined)?.code &&
  /Stok yetersiz|Bağlı stok kaydı bulunamadı|Kalem ve stok|Bölme değişti|Maliyet değişti|Arşiv veya pasif|Önce sayım|Eski stok tankı|Eski stok satışı|Satışın eski.*stok kapsamı/i.test(
    message(e),
  );
const definiteRejection = (e: unknown) => {
  const code = (e as { code?: string } | undefined)?.code;
  return (
    rejectedStock(e) ||
    [
      'permission-denied',
      'invalid-argument',
      'failed-precondition',
      'aborted',
      'not-found',
      'unauthenticated',
    ].includes(code || '') ||
    (!code && /stok kaydı|Geçersiz stok|Aynı stokta farklı/i.test(message(e)))
  );
};

export function CartLineEditor({
  stock,
  line,
  available,
  suggested,
  legacy,
  onAdd,
  close,
}: {
  stock: TankStock;
  line?: CartLine;
  available: number;
  suggested: number;
  legacy?: boolean;
  onAdd: (inputs: CartInputs) => void;
  close: () => void;
}) {
  const [qty, setQty] = useState(String(line?.quantity ?? 1));
  const [gift, setGift] = useState(line?.gift ? String(line.gift) : '');
  const [price, setPrice] = useState(String(line?.unitPrice ?? suggested));
  const inputs = {
    quantity: Number(qty),
    gift: Number(gift),
    unitPrice: Number(price),
  };
  const valid =
    qty !== '' &&
    price !== '' &&
    Number.isSafeInteger(inputs.quantity) &&
    inputs.quantity > 0 &&
    Number.isSafeInteger(inputs.gift) &&
    inputs.gift >= 0 &&
    Number.isFinite(inputs.unitPrice) &&
    inputs.unitPrice >= 0 &&
    inputs.quantity + inputs.gift <= available &&
    Number.isFinite(inputs.quantity * inputs.unitPrice);
  return (
    <>
      <DialogContent>
        <Stack spacing={2} pt={1}>
          <Box>
            <Typography fontWeight={700}>{stock.fishTypeName}</Typography>
            <Typography variant="body2" color="text.secondary">
              {stock.tankName}
              {stock.sectionName ? ' / ' + stock.sectionName : ''} · {stockLabel(stock)}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Eklenebilir: {stock.estimated ? '≈ ' : ''}
              {integerText(Math.max(0, available))} adet
            </Typography>
          </Box>
          {legacy && (
            <Alert severity="info">Eski stok · güncel envanter değişmez. Satışın gerçek tarihini girin.</Alert>
          )}
          {stock.purpose === 'breeding' && (
            <Alert severity="warning">Üretime ayrılmış stok. Satışı bilerek seçtiğinizden emin olun.</Alert>
          )}
          <Box display="grid" gridTemplateColumns="repeat(3,minmax(0,1fr))" gap={1}>
            <TextField
              label="Adet"
              type="number"
              size="small"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              inputProps={{ min: 1, step: 1 }}
            />
            <TextField
              label="Hediye"
              type="number"
              size="small"
              value={gift}
              onChange={(e) => setGift(e.target.value)}
              inputProps={{ min: 0, step: 1 }}
            />
            <TextField
              label="Fiyat (₺)"
              type="number"
              size="small"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              inputProps={{ min: 0, step: 0.01 }}
            />
          </Box>
          {inputs.quantity + inputs.gift > available && (
            <Alert severity="warning">Adet ve hediye kalan stoku aşıyor.</Alert>
          )}
          <SaleLineTotal {...inputs} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={close}>İptal</Button>
        <Button variant="contained" disabled={!valid} onClick={() => onAdd(inputs)}>
          {line ? 'Güncelle' : 'Sepete ekle'}
        </Button>
      </DialogActions>
    </>
  );
}

export function SaleCartProvider({
  children,
  storageKey,
  enabled = true,
}: {
  children: ReactNode;
  storageKey: string;
  enabled?: boolean;
}) {
  const [draft, setDraft] = useState<SaleCartDraft>(() => {
    try {
      return restoreCart(sessionStorage.getItem(storageKey));
    } catch {
      return emptyCart();
    }
  });
  const current = useRef(draft);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false),
    [drawer, setDrawer] = useState(false),
    [active, setActive] = useState(draft.lines.length > 0 || !!draft.pending);
  const [entry, setEntry] = useState<{
    stockId: string;
    lineId?: string;
    legacy?: boolean;
  }>();
  const [inventory, setInventory] = useState<InventoryView>(),
    [fishes, setFishes] = useState<Fish[]>(),
    [customers, setCustomers] = useState<Customer[]>();
  const [inventoryError, setInventoryError] = useState(''),
    [catalogError, setCatalogError] = useState('');
  const [error, setError] = useState(''),
    [toast, setToast] = useState(''),
    [revision, setRevision] = useState(0);
  const [reload, setReload] = useState(0);
  const persist = useCallback(
    (next: SaleCartDraft, requireStorage = false) => {
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        if (requireStorage)
          throw Error('Sepet tarayıcıda saklanamadı. Tekrar kayıt riskini önlemek için satış tamamlanmadı.');
        setToast('Sepet bu tarayıcı oturumunda saklanamadı; sayfayı yenilemeyin.');
      }
      current.current = next;
      setDraft(next);
    },
    [storageKey],
  );
  useEffect(() => {
    if (!active || !enabled) return;
    setInventoryError('');
    setInventory(undefined);
    return watchInventory(
      (value) => {
        setInventory(value);
        setInventoryError('');
      },
      (e) => setInventoryError(message(e)),
    );
  }, [active, enabled, reload]);
  useEffect(() => {
    if (!active || !enabled) return;
    let alive = true;
    setCatalogError('');
    Promise.all([fishService.getAllFishes(), customerService.getAllCustomers()])
      .then(([fish, people]) => {
        if (alive) {
          setFishes(fish);
          setCustomers(people);
        }
      })
      .catch((e) => {
        if (alive) setCatalogError(message(e));
      });
    return () => {
      alive = false;
    };
  }, [active, enabled, drawer, reload]);
  const locked = busy || !!draft.pending;
  const openCart = useCallback(() => {
    setActive(true);
    setDrawer(true);
    setError('');
  }, []);
  const openEntry = useCallback(
    (id: string, legacy = false) => {
      if (current.current.pending || saving.current) {
        openCart();
        return;
      }
      if (current.current.lines.some((line) => !!line.legacyStock !== legacy)) {
        openCart();
        setError('Eski ve güncel stok satışlarını ayrı kaydedin. Önce mevcut sepeti tamamlayın veya boşaltın.');
        return;
      }
      setActive(true);
      setEntry({ stockId: id, legacy });
      setError('');
    },
    [openCart],
  );
  const openStock = useCallback((id: string) => openEntry(id), [openEntry]);
  const openLegacyStock = useCallback((id: string) => openEntry(id, true), [openEntry]);
  const addLegacyStock = useCallback(
    (source: TankStock, tank: Tank, inputs: CartInputs) => {
      if (!enabled || saving.current || current.current.pending)
        throw Error('Önce bekleyen satış işlemini tamamlayın.');
      const next = appendLegacyCartLine(current.current, source, tank, inputs, newId());
      const line = next.lines[next.lines.length - 1];
      persist(next);
      setActive(true);
      setError('');
      setToast(line.tankName + ' · ' + line.fishName + ' sepete eklendi');
    },
    [enabled, persist],
  );
  function patch(update: Partial<SaleCartDraft>) {
    if (saving.current || current.current.pending) return;
    persist({ ...current.current, ...update });
    setError('');
  }
  const stocks = [...(inventory?.stocks || []), ...(inventory?.archivedStocks || [])],
    tanks = inventory?.tanks || [];
  const stock = stocks.find((s) => s.id === entry?.stockId);
  const editing = draft.lines.find((line) => line.id === entry?.lineId);
  const available = stock ? stock.quantity - cartReserved(draft.lines, stock.id!, editing?.id) : 0;
  function add(inputs: CartInputs) {
    if (saving.current || current.current.pending || !entry || !stock) return;
    try {
      const tank = tanks.find((t) => t.id === stock.tankId);
      if (!tank) throw Error('Tank bulunamadı.');
      const prior = current.current.lines.find((line) => line.id === entry.lineId);
      if (
        prior &&
        lineProblem(prior, [prior], stocks, tanks) &&
        lineProblem(prior, [prior], stocks, tanks) !== 'Sepetteki toplam adet ve hediye mevcut stoku aşıyor.'
      )
        throw Error('Stok değişti. Kalemi kaldırıp yeniden seçin.');
      const line = makeCartLine(stock, tank, inputs, prior?.id || newId(), !!entry.legacy);
      const others = current.current.lines.filter((item) => item.id !== prior?.id);
      if (others.some((l) => !!l.legacyStock !== !!line.legacyStock))
        throw Error('Eski ve güncel stok satışlarını ayrı kaydedin.');
      const next = [...others, line];
      const problem = lineProblem(line, next, stocks, tanks);
      if (problem) throw Error(problem);
      persist({ ...current.current, lines: next });
      setEntry(undefined);
      setError('');
      setToast(line.tankName + ' · ' + line.fishName + (prior ? ' güncellendi' : ' sepete eklendi'));
    } catch (e) {
      setError(message(e));
    }
  }
  async function submit() {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError('');
    let submitted = false;
    const retrying = !!current.current.pending;
    try {
      let pending = current.current.pending;
      if (!pending) {
        if (!inventory || inventoryError || !customers || catalogError)
          throw Error('Güncel stok ve müşteri bilgileri henüz yüklenmedi.');
        const data = buildCartSale(current.current, stocks, tanks, customers);
        pending = {
          id: newId(),
          data: { ...data, date: data.date.toISOString() },
        };
        persist({ ...current.current, pending }, true);
      }
      submitted = true;
      await salesService.addSale({ ...pending.data, date: new Date(pending.data.date) }, pending.id);
      persist(emptyCart());
      setDrawer(false);
      setEntry(undefined);
      setRevision((n) => n + 1);
      setToast('Satış kaydedildi ve stoklar güncellendi.');
    } catch (e) {
      if (submitted && (rejectedStock(e) || (!retrying && definiteRejection(e))))
        persist({ ...current.current, pending: undefined });
      setError(
        submitted && current.current.pending
          ? 'Satış sonucu kesinleşmedi. Aynı işlemi tekrar dene; stok ikinci kez düşmez. ' + message(e)
          : message(e),
      );
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  const totals = cartTotals(draft.lines, Number(draft.discount || 0));
  const problems = inventory ? draft.lines.map((line) => lineProblem(line, draft.lines, stocks, tanks)) : [];
  const legacyCart = draft.lines.some((l) => l.legacyStock);
  const options = stocks
    .filter((s) => cartStockAvailable(s, tanks, legacyCart) && s.quantity > cartReserved(draft.lines, s.id!))
    .map((s) => ({
      id: s.id!,
      name: [
        s.tankName,
        s.sectionName,
        s.fishTypeName,
        gradeLabel(s.grade),
        (s.estimated ? '≈ ' : '') + integerText(s.quantity - cartReserved(draft.lines, s.id!)) + ' adet',
      ]
        .filter(Boolean)
        .join(' · '),
    }));
  const entryProblem = editing && inventory && lineProblem(editing, [editing], stocks, tanks);
  const entryInvalid = entryProblem && entryProblem !== 'Sepetteki toplam adet ve hediye mevcut stoku aşıyor.';
  const context = useMemo(
    () => ({
      openCart,
      openStock,
      openLegacyStock,
      addLegacyStock,
      reserved: (id: string) => cartReserved(draft.lines, id),
      revision,
      mode: draft.lines.length ? (legacyCart ? ('legacy' as const) : ('current' as const)) : undefined,
    }),
    [openCart, openStock, openLegacyStock, addLegacyStock, draft.lines, revision, legacyCart],
  );
  return (
    <Context.Provider value={context}>
      {children}
      {enabled && (
        <>
          <Button
            variant="contained"
            onClick={openCart}
            startIcon={<ShoppingCartOutlined />}
            aria-label={'Satış sepeti · ' + draft.lines.length + ' grup'}
            sx={{
              position: 'fixed',
              bottom: 16,
              right: 16,
              zIndex: (theme) => theme.zIndex.drawer - 1,
              borderRadius: 3,
              boxShadow: 3,
              py: 1.1,
            }}
          >
            {draft.lines.length ? draft.lines.length + ' grup · ' + currency(totals.subtotal) : 'Sepet'}
          </Button>
          <Drawer
            anchor="right"
            open={drawer}
            onClose={() => {
              if (!busy) setDrawer(false);
            }}
            PaperProps={{
              role: 'dialog',
              'aria-label': 'Satış sepeti',
              sx: { width: { xs: '100%', sm: 460 }, maxWidth: '100%' },
            }}
          >
            <Box px={2} py={1.5} display="flex" alignItems="center" gap={1} borderBottom="1px solid #dce7ef">
              <ShoppingCartOutlined color="primary" />
              <Typography variant="h6" flex={1}>
                Satış sepeti ({draft.lines.length})
              </Typography>
              <IconButton aria-label="Sepeti kapat" disabled={busy} onClick={() => setDrawer(false)}>
                <Close />
              </IconButton>
            </Box>
            <Box sx={{ flex: 1, overflowY: 'auto', p: 2 }}>
              <Stack spacing={1.5}>
                {legacyCart && <Alert severity="info">Eski stok satışı · güncel 3D stok değişmez.</Alert>}
                {draft.pending && (
                  <Alert severity="warning">
                    Önceki satışın sonucu bekliyor. Aynı işlemle tekrar dene; kalemleri değiştirmeden sonuç
                    doğrulanacak.
                  </Alert>
                )}
                {error && !entry && <Alert severity="error">{error}</Alert>}
                {(inventoryError || catalogError) && (
                  <Alert
                    severity="error"
                    action={<Button onClick={() => setReload((n) => n + 1)}>Tekrar yükle</Button>}
                  >
                    {inventoryError || catalogError}
                  </Alert>
                )}
                {!inventory && !inventoryError && <LinearProgress />}
                {!draft.pending && (
                  <SearchSelect
                    label="Tank / balık ara"
                    options={options}
                    value=""
                    onChange={(id) => {
                      if (id) openEntry(id, legacyCart);
                    }}
                    disabled={locked || !inventory || !!inventoryError}
                  />
                )}
                {!legacyCart &&
                  !locked &&
                  inventory &&
                  !inventoryError &&
                  saleSuggestions(stocks, tanks, draft.lines).length > 0 && (
                    <Box display="flex" flexWrap="wrap" gap={0.5}>
                      {saleSuggestions(stocks, tanks, draft.lines)
                        .slice(0, 5)
                        .map((s) => (
                          <Chip
                            key={s.id}
                            icon={<Add />}
                            clickable
                            size="small"
                            variant="outlined"
                            onClick={() => openStock(s.id!)}
                            label={s.tankName + ' · ' + s.fishTypeName}
                          />
                        ))}
                    </Box>
                  )}
                {!draft.lines.length && (
                  <Typography color="text.secondary" variant="body2">
                    Sepet boş. Bir akvaryumdan Sat seçeneğiyle veya yukarıdaki aramadan balık ekleyebilirsin.
                  </Typography>
                )}
                {draft.lines.map((line, index) => (
                  <Paper key={line.id} variant="outlined" sx={{ p: 1.5 }}>
                    <Box display="flex" alignItems="center" gap={1}>
                      <Chip label={line.tankName} size="small" color="primary" variant="outlined" />
                      <Typography fontWeight={600} flex={1}>
                        {line.fishName}
                      </Typography>
                      <IconButton
                        size="small"
                        disabled={locked}
                        aria-label={line.tankName + ' kalemini düzenle'}
                        onClick={() => {
                          setEntry({
                            stockId: line.stockId,
                            lineId: line.id,
                            legacy: line.legacyStock,
                          });
                          setError('');
                        }}
                      >
                        <EditOutlined fontSize="small" />
                      </IconButton>
                      <IconButton
                        size="small"
                        disabled={locked}
                        color="error"
                        aria-label={line.tankName + ' kalemini kaldır'}
                        onClick={() =>
                          patch({
                            lines: draft.lines.filter((x) => x.id !== line.id),
                          })
                        }
                      >
                        <DeleteOutline fontSize="small" />
                      </IconButton>
                    </Box>
                    <Box
                      display="flex"
                      alignItems="center"
                      gap={1}
                      justifyContent="space-between"
                      flexWrap="wrap"
                      mt={0.5}
                    >
                      <Typography variant="caption" color="text.secondary">
                        {gradeLabel(line.grade) || { small: 'Küçük', medium: 'Orta', large: 'Büyük' }[line.size]} ·{' '}
                        {line.quantity} adet
                        {line.gift ? ' + ' + line.gift + ' hediye' : ''} · {currency(line.unitPrice)}/adet
                        {line.estimated ? ' · Tahmini stok' : ''}
                      </Typography>
                      <Typography fontWeight={700}>
                        {currency(Math.round(line.quantity * line.unitPrice * 100) / 100)}
                      </Typography>
                    </Box>
                    {!draft.pending && problems[index] && (
                      <Alert severity="warning" sx={{ mt: 1 }}>
                        {problems[index]}
                      </Alert>
                    )}
                  </Paper>
                ))}
                <SearchSelect
                  label="Müşteri"
                  options={(customers || []).map((c) => ({
                    id: c.id!,
                    name: c.name,
                  }))}
                  value={draft.customerId}
                  onChange={(customerId) => patch({ customerId })}
                  required
                  disabled={locked || !customers || !!catalogError}
                />
                <Box display="grid" gridTemplateColumns="1fr 1fr" gap={1}>
                  <TextField
                    label="Tarih"
                    type="date"
                    size="small"
                    value={draft.date}
                    onChange={(e) => patch({ date: e.target.value })}
                    disabled={locked}
                    InputLabelProps={{ shrink: true }}
                  />
                  <TextField
                    label="İndirim (₺)"
                    type="number"
                    size="small"
                    value={draft.discount}
                    onChange={(e) => patch({ discount: e.target.value })}
                    disabled={locked}
                    inputProps={{ min: 0, step: 0.01 }}
                  />
                </Box>
                <TextField
                  label="Satış notu"
                  size="small"
                  multiline
                  minRows={2}
                  value={draft.notes}
                  onChange={(e) => patch({ notes: e.target.value })}
                  disabled={locked}
                />
              </Stack>
            </Box>
            <Box
              sx={{
                p: 2,
                borderTop: '1px solid #dce7ef',
                bgcolor: 'background.paper',
              }}
            >
              <Box display="flex" justifyContent="space-between" alignItems="center" gap={1} mb={1}>
                <Typography variant="body2" color="text.secondary">
                  {integerText(totals.quantity)} balık + {integerText(totals.gift)} hediye
                </Typography>
                <Typography variant="h6" color="primary.main">
                  {currency(totals.total)}
                </Typography>
              </Box>
              <Button
                fullWidth
                variant="contained"
                disabled={
                  busy ||
                  (!draft.pending &&
                    (!draft.lines.length ||
                      !draft.customerId ||
                      !inventory ||
                      !!inventoryError ||
                      !customers ||
                      !!catalogError ||
                      problems.some(Boolean) ||
                      !Number.isFinite(totals.total) ||
                      Number(draft.discount || 0) < 0 ||
                      totals.total < 0))
                }
                onClick={() => void submit()}
              >
                {busy ? 'Kaydediliyor…' : draft.pending ? 'Satışı tekrar doğrula' : 'Satışı tamamla'}
              </Button>
              <Button fullWidth sx={{ mt: 0.5 }} disabled={busy} onClick={() => setDrawer(false)}>
                Balık eklemeye devam et
              </Button>
            </Box>
          </Drawer>
          <Dialog
            className="bom-editor"
            open={!!entry}
            onClose={() => {
              setEntry(undefined);
              setError('');
            }}
            fullWidth
            maxWidth="xs"
          >
            <DialogTitle>{editing ? 'Sepet kalemini düzenle' : 'Sepete balık ekle'}</DialogTitle>
            {error && entry && (
              <Alert severity="error" sx={{ mx: 2 }}>
                {error}
              </Alert>
            )}
            {entry &&
              (stock &&
              inventory &&
              fishes &&
              cartStockAvailable(stock, tanks, !!entry.legacy) &&
              !entryInvalid &&
              !inventoryError ? (
                <CartLineEditor
                  key={entry?.lineId || entry?.stockId}
                  stock={stock}
                  line={editing}
                  available={available}
                  legacy={entry.legacy}
                  suggested={
                    entry.legacy && stock.estimatedPrice
                      ? stock.estimatedPrice
                      : suggestedSalePrice(
                          stock,
                          fishes.find((f) => f.id === stock.fishTypeId),
                        )
                  }
                  onAdd={add}
                  close={() => {
                    setEntry(undefined);
                    setError('');
                  }}
                />
              ) : (
                <DialogContent>
                  {inventoryError ||
                  catalogError ||
                  entryInvalid ||
                  (inventory && (!stock || !cartStockAvailable(stock, tanks, !!entry.legacy))) ? (
                    <Alert severity="warning">
                      {inventoryError || catalogError || entryProblem || 'Bu stok artık satışa uygun değil.'}
                    </Alert>
                  ) : (
                    <LinearProgress />
                  )}
                  <Button
                    onClick={() => {
                      setEntry(undefined);
                      setError('');
                    }}
                  >
                    Kapat
                  </Button>
                </DialogContent>
              ))}
          </Dialog>
          <Snackbar
            open={!!toast}
            autoHideDuration={2600}
            message={toast}
            onClose={() => setToast('')}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
          />
        </>
      )}
    </Context.Provider>
  );
}
