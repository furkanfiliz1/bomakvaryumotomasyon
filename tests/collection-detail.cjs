const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const { JSDOM } = require('jsdom');

test('receivable and payment history collapse show only the linked sale, including gifts and recorded discounts', async () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.navigator = dom.window.navigator;
  global.HTMLElement = dom.window.HTMLElement;
  global.DocumentFragment = dom.window.DocumentFragment;
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const React = require('react');
  const { render, fireEvent, cleanup, screen, within } = require('@testing-library/react');
  const { ThemeProvider, createTheme } = require('@mui/material');
  const { load } = require('./helpers/store.cjs')();
  const { formatTurkishCurrency } = load('src/utils/currency.ts');
  const sales = [
    {
      id: 'a',
      customerId: 'c',
      customerName: 'Malatya',
      date: '2026-12-27',
      subtotal: 1000,
      discount: 100,
      total: 900,
      items: [
        {
          fishName: 'Silver',
          grade: 'Satış',
          tankName: 'FF17',
          quantity: 40,
          soldQuantity: 40,
          gift: 2,
          unitPrice: 25,
          total: 1000,
        },
      ],
    },
    {
      id: 'b',
      customerId: 'c',
      customerName: 'Malatya',
      date: '2026-12-27',
      subtotal: 600,
      discount: 0,
      total: 600,
      items: [
        {
          fishName: 'Beta',
          legacyStock: true,
          tankName: 'Beta tankı',
          tankId: 'beta-old',
          quantity: 20,
          gift: 0,
          unitPrice: 30,
          total: 600,
        },
      ],
    },
  ];
  const payments = [
    {
      id: 'p1',
      saleId: 'b',
      customerId: 'c',
      customerName: 'Malatya',
      date: '2026-12-28',
      saleTotal: 600,
      collectedAmount: 600,
    },
    {
      id: 'p2',
      saleId: 'missing',
      customerId: 'c',
      customerName: 'Malatya',
      date: '2026-12-28',
      saleTotal: 20,
      collectedAmount: 20,
    },
  ];
  const cache = {};
  function component(path) {
    if (cache[path]) return cache[path].exports;
    const module = { exports: {} };
    cache[path] = module;
    const code = ts.transpileModule(fs.readFileSync(path, 'utf8'), {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        module: ts.ModuleKind.CommonJS,
        esModuleInterop: true,
      },
    }).outputText;
    const req = (name) => {
      if (name.endsWith('/tankService')) return { tankService: { getAllTanks: async () => [{ id: 'beta-old', name: 'Beta tankı', archived: true, legacyRemoved: true }] } };
      if (name.endsWith('/tankList')) return load('src/utils/tankList.ts');
      if (name.endsWith('/customerService')) return { customerService: { getAllCustomers: async () => [] } };
      if (name.endsWith('/collectionService'))
        return { collectionService: { getAllCollections: async () => payments } };
      if (name.endsWith('/salesService')) return { salesService: { getAllSales: async () => sales } };
      if (name.endsWith('/CollectionSaleDetail')) return component('src/pages/Collections/CollectionSaleDetail.tsx');
      if (name.endsWith('/SearchSelect')) return component('src/components/shared/SearchSelect.tsx');
      if (name.endsWith('/RecordTable')) return component('src/components/shared/RecordTable.tsx');
      if (name.endsWith('/reportPeriod')) return load('src/utils/reportPeriod.ts');
      if (name.endsWith('/currency') || name === '@utils') return { formatTurkishCurrency };
      if (name.endsWith('/partitions')) return load('src/utils/partitions.ts');
      if (name === '@components') return { useNotice: () => () => {} };
      if (name.endsWith('/useDelete')) return { oneByOne: (x) => x, useBulkDelete: () => ({ remove: () => {} }) };
      if (name === 'react-router-dom')
        return { useLocation: () => ({ pathname: '/collections' }), useNavigate: () => () => {} };
      if (name.endsWith('/Workspace'))
        return {
          Workspace: ({ tabs, children }) => React.createElement(React.Fragment, null, tabs, children),
          FilterBar: () => null,
          Summary: () => null,
          usePeriod: () => ({ period: '' }),
          matchesSearch: () => true,
          group: () => ({}),
        };
      return require(name);
    };
    new Function('require', 'module', 'exports', code)(req, module, module.exports);
    return module.exports;
  }
  const Page = component('src/pages/Collections/index.tsx').default;
  try {
    render(
      React.createElement(
        ThemeProvider,
        { theme: createTheme({ palette: { dark: { 800: '#111' } } }) },
        React.createElement(Page),
      ),
    );
    const arrow = await screen.findByRole('button', { name: 'Detaylar' });
    assert.equal(arrow.getAttribute('aria-expanded'), 'false');
    fireEvent.click(arrow);
    const detail = within(screen.getByLabelText('Satış kalemleri'));
    assert.ok(detail.getByText('Silver'));
    assert.ok(detail.getByText('Satış · FF17'));
    assert.ok(detail.getByText('40'));
    assert.ok(detail.getByText('2'));
    assert.ok(detail.getByText('₺25,00'));
    assert.ok(detail.getByText('İndirim: ₺100,00'));
    assert.ok(detail.getByText('Satış toplamı: ₺900,00'));
    assert.equal(detail.queryByText('Beta'), null);
    fireEvent.click(arrow);
    assert.equal(screen.queryByLabelText('Satış kalemleri'), null);
    fireEvent.click(screen.getByRole('tab', { name: 'Tahsilat geçmişi' }));
    const arrows = await screen.findAllByRole('button', { name: 'Detaylar' });
    fireEvent.click(arrows[0]);
    const history = within(screen.getByLabelText('Satış kalemleri'));
    assert.ok(history.getByText('Beta'));
    assert.ok(history.getByText('Eski stok'));
    assert.equal(history.queryByText(/Beta tankı/), null);
    assert.equal(history.queryByText('Silver'), null);
    fireEvent.click(arrows[1]);
    assert.ok(screen.getByText('Bağlı satış kaydı bulunamadı.'));
  } finally {
    cleanup();
    dom.window.close();
  }
});


