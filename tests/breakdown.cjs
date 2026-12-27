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
