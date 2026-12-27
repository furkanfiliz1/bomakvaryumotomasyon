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
    tanks: [target, { id: 't2', name: 'O2', code: 'O2', isActive: true }],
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
    fireEvent.click(ui.getByRole('button', { name: 'Melek' }));
    fireEvent.click(ui.getByRole('button', { name: 'Silver' }));
    fireEvent.change(ui.getByLabelText('Eklenecek adet'), { target: { value: '25' } });
    assert.equal(ui.getByLabelText('Tahmini fiyat · TL').value, '25');
    const gradeGroup = ui.getByRole('group', { name: 'Boy grubu' });
    const { within } = require('@testing-library/react');
    assert.equal(within(gradeGroup).getAllByRole('button').length, 10);
    assert.ok(within(gradeGroup).getByRole('button', { name: 'Yeni yavru', exact: true }));
    assert.ok(within(gradeGroup).getByRole('button', { name: 'Yavru', exact: true }));
    assert.ok(within(gradeGroup).getByRole('button', { name: 'Sırtlanmış', exact: true }));
    fireEvent.click(within(gradeGroup).getByRole('button', { name: 'Satış altı', exact: true }));
    assert.equal(within(gradeGroup).getAllByRole('button').length, 10);
    assert.equal(
      within(gradeGroup).getByRole('button', { name: 'Satış altı', exact: true }).getAttribute('aria-pressed'),
      'true',
    );
    fireEvent.click(within(gradeGroup).getByRole('button', { name: 'Satış', exact: true }));
    fireEvent.click(ui.getByRole('button', { name: '+50' }));
    assert.equal(ui.getByLabelText('Eklenecek adet').value, '75');
    fireEvent.click(ui.getByRole('button', { name: 'Bir azalt' }));
    assert.equal(ui.getByLabelText('Eklenecek adet').value, '74');
    fireEvent.change(ui.getByLabelText('Eklenecek adet'), { target: { value: '25' } });
    fireEvent.click(ui.getByRole('button', { name: 'Tahmini · Satış · Kendi üretim' }));
    fireEvent.click(ui.getByRole('button', { name: 'Net' }));
    assert.equal(ui.getByRole('button', { name: 'Net' }).getAttribute('aria-pressed'), 'true');
    fireEvent.click(ui.getByRole('button', { name: 'Net · Satış · Kendi üretim' }));
    fireEvent.click(ui.getByRole('button', { name: 'Balık grubu ekle' }));
    assert.equal(ui.getByRole('button', { name: 'Balık kategorisi Melek' }).getAttribute('aria-expanded'), 'false');
    fireEvent.click(ui.getByRole('button', { name: 'Marble' }));
    fireEvent.click(ui.getByRole('button', { name: 'Koloni' }));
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
    assert.equal(submitted[0][0][0].input.estimated, false);
    ui.unmount();
    const nextUi = render(h(mod.exports.StockEntryDialog, props));
    fireEvent.click(nextUi.getByRole('button', { name: 'Melek' }));
    fireEvent.click(nextUi.getByRole('button', { name: 'Silver' }));
    fireEvent.click(nextUi.getByRole('button', { name: '+100' }));
    fireEvent.click(nextUi.getByRole('button', { name: 'Kaydet ve sonraki tanka geç' }));
    await waitFor(() => assert.equal(nextUi.getByLabelText('Hedef akvaryum').value, 't2|main'));
    assert.equal(nextUi.getByLabelText('Eklenecek adet').value, '');
    assert.equal(nextUi.getByRole('button', { name: 'Balık türü Silver' }).getAttribute('aria-expanded'), 'false');
    fireEvent.change(nextUi.getByLabelText('Eklenecek adet'), { target: { value: '7' } });
    fireEvent.click(nextUi.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => assert.equal(done.length, 2));
    assert.equal(submitted[1][0][0].input.quantity, 100);
    assert.equal(submitted[2][0][0].input.quantity, 7);
    assert.equal(submitted[2][0][0].input.tankId, 't2');
    assert.notEqual(submitted[1][1], submitted[2][1]);
    nextUi.unmount();
    const trialUi = render(h(mod.exports.StockEntryDialog, props));
    fireEvent.click(trialUi.getByRole('button', { name: 'Çift' }));
    fireEvent.click(trialUi.getByRole('button', { name: 'Melek' }));
    fireEvent.click(trialUi.getByRole('button', { name: 'Silver' }));
    fireEvent.click(trialUi.getByRole('button', { name: 'Deneme çifti · 40 gün' }));
    fireEvent.change(trialUi.getByLabelText('Deneme başlangıcı'), { target: { value: '2025-01-01' } });
    fireEvent.click(trialUi.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => assert.equal(done.length, 3));
    assert.equal(submitted[3][2].trialStartedOn, '2025-01-01');
    assert.equal(submitted[3][2].maleFishId, 'f');
    assert.equal(submitted[3][2].femaleFishId, 'f');
    trialUi.unmount();
    const source = {
      id: 'original',
      tankId: 't',
      sectionId: 'main',
      fishTypeId: 'f',
      grade: 'Piç',
      quantity: 150,
      estimated: true,
      estimatedPrice: 7.5,
      origin: 'own',
      purpose: 'sale',
      frySourceIds: ['history'],
    };
    const copyUi = render(
      h(mod.exports.StockEntryDialog, { ...props, task: { ...props.task, source }, stocks: [source] }),
    );
    assert.equal(copyUi.getByLabelText('Hedef akvaryum').value, '');
    assert.equal(copyUi.getByRole('button', { name: 'Kaydet' }).disabled, true);
    assert.equal(copyUi.getByLabelText('Hedef akvaryum').querySelector('option[value="t|main"]'), null);
    assert.equal(copyUi.getByLabelText('Eklenecek adet').value, '150');
    assert.equal(copyUi.getByLabelText('Tahmini fiyat · TL').value, '7.5');
    assert.equal(
      within(copyUi.getByRole('group', { name: 'Boy grubu' }))
        .getByRole('button', { name: 'Yeni yavru' })
        .getAttribute('aria-pressed'),
      'true',
    );
    fireEvent.change(copyUi.getByLabelText('Hedef akvaryum'), { target: { value: 't2|main' } });
    fireEvent.click(copyUi.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => assert.equal(done.length, 4));
    const copied = submitted[4][0][0].input;
    assert.equal(copied.tankId, 't2');
    assert.equal(copied.quantity, 150);
    assert.equal(copied.grade, 'Piç');
    assert.equal(copied.estimatedPrice, 7.5);
    assert.equal(copied.estimated, true);
    assert.equal(copied.frySourceIds, undefined);
    assert.equal(copied.id, undefined);
    assert.equal(source.quantity, 150);
    assert.notEqual(submitted[4][1], submitted[3][1]);
  } finally {
    cleanup();
    dom.window.close();
  }
});
