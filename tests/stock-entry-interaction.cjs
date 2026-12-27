const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { JSDOM } = require('jsdom');
const store = require('./helpers/store.cjs');

test('multi-entry form preserves separate group fields when collapsing cards and submits one batch', async () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.navigator = dom.window.navigator;
  global.HTMLElement = dom.window.HTMLElement;
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const React = require('react');
  const { render, fireEvent, cleanup, waitFor } = require('@testing-library/react');
  const { load } = store();
  let counter = 0;
  const submitted = [];
  const done = [];
  const h = React.createElement;
  const box = ({ children }) => h('div', null, children);
  const button = ({ children, onClick, disabled, type, 'aria-label': label }) =>
    h('button', { onClick, disabled, type: type || 'button', 'aria-label': label }, children);
  const search = ({ label, options, value, onChange, disabled }) =>
    h(
      'label',
      null,
      label,
      h(
        'select',
        { value, disabled, onChange: (e) => onChange(e.target.value) },
        h('option', { value: '' }, 'Seç'),
        ...options.map((x) => h('option', { key: x.id, value: x.id }, x.name)),
      ),
    );
  const file = path.resolve('src/pages/Tanks/layout/StockEntryDialog.tsx');
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const mod = { exports: {} };
  const req = (name) => {
    if (name === '@mui/material')
      return {
        Dialog: box,
        DialogTitle: box,
        DialogContent: box,
        DialogActions: box,
        Alert: box,
        Button: button,
        IconButton: button,
      };
    if (name === '@mui/icons-material')
      return { Add: () => null, DeleteOutline: () => null, ExpandMore: () => null, ExpandLess: () => null };
    if (name.endsWith('/SearchSelect')) return { default: search };
    if (name === './TankRiskPanel') return { TankRiskPanel: () => null };
    if (name.endsWith('/layoutService')) return { newId: () => 'id-' + ++counter };
    if (name.endsWith('/stockMovementService'))
      return {
        receiveMany: async (...args) => {
          submitted.push(args);
        },
      };
    if (name.startsWith('.')) return load(path.resolve(path.dirname(file), name) + '.ts');
    return require(name);
  };
  new Function('require', 'module', 'exports', code)(req, mod, mod.exports);
  const target = { id: 't', name: 'O1', code: 'O1', isActive: true };
  const props = {
    task: { kind: 'add', target, slot: 'main', width: 140 },
    tanks: [target],
    fishes: [
      { id: 'f', name: 'Silver', categoryId: 'm', categoryName: 'Melek', gradePrices: { Satış: 25 } },
      { id: 'g', name: 'Marble', categoryId: 'm', categoryName: 'Melek' },
    ],
    stocks: [],
    occupancy: [],
    geometry: [],
    close() {},
    done: (...args) => done.push(args),
    author: 'test',
  };
  const ui = render(h(mod.exports.StockEntryDialog, props));
  try {
    fireEvent.change(ui.getByLabelText('Balık kategorisi'), { target: { value: 'm' } });
    fireEvent.change(ui.getByLabelText('Balık türü'), { target: { value: 'f' } });
    fireEvent.change(ui.getByLabelText('Eklenecek adet'), { target: { value: '25' } });
    assert.equal(ui.getByLabelText('Tahmini fiyat · TL').value, '25');
    fireEvent.click(ui.getByRole('button', { name: 'Balık grubu ekle' }));
    assert.equal(ui.getByLabelText('Balık kategorisi').value, 'm');
    fireEvent.change(ui.getByLabelText('Balık türü'), { target: { value: 'g' } });
    fireEvent.change(ui.getByLabelText('Giriş şekli'), { target: { value: 'colony' } });
    fireEvent.change(ui.getByLabelText('Eklenecek adet'), { target: { value: '12' } });
    fireEvent.click(ui.getByRole('button', { name: 'Tümünü kaydet' }));
    await waitFor(() => assert.equal(done.length, 1));
    assert.equal(submitted.length, 1);
    assert.equal(submitted[0][0].length, 2);
    assert.equal(submitted[0][0][0].input.quantity, 25);
    assert.equal(submitted[0][0][0].input.estimatedPrice, 25);
    assert.equal(submitted[0][0][1].input.quantity, 12);
    assert.equal(submitted[0][0][1].input.colony, true);
    assert.equal(submitted[0][0][1].input.fishTypeId, 'g');
    assert.equal(submitted[0][0][0].input.tankId, 't');
  } finally {
    cleanup();
    dom.window.close();
  }
});
