const { test } = require('node:test');
const assert = require('node:assert/strict');
const store = require('./helpers/store.cjs');
function setup() {
  const { load, state } = store();
  state['aquariumLayouts/current'] = { inventoryId: 'live' };
  state['tanks/t'].name = 'Eski Beta';
  state['tanks/live'] = { name: 'FF1', inventoryId: 'live', isActive: true };
  state['tankStocks/live'] = { tankId: 'live', inventoryId: 'live', fishTypeId: 'f', quantity: 100, unitCost: 0 };
  state['tanks/prior'] = { name: 'Eski yerleşim', inventoryId: 'prior', isActive: true };
  state['tankStocks/prior'] = { tankId: 'prior', inventoryId: 'prior', fishTypeId: 'f', quantity: 12 };
  return {
    state,
    tanks: load('src/services/tankService.ts').tankService,
    save: load('src/services/inventoryDocumentService.ts').saveInventoryDocument,
    receive: load('src/services/stockMovementService.ts').receiveMany,
    cart: load('src/utils/saleCart.ts'),
  };
}
const line = (q = 10, gift = 2) => ({
  tankId: 't',
  stockId: 's',
  fishId: 'f',
  size: 'medium',
  quantity: q,
  gift,
  unitCost: 0,
  legacyStock: true,
});
test('legacy stock stays out of current count; explicit old cart sale and retry affect only old tank', async () => {
  const { state, tanks, save, cart } = setup();
  const active = await tanks.getTankStocks();
  const archive = await tanks.getArchivedTankStocks();
  const all = await tanks.getAllTanks();
  assert.equal(active.length, 1);
  assert.equal(active[0].id, 'live');
  assert.equal(archive.length, 2);
  const stock = archive.find((s) => s.id === 's'),
    tank = all.find((t) => t.id === 't');
  assert.equal(tank.legacyOpen, true);
  assert.equal(cart.cartStockAvailable(stock, all), false);
  assert.equal(cart.cartStockAvailable(stock, all, true), true);
  assert.equal(
    cart.cartStockAvailable(
      archive.find((s) => s.id === 'prior'),
      all,
      true,
    ),
    false,
  );
  const entry = cart.makeCartLine(stock, tank, { quantity: 10, gift: 2, unitPrice: 20 }, 'id', true);
  const sale = cart.buildCartSale(
    { ...cart.emptyCart(), lines: [entry], customerId: 'c', date: '2026-12-20' },
    [...active, ...archive],
    all,
    [{ id: 'c', name: 'Müşteri' }],
  );
  assert.equal(sale.items[0].legacyStock, true);
  assert.equal(sale.items[0].tankName, 'Eski Beta');
  await save('sales', 'old-sale', sale, true);
  await save('sales', 'old-sale', sale, true);
  assert.equal(state['tankStocks/s'].quantity, 28);
  assert.equal(state['tankStocks/live'].quantity, 100);
  assert.equal(state['sales/old-sale'].total, 200);
  await save('sales', 'old-sale', { items: [line(5, 1)] });
  assert.equal(state['tankStocks/s'].quantity, 34);
  await save('sales', 'old-sale', null);
  assert.equal(state['tankStocks/s'].quantity, 40);
  assert.equal(state['tankStocks/live'].quantity, 100);
});
test('closing preserves stock and sales history; new sale blocked, prior reversal and reopening safe', async () => {
  const { state, tanks, save } = setup();
  await save('sales', 'one', { items: [line()] }, true);
  await tanks.setLegacyTankClosed('t', true, 'close');
  assert.equal(state['tankStocks/s'].quantity, 28);
  assert.equal(state['tanks/t'].legacyClosed, true);
  assert.equal((await tanks.getAllTanks()).find((t) => t.id === 't').legacyOpen, false);
  assert.ok(state['sales/one']);
  await assert.rejects(save('sales', 'new', { items: [line()] }, true), /kapalı/);
  await assert.rejects(save('sales', 'one', { items: [line(12, 2)] }), /kapalı/);
  await save('sales', 'one', null);
  assert.equal(state['tankStocks/s'].quantity, 40);
  await tanks.setLegacyTankClosed('t', false, 'open');
  assert.equal((await tanks.getAllTanks()).find((t) => t.id === 't').legacyOpen, true);
  await assert.rejects(tanks.setLegacyTankClosed('live', true, 'bad'), /manuel/);
});
test('cannot bypass archive scope or mix live and old stocks, even on edits', async () => {
  const { state, save } = setup();
  const { legacyStock, ...ordinary } = line();
  const live = { ...ordinary, stockId: 'live', tankId: 'live' };
  await assert.rejects(save('sales', 'bad', { items: [ordinary] }, true), /Arşiv/);
  await assert.rejects(save('sales', 'bad', { items: [line(), live] }, true), /ayrı/);
  await assert.rejects(save('sales', 'bad', { items: [{ ...live, legacyStock: true }] }, true), /geçersiz/);
  await assert.rejects(
    save('sales', 'bad', { items: [{ ...line(), stockId: 'prior', tankId: 'prior' }] }, true),
    /geçersiz/,
  );
  await assert.rejects(save('purchases', 'bad', { items: [line()] }, true), /ayrı/);
  await save('sales', 'old', { items: [line()] }, true);
  await assert.rejects(save('sales', 'old', { items: [live] }), /kapsamı/);
  assert.equal(state['tankStocks/s'].quantity, 28);
  assert.equal(state['tankStocks/live'].quantity, 100);
});
test('missing old stock intake is audited, retry-safe, no income or purchase, never touches active stock', async () => {
  const { state, tanks, receive } = setup();
  const input = {
    tankId: 't',
    sectionId: 'main',
    fishTypeId: 'f',
    size: 'small',
    quantity: 8,
    unitCost: 5,
    estimatedPrice: 20,
    grade: '',
    estimated: false,
    unknown: false,
    origin: 'purchase',
    purpose: 'sale',
  };
  const groups = [{ input }];
  await assert.rejects(receive(groups, 'normal'), /Arşiv|envanter|aktif/);
  const result = await receive(groups, 'legacy', undefined, true);
  await receive(groups, 'legacy', undefined, true);
  const newStock = state['tankStocks/' + result.stockIds[0]];
  assert.equal(newStock.quantity, 8);
  assert.equal(newStock.inventoryId, undefined);
  assert.equal(state['tankMovements/legacy'].type, 'legacy-intake');
  assert.equal(
    Object.keys(state).some((k) => k.startsWith('sales/') || k.startsWith('purchases/')),
    false,
  );
  assert.equal((await tanks.getTankStocks()).length, 1);
  await tanks.setLegacyTankClosed('t', true, 'close');
  await assert.rejects(receive(groups, 'late', undefined, true), /açık eski tank/);
  await assert.rejects(receive([{ input: { ...input, tankId: 'live' } }], 'bad', undefined, true), /açık eski tank/);
});
