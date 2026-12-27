const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const { JSDOM } = require('jsdom');

test('long analysis lists show five rows and open the full list in a drawer', () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.navigator = dom.window.navigator;
  global.HTMLElement = dom.window.HTMLElement;
  global.DocumentFragment = dom.window.DocumentFragment;
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const React = require('react');
  const { render, fireEvent, cleanup, screen, within } = require('@testing-library/react');
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync('src/components/Workspace.tsx', 'utf8'), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
    },
  }).outputText;
  new Function('require', 'module', 'exports', code)(
    (name) => (name.startsWith('.') ? { formatTurkishCurrency: String } : require(name)),
    module,
    module.exports,
  );
  const { Breakdown, group } = module.exports;
  const rows = Array.from({ length: 7 }, (_, i) => i + 1);
  const series = [
    {
      ...group(
        'Uzun',
        rows,
        (n) => 'Tür ' + n,
        (n) => n,
        true,
      ),
      showTotal: true,
    },
    group(
      'Kısa',
      rows.slice(0, 5),
      (n) => 'Tank ' + n,
      (n) => n,
      false,
    ),
  ];
  try {
    render(React.createElement(Breakdown, { series }));
    assert.ok(screen.getByText('Tür 3'));
    assert.equal(within(screen.getByLabelText('Toplam')).getByText('28').textContent, '28');
    assert.equal(screen.queryByText('Tür 2'), null);
    assert.equal(screen.queryByRole('button', { name: 'Kısa: daha fazla' }), null);
    fireEvent.click(screen.getByRole('button', { name: 'Uzun: daha fazla' }));
    const drawer = within(screen.getByRole('dialog', { name: 'Uzun' }));
    assert.equal(drawer.getAllByText(/^Tür \d$/).length, 7);
    assert.ok(drawer.getByRole('button', { name: 'Kapat' }));
    assert.equal(within(drawer.getByLabelText('Toplam')).getByText('28').textContent, '28');
  } finally {
    cleanup();
    dom.window.close();
  }
});

test('stock analysis reveals grade counts, sale values and calculation basis with totals over all filtered species', () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.navigator = dom.window.navigator;
  global.HTMLElement = dom.window.HTMLElement;
  global.DocumentFragment = dom.window.DocumentFragment;
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const React = require('react');
  const { render, fireEvent, cleanup, within } = require('@testing-library/react');
  const { load } = require('./helpers/store.cjs')();
  const { stockSpeciesSeries } = load('src/utils/stockAnalysis.ts');
  const { formatTurkishCurrency } = load('src/utils/currency.ts');
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync('src/components/Workspace.tsx', 'utf8'), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
    },
  }).outputText;
  new Function('require', 'module', 'exports', code)(
    (name) => (name.startsWith('.') ? { formatTurkishCurrency } : require(name)),
    module,
    module.exports,
  );
  const { Breakdown } = module.exports;
  const rows = [
    { fishTypeName: 'Yunus', grade: 'Satış', quantity: 20, estimatedPrice: 20 },
    { fishTypeName: 'Yunus', grade: 'Satış', quantity: 20, estimatedPrice: 30 },
    { fishTypeName: 'Yunus', grade: 'Damızlık', quantity: 5, purpose: 'breeding', estimatedPrice: 1000 },
    { fishTypeName: 'Yunus', grade: 'Piç', quantity: 5 },
    { fishTypeName: 'Yunus', grade: 'Satış', quantity: 100, unknown: true, estimatedPrice: 1000 },
    ...Array.from({ length: 6 }, (_, i) => ({
      fishTypeName: 'Tür ' + i,
      grade: 'Satış',
      quantity: 1,
      estimatedPrice: 10,
    })),
  ];
  const series = stockSpeciesSeries('Türlere göre net adet', rows);
  assert.equal(series.stockDetails.get('Yunus').quantity, 50);
  assert.equal(series.stockDetails.get('Yunus').saleValue, 1000);
  assert.equal(series.stockDetails.get('Tür 5').saleValue, 10);
  assert.equal(
    stockSpeciesSeries('Tahmini', [
      { fishTypeName: 'Yunus', grade: 'Piç üstü', quantity: 3, estimatedPrice: 2 },
    ]).stockDetails.get('Yunus').grades[0].name,
    'Yavru',
  );
  const screen = within(dom.window.document.body);
  try {
    const { rerender } = render(React.createElement(Breakdown, { series: [series] }));
    assert.ok(within(screen.getByLabelText('Toplam satış değeri')).getByText('₺1.060,00'));
    const row = screen.getByRole('button', { name: 'Yunus boy grupları' });
    assert.match(row.textContent, /50 \/ ₺1\.000,00/);
    assert.equal(row.getAttribute('aria-expanded'), 'false');
    assert.equal(screen.queryByText('Yeni yavru'), null);
    fireEvent.click(row);
    assert.equal(row.getAttribute('aria-expanded'), 'true');
    assert.ok(screen.getByText('40 / ₺1.000,00'));
    assert.ok(screen.getByText('20 × ₺20,00 + 20 × ₺30,00'));
    assert.ok(screen.getByText('5 adet · Üretim, satış değeri dışında'));
    assert.ok(screen.getByText('5 adet · Fiyat tanımsız'));
    assert.ok(screen.getByText('Yeni yavru'));
    fireEvent.click(row);
    assert.equal(screen.queryByText('Yeni yavru'), null);
    fireEvent.click(screen.getByRole('button', { name: 'Türlere göre net adet: daha fazla' }));
    const drawer = within(screen.getByRole('dialog', { name: 'Türlere göre net adet' }));
    assert.ok(within(drawer.getByLabelText('Toplam satış değeri')).getByText('₺1.060,00'));
    const last = drawer.getByRole('button', { name: 'Tür 5 boy grupları' });
    fireEvent.click(last);
    assert.ok(drawer.getByText('1 × ₺10,00'));
    rerender(
      React.createElement(Breakdown, {
        series: [
          stockSpeciesSeries(
            'Türlere göre net adet',
            rows.filter((x) => x.fishTypeName === 'Yunus'),
          ),
        ],
      }),
    );
    assert.ok(within(drawer.getByLabelText('Toplam satış değeri')).getByText('₺1.000,00'));
    assert.equal(drawer.queryByRole('button', { name: 'Tür 5 boy grupları' }), null);
  } finally {
    cleanup();
    dom.window.close();
  }
});
