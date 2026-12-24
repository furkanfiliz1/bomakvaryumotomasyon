const { test } = require('node:test');
const assert = require('node:assert/strict');
const isolatedStore = require('./helpers/store.cjs');
function setup() {
  const { load, state } = isolatedStore();
  const { outstanding, monthlyCategory, monthlyExpenses } = load('src/utils/monthlyExpenses.ts');
  const service = load('src/services/expenseService.ts').expenseService;
  const month = load('src/utils/reportPeriod.ts').calendarMonth(new Date());
  const rent = {
    date: new Date(),
    amount: 13000,
    category: 'kira',
    paymentType: 'nakit',
    userName: 'Test',
    userId: 'u',
  };
  return { state, outstanding, monthlyCategory, monthlyExpenses, service, month, rent };
}
test('six reminders use Istanbul month independent of reports and never infer a payment from zero', () => {
  const { monthlyExpenses, outstanding } = setup();
  const entries = [
    { category: 'KİRA', amount: 13000, date: new Date('2026-12-31T21:00:00Z') },
    { category: 'yem', amount: 11, description: 'Artemia', monthKey: '2027-01' },
    { category: 'su', amount: 0, monthKey: '2027-01' },
  ];
  assert.equal(monthlyExpenses.find((x) => x.id === 'kira').amount, 13000);
  assert.equal(outstanding(entries, '2026-12').length, 6);
  assert.equal(
    outstanding(entries, '2027-01')
      .map((x) => x.id)
      .join(),
    'yem,doğalgaz,elektrik,su',
  );
  assert.equal(outstanding(entries, '2027-02').length, 6);
});
test('rent quick save is single, regular repeat entries remain possible, linked cash follows edits and deletion', async () => {
  const { state, service, rent, month, outstanding } = setup();
  const key = await service.addExpense(rent, 'kira');
  await assert.rejects(service.addExpense(rent, 'kira'), /kaydedilmiş/);
  const cash = 'cash_transactions/expense-' + key;
  assert.equal(state[cash].amount, 13000);
  assert.equal((await service.getAllExpenses()).length, 1);
  const current = async () => outstanding(await service.getAllExpenses(), month);
  assert.equal((await current()).length, 5);
  await service.updateExpense(key, { ...rent, amount: 12500, relatedPartyId: 'p1' });
  assert.equal(state[cash].amount, 12500);
  assert.equal((await service.getAllExpenses())[0].relatedPartyId, 'p1');
  await service.updateExpense(key, { ...rent, paymentType: 'kart' });
  assert.equal(state[cash], undefined);
  await service.deleteExpense(key);
  assert.equal((await current()).length, 6);
  const next = await service.addExpense(rent, 'kira');
  assert.notEqual(next, key);
  await service.addExpense({ ...rent, category: 'yem' }, 'yem');
  await service.addExpense({ ...rent, category: 'yem' });
  assert.equal((await current()).length, 4);
  await service.deleteExpense(next);
  assert.equal(state['cash_transactions/expense-' + next], undefined);
});
test('legacy entries suppress quick save, changing category reopens reminder without changing old cash', async () => {
  const { state, service, rent } = setup();
  state['expenses/old'] = { ...rent };
  state['cash_transactions/old'] = { amount: 13000 };
  await assert.rejects(service.addExpense(rent, 'kira'), /kaydedilmiş/);
  await service.updateExpense('old', { ...rent, category: 'elektrik' });
  await service.addExpense(rent, 'kira');
  assert.equal(state['cash_transactions/old'].amount, 13000);
  assert.equal(state['cash_transactions/expense-old'], undefined);
  await assert.rejects(service.addExpense({ ...rent, amount: -2 }, 'kira'));
  await assert.rejects(service.addExpense({ ...rent, category: 'su', date: new Date('2020-01-01') }, 'su'));
});
