import { useState, useRef } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { RecordTable } from '../../components/shared/RecordTable';
import SearchSelect from '../../components/shared/SearchSelect';
import { CartLineEditor, useSaleCart } from '../../components/sales/SaleCartProvider';
import { tankService } from '../../services/tankService';
import { receiveMany, recount } from '../../services/stockMovementService';
import { newId } from '../../services/layoutService';
import { partitions, grades, gradeLabel, portion, stockLabel, locationName } from '../../utils/partitions';
import { formatTurkishCurrency as currency } from '../../utils/currency';
import type { Tank, TankStock } from '../../types/tank';
import type { Fish } from '../../types/fish';

const fmt = (n: number) => n.toLocaleString('tr-TR');
const normalize = (s: string) => s.toLocaleLowerCase('tr-TR');
const count = (rows: TankStock[], estimated: boolean) =>
  rows.filter((s) => !s.unknown && !!s.estimated === estimated).reduce((sum, s) => sum + s.quantity, 0);

export function LegacyStocksPanel({
  tanks,
  stocks,
  fishes,
  onBack,
}: {
  tanks: Tank[];
  stocks: TankStock[];
  fishes: Fish[];
  onBack: () => void;
}) {
  const cart = useSaleCart();
  const [saleId, setSaleId] = useState<string>();
  const [saleError, setSaleError] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('');
  const [showClosed, setShowClosed] = useState(false);
  const [showEmpty, setShowEmpty] = useState(false);
  const [closing, setClosing] = useState<Tank>();
  const [editing, setEditing] = useState<TankStock>();
  const [remaining, setRemaining] = useState('');
  const [loss, setLoss] = useState('0');
  const [editPrice, setEditPrice] = useState('0');
  const [editEstimated, setEditEstimated] = useState(false);
  const [adding, setAdding] = useState(false);
  const [target, setTarget] = useState('');
  const [section, setSection] = useState('main');
  const [fishId, setFishId] = useState('');
  const [size, setSize] = useState<'small' | 'medium' | 'large'>('medium');
  const [grade, setGrade] = useState('');
  const [qty, setQty] = useState('');
  const [cost, setCost] = useState('0');
  const [price, setPrice] = useState('0');
  const [estimated, setEstimated] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const operation = useRef('');
  const working = useRef(false);
  const occupied = (t: Tank) => stocks.some((s) => s.tankId === t.id && (s.quantity !== 0 || s.unknown));
  const archive = tanks.filter((t) => t.archived && (!t.legacyRemoved || occupied(t)));
  const eligible = archive.filter((t) => t.legacyOpen);
  const shown = archive.filter((t) => showClosed || !t.legacyClosed || occupied(t));
  const visible = shown.filter(
    (t) =>
      (!selected || t.id === selected) &&
      (!query ||
        normalize(t.name + ' ' + t.code).includes(normalize(query)) ||
        stocks.some((s) => s.tankId === t.id && normalize(s.fishTypeName || '').includes(normalize(query)))),
  );
  const visibleIds = new Set(visible.map((t) => t.id));
  const rows = stocks.filter((s) => visibleIds.has(s.tankId) && (showEmpty || s.quantity > 0 || s.unknown));
  const saleStock = stocks.find((s) => s.id === saleId);
  const saleTank = eligible.find((t) => t.id === saleStock?.tankId);
  const selectedTarget = eligible.find((t) => t.id === target);
  const chosenFish = fishes.find((f) => f.id === fishId);
  const valid =
    !!selectedTarget &&
    !!chosenFish &&
    confirmed &&
    qty !== '' &&
    Number.isSafeInteger(Number(qty)) &&
    Number(qty) > 0 &&
    cost !== '' &&
    price !== '' &&
    [cost, price].every((n) => Number.isFinite(Number(n)) && Number(n) >= 0);
  const canEdit =
    !!editing?.id &&
    eligible.some((t) => t.id === editing.tankId) &&
    remaining.trim() !== '' &&
    loss.trim() !== '' &&
    editPrice.trim() !== '' &&
    [remaining, loss].every((v) => Number.isSafeInteger(Number(v)) && Number(v) >= 0) &&
    Number.isSafeInteger(Number(remaining) + Number(loss)) &&
    (editing.unknown || Number(loss) <= editing.quantity) &&
    Number(remaining) >= cart.reserved(editing.id) &&
    Number.isFinite(Number(editPrice)) &&
    Number(editPrice) >= 0;
  function startEdit(stock: TankStock) {
    setEditing(stock);
    setRemaining(stock.unknown ? '' : String(stock.quantity));
    setLoss('0');
    setEditPrice(String(stock.estimatedPrice || 0));
    setEditEstimated(!!stock.estimated);
    setError('');
    operation.current = newId();
  }
  function startAdd() {
    const t = eligible.find((t) => t.id === selected) || (eligible.length === 1 ? eligible[0] : undefined);
    setTarget(t?.id || '');
    setSection(partitions(t)[0].id);
    setFishId('');
    setQty('');
    setGrade('');
    setSize('medium');
    setCost('0');
    setPrice('0');
    setEstimated(false);
    setConfirmed(false);
    setError('');
    operation.current = newId();
    setAdding(true);
  }
  async function perform(action: () => Promise<unknown>, success: () => void) {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      await action();
      success();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'İşlem tamamlanamadı.');
    } finally {
      working.current = false;
      setBusy(false);
    }
  }
  const tankRows = (id?: string) => stocks.filter((s) => s.tankId === id);
  return (
    <Stack spacing={2}>
      <Box display="flex" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
        <Typography variant="h5">Stok yönetimi · Eski stoklar</Typography>
        <Button variant="outlined" onClick={onBack}>
          Güncel stoklara dön
        </Button>
      </Box>
      <Alert severity="info">
        Eski manuel tanklarını buradan takip et. Satışlar gerçek satış tarihiyle kaydedilir; güncel 3D stoklarına dahil
        edilmez. Önceki yerleşimlerden kalan arşivler yalnızca görüntülenebilir.
      </Alert>
      {feedback && (
        <Alert severity="success" onClose={() => setFeedback('')}>
          {feedback}
        </Alert>
      )}
      {error && !adding && !closing && !editing && <Alert severity="error">{error}</Alert>}
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Box display="flex" alignItems="center" flexWrap="wrap" gap={1} mb={2}>
          <TextField size="small" label="Tank veya tür ara" value={query} onChange={(e) => setQuery(e.target.value)} />
          <Box minWidth={180}>
            <SearchSelect
              label="Eski tank"
              options={shown.map((t) => ({ id: t.id!, name: t.name }))}
              value={selected}
              onChange={setSelected}
            />
          </Box>
          <Button
            onClick={() => {
              setSelected('');
              setQuery('');
            }}
          >
            Temizle
          </Button>
          <FormControlLabel
            control={
              <Checkbox
                checked={showClosed}
                onChange={(e) => {
                  setShowClosed(e.target.checked);
                  setSelected('');
                }}
              />
            }
            label="Kapatılanları göster"
          />
          <Button variant="contained" onClick={startAdd} disabled={!eligible.length} sx={{ ml: 'auto' }}>
            + Eksik eski stok gir
          </Button>
        </Box>
        <Typography fontWeight={700} mb={1}>
          Eski tanklar ({visible.length})
        </Typography>
        <RecordTable
          rows={visible}
          columns={[
            ['Tank', (t) => t.name, (t) => t.name],
            ['Kod', (t) => t.code],
            ['Net', (t) => fmt(count(tankRows(t.id), false)), (t) => count(tankRows(t.id), false)],
            ['Tahmini', (t) => '≈ ' + fmt(count(tankRows(t.id), true)), (t) => count(tankRows(t.id), true)],
            [
              'Durum',
              (t) => (
                <Chip
                  size="small"
                  color={t.legacyOpen ? 'primary' : 'default'}
                  label={t.legacyOpen ? 'Açık' : t.legacyClosed ? 'Kapatıldı' : 'Salt arşiv'}
                />
              ),
            ],
          ]}
          actions={(t) => (
            <Box display="flex" gap={1} justifyContent="flex-end">
              <Button size="small" onClick={() => setSelected(t.id!)}>
                Stokları aç
              </Button>
              {(t.legacyOpen || (t.legacyClosed && !t.inventoryId)) && (
                <Button
                  size="small"
                  color={t.legacyClosed ? 'primary' : 'warning'}
                  onClick={() => {
                    setError('');
                    operation.current = newId();
                    setClosing(t);
                  }}
                >
                  {t.legacyClosed ? 'Yeniden aç' : 'Tankı kapat'}
                </Button>
              )}
            </Box>
          )}
        />
      </Paper>
      {cart.mode === 'current' && (
        <Alert severity="warning" action={<Button onClick={cart.openCart}>Sepeti aç</Button>}>
          Güncel stok sepetinde balık var. Eski stok satışına geçmeden önce mevcut sepeti tamamla veya boşalt.
        </Alert>
      )}
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Box display="flex" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
          <Typography fontWeight={700}>Eski balık stokları · {rows.length} grup</Typography>
          <FormControlLabel
            control={<Checkbox checked={showEmpty} onChange={(e) => setShowEmpty(e.target.checked)} />}
            label="Sıfır adetleri göster"
          />
        </Box>
        <RecordTable
          rows={rows}
          columns={[
            ['Tank', (s) => s.tankName, (s) => s.tankName],
            ['Tür', (s) => s.fishTypeName, (s) => s.fishTypeName],
            ['Boy / kaynak', stockLabel],
            ['Kalan', portion, (s) => s.quantity],
            ['Birim maliyet', (s) => currency(s.unitCost || 0)],
            ['Birim fiyat', (s) => currency(s.estimatedPrice || 0)],
          ]}
          actions={(s) => {
            const tank = archive.find((t) => t.id === s.tankId);
            const open = tank?.legacyOpen;
            return (
              <Stack direction="row" spacing={1} justifyContent="flex-end">
                {tank?.legacyClosed && !tank.inventoryId && (
                  <Button
                    size="small"
                    onClick={() => {
                      setError('');
                      operation.current = newId();
                      setClosing(tank);
                    }}
                  >
                    Yeniden aç
                  </Button>
                )}
                <Button size="small" onClick={() => startEdit(s)} disabled={!open || !s.id}>
                  Stok güncelle
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  onClick={() => {
                    if (cart.mode === 'current') {
                      cart.openCart();
                      return;
                    }
                    setSaleError('');
                    setSaleId(s.id);
                  }}
                  disabled={!open || !s.id || s.unknown || s.quantity <= cart.reserved(s.id!)}
                >
                  Sat
                </Button>
              </Stack>
            );
          }}
        />
      </Paper>
      <Dialog className="bom-editor" open={!!saleId} onClose={() => setSaleId(undefined)} fullWidth maxWidth="xs">
        <DialogTitle>Sepete balık ekle</DialogTitle>
        {saleError && (
          <Alert severity="error" sx={{ mx: 2 }}>
            {saleError}
          </Alert>
        )}
        {saleStock && saleTank ? (
          <CartLineEditor
            key={saleId}
            stock={saleStock}
            legacy
            available={saleStock.quantity - cart.reserved(saleStock.id!)}
            suggested={saleStock.estimatedPrice || 0}
            close={() => setSaleId(undefined)}
            onAdd={(inputs) => {
              try {
                cart.addLegacyStock(saleStock, saleTank, inputs);
                setSaleId(undefined);
              } catch (e) {
                setSaleError(e instanceof Error ? e.message : 'Sepete eklenemedi.');
              }
            }}
          />
        ) : (
          <DialogContent>
            <Alert severity="warning">Stok artık satışa uygun değil. Listeyi yeniden kontrol edin.</Alert>
            <Button onClick={() => setSaleId(undefined)}>Kapat</Button>
          </DialogContent>
        )}
      </Dialog>
      <Dialog open={!!editing} onClose={() => !busy && setEditing(undefined)} fullWidth maxWidth="xs">
        <DialogTitle>Stok güncelle · {editing?.fishTypeName}</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} pt={1}>
            {error && <Alert severity="error">{error}</Alert>}
            <Typography>
              {editing?.tankName} · {editing ? stockLabel(editing) : ''}
            </Typography>
            <Typography>Önceki stok: {editing ? portion(editing) : ''}</Typography>
            <TextField
              label="Kalan adet"
              type="number"
              value={remaining}
              onChange={(e) => setRemaining(e.target.value)}
              inputProps={{ min: 0, step: 1 }}
            />
            <TextField
              label="Ölüm adedi"
              type="number"
              value={loss}
              onChange={(e) => setLoss(e.target.value)}
              inputProps={{ min: 0, step: 1 }}
              helperText="Yalnızca gerçekleşen ölüm; bu adet kalan adetten tekrar düşülmez."
            />
            <TextField
              select
              label="Sayım"
              value={editEstimated ? 'estimate' : 'net'}
              onChange={(e) => setEditEstimated(e.target.value === 'estimate')}
            >
              <MenuItem value="net">Net</MenuItem>
              <MenuItem value="estimate">Tahmini</MenuItem>
            </TextField>
            <TextField
              label="Birim satış fiyatı (₺)"
              type="number"
              value={editPrice}
              onChange={(e) => setEditPrice(e.target.value)}
              inputProps={{ min: 0, step: 0.01 }}
            />
            {editing && Number(remaining) < cart.reserved(editing.id || '') && (
              <Alert severity="warning">Sepette ayrılmış adetten az stok bırakılamaz.</Alert>
            )}
            <Typography variant="body2" color="text.secondary">
              Satış veya gelir oluşmaz. Ölüm ve sayım düzeltmesi hareket geçmişine kaydedilir.
            </Typography>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={() => setEditing(undefined)}>
            İptal
          </Button>
          <Button
            variant="contained"
            disabled={busy || !canEdit}
            onClick={() =>
              editing &&
              canEdit &&
              void perform(
                () =>
                  recount(
                    editing,
                    Number(remaining) + Number(loss),
                    Number(loss),
                    editEstimated,
                    Number(editPrice),
                    operation.current,
                    true,
                  ),
                () => {
                  setEditing(undefined);
                  setFeedback('Eski stok güncellendi.');
                },
              )
            }
          >
            Kaydet
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog open={!!closing} onClose={() => !busy && setClosing(undefined)} fullWidth maxWidth="xs">
        <DialogTitle>
          {closing?.legacyClosed ? 'Eski tankı yeniden aç' : 'Eski tankı kapat'} · {closing?.name}
        </DialogTitle>
        <DialogContent>
          {error && (
            <Alert severity="error" sx={{ mb: 1 }}>
              {error}
            </Alert>
          )}
          {closing && !closing.legacyClosed && (
            <Alert severity="warning" sx={{ mb: 1 }}>
              Kalan: {fmt(count(tankRows(closing.id), false))} net · ≈ {fmt(count(tankRows(closing.id), true))} tahmini
              {tankRows(closing.id).some((s) => s.unknown) ? ' · Sayılmamış grup var' : ''}.
            </Alert>
          )}
          <Typography>
            {closing?.legacyClosed
              ? 'Tank eski stok satışlarına tekrar açılır.'
              : 'Tank eski stok çalışma listesinden kaldırılır ve yeni satış yapılamaz. Stok ve geçmiş satış kayıtları silinmez. Gerekirse yeniden açabilirsin.'}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={() => setClosing(undefined)}>
            İptal
          </Button>
          <Button
            disabled={busy}
            variant="contained"
            onClick={() =>
              closing &&
              void perform(
                () => tankService.setLegacyTankClosed(closing.id!, !closing.legacyClosed, operation.current),
                () => {
                  setClosing(undefined);
                  setSelected('');
                  setFeedback('Eski tank durumu güncellendi.');
                },
              )
            }
          >
            {closing?.legacyClosed ? 'Yeniden aç' : 'Kapat'}
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog open={adding} onClose={() => !busy && setAdding(false)} fullWidth maxWidth="sm">
        <DialogTitle>Eksik eski stok kaydı</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} pt={1}>
            <Alert severity="info">
              Sadece geçmişten kalan ve henüz kaydedilmemiş adedi gir. Yeni alış, gelir veya güncel stok oluşturulmaz.
            </Alert>
            {error && <Alert severity="error">{error}</Alert>}
            <SearchSelect
              label="Eski tank"
              options={eligible.map((t) => ({ id: t.id!, name: t.name }))}
              value={target}
              onChange={(id) => {
                setTarget(id);
                setSection(partitions(eligible.find((t) => t.id === id))[0].id);
              }}
              required
            />
            {selectedTarget && partitions(selectedTarget).length > 1 && (
              <TextField select label="Bölme" value={section} onChange={(e) => setSection(e.target.value)}>
                {partitions(selectedTarget).map((p) => (
                  <MenuItem key={p.id} value={p.id}>
                    {locationName(selectedTarget, p.id)}
                  </MenuItem>
                ))}
              </TextField>
            )}
            <SearchSelect
              label="Balık türü"
              options={fishes.map((f) => ({
                id: f.id!,
                name: f.categoryName + ' · ' + f.name,
              }))}
              value={fishId}
              onChange={(id) => {
                setFishId(id);
                setPrice(String(fishes.find((f) => f.id === id)?.unitPrice || 0));
              }}
              required
            />
            <Box display="grid" gridTemplateColumns="1fr 1fr" gap={1}>
              <TextField select label="Boy" value={size} onChange={(e) => setSize(e.target.value as typeof size)}>
                <MenuItem value="small">Küçük</MenuItem>
                <MenuItem value="medium">Orta</MenuItem>
                <MenuItem value="large">Büyük</MenuItem>
              </TextField>
              <TextField select label="Boy grubu" value={grade} onChange={(e) => setGrade(e.target.value)}>
                <MenuItem value="">Belirtilmedi</MenuItem>
                {grades.map((g) => (
                  <MenuItem key={g} value={g}>
                    {gradeLabel(g)}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                label="Adet"
                type="number"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                inputProps={{ min: 1, step: 1 }}
              />
              <TextField
                select
                label="Sayım"
                value={estimated ? 'estimate' : 'net'}
                onChange={(e) => setEstimated(e.target.value === 'estimate')}
              >
                <MenuItem value="net">Net</MenuItem>
                <MenuItem value="estimate">Tahmini</MenuItem>
              </TextField>
              <TextField
                label="Birim maliyet (₺)"
                type="number"
                value={cost}
                onChange={(e) => setCost(e.target.value)}
                inputProps={{ min: 0, step: 0.01 }}
              />
              <TextField
                label="Birim satış fiyatı (₺)"
                type="number"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                inputProps={{ min: 0, step: 0.01 }}
              />
            </Box>
            <FormControlLabel
              control={<Checkbox checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />}
              label="Bu adet güncel 3D stokta veya başka eski kayıtta bulunmuyor."
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={() => setAdding(false)}>
            İptal
          </Button>
          <Button
            disabled={busy || !valid}
            variant="contained"
            onClick={() =>
              chosenFish &&
              valid &&
              void perform(
                () =>
                  receiveMany(
                    [
                      {
                        input: {
                          tankId: target,
                          sectionId: section,
                          fishTypeId: fishId,
                          fishTypeName: chosenFish.name,
                          categoryName: chosenFish.categoryName || '',
                          size,
                          grade,
                          quantity: Number(qty),
                          unitCost: Number(cost),
                          estimatedPrice: Number(price),
                          estimated,
                          unknown: false,
                          origin: Number(cost) > 0 ? 'purchase' : 'own',
                          purpose: 'sale',
                        },
                      },
                    ],
                    operation.current,
                    undefined,
                    true,
                  ),
                () => {
                  setAdding(false);
                  setSelected(target);
                  setFeedback('Eksik eski stok kaydedildi.');
                },
              )
            }
          >
            Kaydet
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
