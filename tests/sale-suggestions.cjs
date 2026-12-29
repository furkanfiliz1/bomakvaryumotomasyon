const { test } = require('node:test');
const assert = require('node:assert/strict');
const store = require('./helpers/store.cjs');
test('sale suggestions select individual sale grade groups with remaining stock and keep explicit zero prices', () => {
  const { load } = store();
  const { saleSuggestions, suggestedSalePrice } = load('src/utils/saleSuggestions.ts');
  const base = { tankId: 't', fishTypeId: 'f', grade: 'Satış', quantity: 50, inventoryId: 'i' };
  const stocks = [
    { ...base, id: 'sale' },
    { ...base, id: 'small', grade: 'Satış altı' },
    { ...base, id: 'unknown', unknown: true },
    { ...base, id: 'archived', inventoryId: 'old' },
    { ...base, id: 'empty', quantity: 0 },
    { ...base, id: 'approx', estimated: true },
    { ...base, id: 'breeders', purpose: 'breeding' },
  ];
  const suggestions = saleSuggestions(
    stocks,
    [{ id: 't', inventoryId: 'i', isActive: true }],
    [{ stockId: 'sale', quantity: 10, gift: 2 }],
  );
  assert.equal(suggestions.length, 2);
  assert.equal(suggestions.find((s) => s.id === 'sale').available, 38);
  assert.equal(suggestions.find((s) => s.id === 'approx').estimated, true);
  assert.equal(suggestedSalePrice({ estimatedPrice: 0 }, { unitPrice: 25 }), 0);
  assert.equal(suggestedSalePrice({}, { unitPrice: 25 }), 25);
});
