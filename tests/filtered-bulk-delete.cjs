const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const { JSDOM } = require('jsdom');
const store = require('./helpers/store.cjs');

test('select all submits only filtered deletable pairs, including other pages, and never protected rows', () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.HTMLElement = dom.window.HTMLElement;
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const { createElement: h } = require('react');
  const { render, fireEvent, cleanup } = require('@testing-library/react');
  const { load } = store();
  const { matchesPairTank } = load('src/utils/breeding.ts');
  const box =
    (tag) =>
    ({ children }) =>
      h(tag, null, children);
  const button = ({ children, onClick, disabled }) => h('button', { onClick, disabled }, children);
  const checkbox = ({ inputProps, checked, onChange, disabled }) =>
    h('input', { type: 'checkbox', checked, onChange, disabled, ...inputProps });
  const mui = {
    Button: button,
    IconButton: button,
    Checkbox: checkbox,
    Table: box('table'),
    TableContainer: box('div'),
    TableBody: box('tbody'),
    TableHead: box('thead'),
    TableRow: box('tr'),
    TableCell: box('td'),
    TableSortLabel: button,
    TablePagination: () => null,
  };
  const code = ts.transpileModule(fs.readFileSync('src/components/shared/RecordTable.tsx', 'utf8'), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', code)(
    (name) => {
      if (name === '@mui/material') return mui;
      if (name.startsWith('@mui/icons-material/')) return { default: () => null };
      return require(name);
    },
    mod,
    mod.exports,
  );
  const pairs = Array.from({ length: 30 }, (_, index) => ({
    id: 'old-' + index,
    pairCode: String(index),
    tankId: null,
  }));
  pairs.push({ id: 'assigned', pairCode: 'assigned', tankId: 't' });
  pairs.push({ id: 'protected', pairCode: 'protected', tankId: null });
  const filtered = pairs.filter((row) => matchesPairTank(row, 'unassigned'));
  const calls = [];
  const props = {
    rows: filtered,
    columns: [['Çift', (p) => p.pairCode]],
    bulk: {
      remove: (rows) => calls.push(rows.map((r) => r.id)),
      reason: (row) => (row.id === 'protected' ? 'Yumurta kaydı var' : undefined),
    },
  };
  try {
    const ui = render(h(mod.exports.RecordTable, props));
    fireEvent.click(ui.getAllByRole('checkbox', { name: 'Tümünü seç' })[0]);
    assert.ok(ui.getByText('30 seçili'));
    fireEvent.click(ui.getByRole('button', { name: 'Seçilenleri sil' }));
    assert.equal(calls[0].length, 30);
    assert.ok(calls[0].includes('old-29')); // not limited to the first table page
    assert.ok(!calls[0].includes('assigned'));
    assert.ok(!calls[0].includes('protected'));
    ui.rerender(
      h(mod.exports.RecordTable, { ...props, rows: pairs.filter((row) => matchesPairTank(row, 'assigned')) }),
    );
    assert.equal(ui.getByRole('button', { name: 'Seçilenleri sil' }).disabled, true);
    assert.equal(calls.length, 1);
  } finally {
    cleanup();
    dom.window.close();
  }
});

test('legacy fry list filters by actual pair ID, tank, period and search, without including new records', () => {
  const { load } = store();
  const { legacyFryRows } = load('src/utils/breeding.ts');
  const pairs = [
    { id: 'old', pairCode: 'D1', maleFishName: 'Silver' },
    { id: 'new', pairCode: 'D1', tankId: 't', maleFishName: 'Silver' },
  ];
  const events = [
    { id: 'a', pairId: 'old', date: '2025-12-20', quantity: 12 },
    { id: 'b', pairId: 'new', date: '2025-12-21' },
    { id: 'c', pairId: 'old', schemaVersion: 1, eggCollectedOn: '2026-12-27' },
    { id: 'd', pairId: 'old' },
    { id: 'e', pairId: 'missing', date: '2025-12-22' },
  ];
  const rows = (query, period, tank) => Array.from(legacyFryRows(events, pairs, query, period, tank), (r) => r.id);
  assert.deepEqual(rows('', '', ''), ['e', 'b', 'a', 'd']);
  assert.deepEqual(rows('D1', '2025-12', 'unassigned'), ['a']);
  assert.deepEqual(rows('Silver', '', 'unassigned'), ['a', 'd']);
  assert.deepEqual(rows('D1', '2025-12', 'assigned'), ['b']);
  assert.equal(legacyFryRows(events, pairs).find((r) => r.id === 'd').day, '');
});
