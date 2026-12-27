const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const { JSDOM } = require('jsdom');

test('sale row total updates before cart insertion, excludes gifts and handles cleared fields', () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.navigator = dom.window.navigator;
  global.HTMLElement = dom.window.HTMLElement;
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const React = require('react');
  const { render, cleanup } = require('@testing-library/react');
  const { load } = require('./helpers/store.cjs')();
  const mod = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync('src/pages/Sales/SaleLineTotal.tsx', 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS },
  }).outputText;
  new Function('require', 'module', 'exports', code)(
    (name) => (name.startsWith('../../utils/') ? load('src/utils/' + name.split('/').pop() + '.ts') : require(name)),
    mod,
    mod.exports,
  );
  const row = (quantity, gift, unitPrice) =>
    React.createElement(mod.exports.SaleLineTotal, { quantity, gift, unitPrice });
  try {
    const ui = render(row(1, 0, 25));
    assert.ok(ui.getByText('₺25,00'));
    ui.rerender(row(10, 0, 25));
    assert.ok(ui.getByText('₺250,00'));
    ui.rerender(row(10, 2, 25));
    assert.ok(ui.getByText('₺250,00'));
    assert.ok(ui.getByText('Satır toplamı (hediye hariç)'));
    ui.rerender(row(10, 2, 17.5));
    assert.ok(ui.getByText('₺175,00'));
    ui.rerender(row(0, 2, 17.5));
    assert.ok(ui.getByText('₺0,00'));
    ui.rerender(row(10, 0, 0));
    assert.ok(ui.getByText('₺0,00'));
  } finally {
    cleanup();
    dom.window.close();
  }
});
