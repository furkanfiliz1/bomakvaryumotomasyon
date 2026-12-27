const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const { JSDOM } = require('jsdom');

test('global cart survives route changes and reload, edits per-tank lines, and retries one frozen sale', async () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', {
    url: 'http://localhost/',
    pretendToBeVisual: true,
  });
  global.window = dom.window;
  global.document = dom.window.document;
  global.navigator = dom.window.navigator;
  global.HTMLElement = dom.window.HTMLElement;
  global.DocumentFragment = dom.window.DocumentFragment;
  global.sessionStorage = dom.window.sessionStorage;
  global.requestAnimationFrame = dom.window.requestAnimationFrame.bind(dom.window);
  global.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(dom.window);
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const React = require('react');
  const { render, fireEvent, cleanup, waitFor, within } = require('@testing-library/react');
  const h = React.createElement;
  const { load } = require('./helpers/store.cjs')();
  const tanks = [
    { id: 't1', name: 'FF69', isActive: true },
    { id: 't2', name: 'FF72', isActive: true },
  ];
  const stocks = tanks.map((tank, i) => ({
    id: 's' + (i + 1),
    tankId: tank.id,
    tankName: tank.name,
    fishTypeId: 'f',
    fishTypeName: 'Silver',
    grade: 'Satış',
    categoryName: 'Melek',
    quantity: 85,
    unitCost: 5,
    estimatedPrice: 25,
    estimated: i === 0,
  }));
  const legacyTank = { id: 'old', name: 'Eski Beta', archived: true, legacyOpen: true, isActive: false };
  const archivedStocks = [
    { ...stocks[0], id: 'old-stock', tankId: 'old', tankName: 'Eski Beta', fishTypeName: 'Beta', estimated: false },
  ];
  const sent = [];
  let nextId = 0;
  const mod = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync('src/components/sales/SaleCartProvider.tsx', 'utf8'), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
    },
  }).outputText;
  const req = (name) => {
    if (name === '../shared/SearchSelect')
      return {
        __esModule: true,
        default: ({ label, options, value, onChange, disabled }) =>
          h(
            'label',
            null,
            label,
            h(
              'select',
              { value, disabled, onChange: (e) => onChange(e.target.value) },
              h('option', { value: '' }, 'Seç'),
              ...options.map((x) => h('option', { value: x.id, key: x.id }, x.name)),
            ),
          ),
      };
    if (name.endsWith('/tankService'))
      return {
        watchInventory: (ready) => {
          ready({ tanks: [...tanks, legacyTank], stocks, archivedStocks });
          return () => {};
        },
      };
    if (name.endsWith('/fishService'))
      return { fishService: { getAllFishes: async () => [{ id: 'f', name: 'Silver', gradePrices: { Satış: 25 } }] } };
    if (name.endsWith('/customerService'))
      return { customerService: { getAllCustomers: async () => [{ id: 'c', name: 'Deneme müşteri' }] } };
    if (name.endsWith('/salesService'))
      return {
        salesService: {
          addSale: async (data, id) => {
            sent.push({ data, id });
            if (sent.length === 1) throw Object.assign(Error('network'), { code: 'unavailable' });
            return id;
          },
        },
      };
    if (name.endsWith('/layoutService')) return { newId: () => 'id-' + ++nextId };
    if (name.endsWith('/SaleLineTotal'))
      return { SaleLineTotal: ({ quantity, unitPrice }) => h('span', null, 'Satır: ' + quantity * unitPrice) };
    if (name.startsWith('../../utils/')) return load('src/utils/' + name.split('/').pop() + '.ts');
    return require(name);
  };
  new Function('require', 'module', 'exports', code)(req, mod, mod.exports);
  const { SaleCartProvider, useSaleCart } = mod.exports;
  const page = ({ tank }) => {
    const cart = useSaleCart();
    return h(
      'div',
      null,
      h('span', null, 'Oda ' + tank),
      h('button', { onClick: () => cart.openStock(tank === 'FF69' ? 's1' : 's2') }, 'Sat'),
      h('button', { onClick: () => cart.openLegacyStock('old-stock') }, 'Eski stok sat'),
      h('span', null, 'Sepette ' + cart.reserved('s1')),
    );
  };
  const app = (tank) => h(SaleCartProvider, { storageKey: 'test-cart' }, h(page, { tank }));
  const screen = within(document.body);
  let ui = render(app('FF69'));
  try {
    fireEvent.click(await screen.findByRole('button', { name: 'Sat', exact: true }));
    await waitFor(() => screen.getByLabelText('Adet'));
    fireEvent.change(screen.getByLabelText('Adet'), { target: { value: '20' } });
    fireEvent.change(screen.getByLabelText('Hediye'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sepete ekle', exact: true }));
    await waitFor(() => assert.ok(screen.getByText('Sepette 22')));
    assert.equal(sent.length, 0);
    ui.rerender(app('FF72'));
    assert.ok(screen.getByText('Oda FF72'));
    fireEvent.click(await screen.findByRole('button', { name: 'Sat', exact: true }));
    await waitFor(() => screen.getByLabelText('Adet'));
    fireEvent.change(screen.getByLabelText('Adet'), { target: { value: '30' } });
    fireEvent.change(screen.getByLabelText('Hediye'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sepete ekle', exact: true }));
    await waitFor(() => assert.equal(JSON.parse(sessionStorage.getItem('test-cart')).lines.length, 2));
    ui.unmount();
    ui = render(app('FF72'));
    fireEvent.click(screen.getByRole('button', { name: 'Satış sepeti · 2 grup' }));
    const drawer = within(await screen.findByRole('dialog', { name: 'Satış sepeti' }));
    assert.ok(drawer.getByText('FF69'));
    assert.ok(drawer.getByText('FF72'));
    await waitFor(() => assert.equal(drawer.getByLabelText('Müşteri').disabled, false));
    fireEvent.change(drawer.getByLabelText('Müşteri'), { target: { value: 'c' } });
    fireEvent.click(drawer.getByRole('button', { name: 'FF72 kalemini düzenle' }));
    await waitFor(() => screen.getByLabelText('Adet'));
    fireEvent.change(screen.getByLabelText('Adet'), { target: { value: '25' } });
    fireEvent.click(screen.getByRole('button', { name: 'Güncelle', exact: true }));
    await waitFor(() =>
      assert.equal(JSON.parse(sessionStorage.getItem('test-cart')).lines.find((x) => x.stockId === 's2').quantity, 25),
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Satışı tamamla' }));
    await waitFor(() => assert.equal(sent.length, 1));
    await waitFor(() => assert.ok(drawer.getByRole('button', { name: 'Satışı tekrar doğrula' })));
    assert.equal(sent[0].data.items.length, 2);
    assert.equal(sent[0].data.items[0].tankId, 't1');
    assert.equal(sent[0].data.items[1].tankId, 't2');
    assert.equal(sent[0].data.total, 1125);
    assert.equal(drawer.getByRole('button', { name: 'FF72 kalemini kaldır' }).disabled, true);
    ui.unmount();
    ui = render(app('FF72'));
    fireEvent.click(screen.getByRole('button', { name: 'Satış sepeti · 2 grup' }));
    const reopened = within(await screen.findByRole('dialog', { name: 'Satış sepeti' }));
    fireEvent.click(reopened.getByRole('button', { name: 'Satışı tekrar doğrula' }));
    await waitFor(() => assert.equal(sent.length, 2));
    assert.equal(sent[1].id, sent[0].id);
    assert.equal(JSON.stringify(sent[1].data), JSON.stringify(sent[0].data));
    await waitFor(() => assert.equal(JSON.parse(sessionStorage.getItem('test-cart')).lines.length, 0));
    await waitFor(() => assert.ok(screen.getByText('Oda FF72')));
    fireEvent.click(screen.getByRole('button', { name: 'Eski stok sat' }));
    await waitFor(() => screen.getByLabelText('Adet'));
    fireEvent.change(screen.getByLabelText('Adet'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sepete ekle', exact: true }));
    await waitFor(() => assert.equal(JSON.parse(sessionStorage.getItem('test-cart')).lines[0]?.legacyStock, true));
    fireEvent.click(await screen.findByRole('button', { name: 'Sat', exact: true }));
    const oldDrawer = within(await screen.findByRole('dialog', { name: 'Satış sepeti' }));
    assert.ok(await oldDrawer.findByText(/Eski ve güncel stok satışlarını ayrı kaydedin/));
    assert.equal(oldDrawer.getByLabelText('Tank / balık ara').querySelector('option[value="s2"]'), null);
    fireEvent.change(oldDrawer.getByLabelText('Müşteri'), { target: { value: 'c' } });
    fireEvent.click(oldDrawer.getByRole('button', { name: 'Satışı tamamla' }));
    await waitFor(() => assert.equal(sent.length, 3));
    assert.equal(sent[2].data.items[0].legacyStock, true);
    assert.equal(sent[2].data.items[0].tankId, 'old');
    assert.equal(sent[2].data.items[0].quantity, 4);
  } finally {
    cleanup();
    dom.window.close();
  }
});
