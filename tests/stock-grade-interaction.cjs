const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { JSDOM } = require('jsdom');
const store = require('./helpers/store.cjs');

test('single group grade change and transfer share visible grade choices and submit only the chosen quantity', async () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/' });
  Object.assign(global, {
    window: dom.window,
    document: dom.window.document,
    HTMLElement: dom.window.HTMLElement,
    FormData: dom.window.FormData,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const React = require('react');
  const { render, fireEvent, cleanup, waitFor, within } = require('@testing-library/react');
  const { load } = store();
  const h = React.createElement;
  const box = ({ children }) => h('div', null, children);
  const button = ({ children, onClick, disabled, type }) =>
    h('button', { onClick, disabled, type: type || 'button' }, children);
  const search = ({ label, options, value, onChange }) =>
    h(
      'select',
      { 'aria-label': label, value, onChange: (e) => onChange(e.target.value) },
      ...options.map((x) => h('option', { key: x.id, value: x.id }, x.name)),
    );
  const submitted = [];
  const done = [];
  let next = 0;
  const file = path.resolve('src/pages/Tanks/layout/StockDialog.tsx');
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const mod = { exports: {} };
  const req = (name) => {
    if (name === '@mui/material')
      return { Dialog: box, DialogTitle: box, DialogContent: box, DialogActions: box, Alert: box, Button: button };
    if (name.endsWith('/SearchSelect')) return { default: search };
    if (name === './ColonyPairDialog') return { ColonyPairDialog: () => null };
    if (name.endsWith('/VisualTarget')) return { VisualTarget: () => null };
    if (name === './TankRiskPanel' || name === './StockEntryDialog')
      return { TankRiskPanel: () => null, StockEntryDialog: () => null };
    if (name.endsWith('/layoutService')) return { newId: () => 'id-' + ++next };
    if (name.endsWith('/stockMovementService')) return { distribute: async (...args) => submitted.push(args) };
    if (name.startsWith('.')) return load(path.resolve(path.dirname(file), name) + '.ts');
    return require(name);
  };
  new Function('require', 'module', 'exports', code)(req, mod, mod.exports);
  const target = { id: 't', name: 'FF17', isActive: true };
  const other = { id: 'u', name: 'FF18', isActive: true };
  const source = {
    id: 's',
    tankId: 't',
    tankName: 'FF17',
    sectionId: 'main',
    fishTypeId: 'f',
    fishTypeName: 'Silver',
    quantity: 150,
    grade: 'Piç üstü',
    estimated: true,
  };
  const props = {
    task: { kind: 'regrade', target, source, slot: 'main', width: 140 },
    tanks: [target, other],
    stocks: [source],
    geometry: [],
    occupancy: [],
    fishes: [],
    author: 'test',
    close() {},
    done: (...args) => done.push(args),
  };
  try {
    const ui = render(h(mod.exports.StockDialog, props));
    const group = within(ui.getByRole('group', { name: 'Yeni boy grubu' }));
    assert.equal(group.getAllByRole('button').length, 10);
    assert.equal(group.getByRole('button', { name: 'Yavru', exact: true }).getAttribute('aria-pressed'), 'true');
    assert.equal(ui.getByRole('button', { name: 'Kaydet' }).disabled, true);
    assert.equal(ui.getByLabelText('Boyu değişecek adet').value, '150');
    fireEvent.click(group.getByRole('button', { name: 'Sırtlanmış' }));
    fireEvent.change(ui.getByLabelText('Boyu değişecek adet'), { target: { value: '100' } });
    fireEvent.click(ui.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => assert.equal(done.length, 1));
    assert.equal(submitted[0][1][0].tankId, 't');
    assert.equal(submitted[0][1][0].grade, 'Sırtlanmış');
    assert.equal(submitted[0][1][0].quantity, 100);
    assert.equal(submitted[0][1][0].estimated, true);
    ui.unmount();
    const move = render(h(mod.exports.StockDialog, { ...props, task: { ...props.task, kind: 'move' } }));
    fireEvent.change(move.getByLabelText('Hedef tank ve bölüm'), { target: { value: 'u|main' } });
    fireEvent.click(
      within(move.getByRole('group', { name: 'Yeni boy grubu' })).getByRole('button', { name: 'Sırtlanmış' }),
    );
    fireEvent.change(move.getByLabelText('Taşınacak adet'), { target: { value: '40' } });
    fireEvent.click(move.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => assert.equal(done.length, 2));
    assert.equal(submitted[1][1][0].tankId, 'u');
    assert.equal(submitted[1][1][0].grade, 'Sırtlanmış');
    assert.equal(submitted[1][1][0].quantity, 40);
  } finally {
    cleanup();
    dom.window.close();
  }
});
