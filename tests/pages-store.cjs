const { test } = require('node:test');
const assert = require('node:assert/strict');
const { webcrypto } = require('node:crypto');
test('isolated Pages store persists timestamps, protects transaction atomicity, supports snapshots', async () => {
  const memory = new Map();
  globalThis.localStorage = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v) };
  if (!globalThis.crypto) globalThis.crypto = webcrypto;
  const m = await import('../src/preview/firestore.mjs');
  const db = {},
    col = m.collection(db, 'test');
  const date = m.Timestamp.fromDate(new Date('2026-12-25T09:00:00Z'));
  const r = await m.addDoc(col, { qty: 5, date });
  assert.equal((await m.getDoc(r)).data().date.toDate().toISOString(), '2026-12-25T09:00:00.000Z');
  await assert.rejects(
    m.runTransaction(db, async (tx) => {
      tx.update(r, { qty: 100 });
      throw Error('abort');
    }),
    /abort/,
  );
  assert.equal((await m.getDoc(r)).data().qty, 5);
  let seen;
  const stop = m.onSnapshot(r, (s) => {
    seen = s.data().qty;
  });
  await m.runTransaction(db, async (tx) => {
    const s = await tx.get(r);
    tx.update(r, { qty: s.data().qty - 2 });
  });
  assert.equal(seen, 3);
  assert.equal((await m.getDocs(m.query(col, m.where('qty', '==', 3)))).size, 1);
  stop();
  await m.deleteDoc(r);
  assert.equal((await m.getDoc(r)).exists(), false);
  assert.equal(memory.size, 1);
});

test('browser datastore cursor pagination matches equal-date ordering and period filtering', async () => {
  const memory = new Map();
  globalThis.localStorage = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v) };
  const m = await import('../src/preview/firestore.mjs');
  const db = {},
    col = m.collection(db, 'pages');
  for (const id of ['a', 'b', 'c', 'd'])
    await m.runTransaction(db, async (tx) => tx.set(m.doc(col, id), { date: '2026-12-01' }));
  await m.runTransaction(db, async (tx) => tx.set(m.doc(col, 'old'), { date: '2025-12-01' }));
  const first = await m.getDocs(
    m.query(col, m.where('date', '>=', '2026-01-01'), m.orderBy('date', 'desc'), m.limit(2)),
  );
  const second = await m.getDocs(
    m.query(
      col,
      m.where('date', '>=', '2026-01-01'),
      m.orderBy('date', 'desc'),
      m.startAfter(first.docs[1]),
      m.limit(2),
    ),
  );
  assert.deepEqual(
    [...first.docs, ...second.docs].map((d) => d.id),
    ['d', 'c', 'b', 'a'],
  );
});
