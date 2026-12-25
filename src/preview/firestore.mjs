// Browser-only test datastore. The Pages build aliases Firebase's Firestore API to this
// module, so the existing service/transaction code runs without connecting to a server.
const KEY = 'bom-aquarium-pages-test-v1';
const listeners = new Set();
let queue = Promise.resolve();

export class Timestamp {
  constructor(seconds, nanoseconds = 0) {
    this.seconds = seconds;
    this.nanoseconds = nanoseconds;
  }
  static now() {
    return Timestamp.fromDate(new Date());
  }
  static fromDate(d) {
    return Timestamp.fromMillis(d.getTime());
  }
  static fromMillis(ms) {
    const seconds = Math.floor(ms / 1000);
    return new Timestamp(seconds, Math.round((ms - seconds * 1000) * 1e6));
  }
  toMillis() {
    return this.seconds * 1000 + this.nanoseconds / 1e6;
  }
  toDate() {
    return new Date(this.toMillis());
  }
  valueOf() {
    return this.toMillis();
  }
  isEqual(other) {
    return this.seconds === other.seconds && this.nanoseconds === other.nanoseconds;
  }
}

function encode(value) {
  return JSON.stringify(value, function (key, v) {
    const raw = this[key];
    if (raw instanceof Timestamp) return { __bomTimestamp: [raw.seconds, raw.nanoseconds] };
    if (raw instanceof Date) {
      const t = Timestamp.fromDate(raw);
      return { __bomTimestamp: [t.seconds, t.nanoseconds] };
    }
    return v;
  });
}
function decode(value) {
  return JSON.parse(value, (_, v) => (v && Array.isArray(v.__bomTimestamp) ? new Timestamp(...v.__bomTimestamp) : v));
}
const clone = (v) => (v === undefined ? undefined : decode(encode(v)));
const read = () => decode(localStorage.getItem(KEY) || '{}');
const notify = () => listeners.forEach((fn) => queueMicrotask(fn));
if (typeof window !== 'undefined')
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) notify();
  });

export const collection = (_, name) => ({ kind: 'collection', name });
export const doc = (ref, name, id) =>
  ref?.kind === 'collection'
    ? { kind: 'document', name: ref.name, id: name || crypto.randomUUID() }
    : { kind: 'document', name, id: id || crypto.randomUUID() };
export const where = (key, op, value) => ({ kind: 'where', key, op, value });
export const orderBy = (key, dir = 'asc') => ({ kind: 'order', key, dir });
export const limit = (count) => ({ kind: 'limit', count });
export const startAfter = (snapshot) => ({ kind: 'cursor', snapshot });
export const query = (ref, ...constraints) => ({ ...ref, constraints });
const field = (row, key) => key.split('.').reduce((o, k) => o?.[k], row);
const scalar = (v) => (v instanceof Timestamp ? v.toMillis() : v);
function matches(row, c) {
  const a = scalar(field(row, c.key)),
    b = scalar(c.value);
  switch (c.op) {
    case '==':
      return a === b;
    case '!=':
      return a !== undefined && a !== b;
    case '<':
      return a < b;
    case '<=':
      return a <= b;
    case '>':
      return a > b;
    case '>=':
      return a >= b;
    case 'in':
      return b.includes(a);
    case 'array-contains':
      return Array.isArray(a) && a.includes(b);
    default:
      throw new Error('Test veritabanında desteklenmeyen sorgu: ' + c.op);
  }
}
function snapshot(state, ref) {
  const value = state[ref.name]?.[ref.id];
  return { id: ref.id, ref, exists: () => value !== undefined, data: () => clone(value) };
}
function list(state, ref) {
  let rows = Object.keys(state[ref.name] || {}).map((id) => snapshot(state, doc(ref, id)));
  const constraints = ref.constraints || [];
  for (const c of constraints.filter((v) => v.kind === 'where')) rows = rows.filter((r) => matches(r.data(), c));
  const orders = constraints.filter((v) => v.kind === 'order');
  rows = rows.filter((r) => orders.every((c) => field(r.data(), c.key) !== undefined));
  const compare = (a, b) => {
    for (const c of orders) {
      const x = scalar(field(a.data(), c.key)),
        y = scalar(field(b.data(), c.key));
      const comparison = x < y ? -1 : x > y ? 1 : 0;
      if (comparison) return comparison * (c.dir === 'desc' ? -1 : 1);
    }
    return a.id.localeCompare(b.id) * (orders[orders.length - 1]?.dir === 'desc' ? -1 : 1);
  };
  rows.sort(compare);
  const cursor = constraints.find((v) => v.kind === 'cursor');
  if (cursor) rows = rows.filter((r) => compare(r, cursor.snapshot) > 0);
  const maximum = constraints.find((v) => v.kind === 'limit');
  if (maximum) rows = rows.slice(0, maximum.count);
  return { docs: rows, empty: !rows.length, size: rows.length, forEach: (fn) => rows.forEach(fn) };
}
export const getDoc = async (ref) => snapshot(read(), ref);
export const getDocs = async (ref) => list(read(), ref);
export function onSnapshot(ref, next, fail = console.error) {
  let active = true;
  const deliver = () => {
    if (!active) return;
    try {
      next(ref.kind === 'document' ? snapshot(read(), ref) : list(read(), ref));
    } catch (e) {
      fail(e);
    }
  };
  listeners.add(deliver);
  queueMicrotask(deliver);
  return () => {
    active = false;
    listeners.delete(deliver);
  };
}
function transaction(fn) {
  const work = async () => {
    const original = localStorage.getItem(KEY);
    const state = decode(original || '{}');
    let writing = false;
    const changes = [];
    const tx = {
      get: async (ref) => {
        if (writing) throw new Error('Transaction: okumalar yazmadan önce yapılmalı.');
        return snapshot(state, ref);
      },
      set(ref, value, opts) {
        writing = true;
        changes.push({ type: opts?.merge ? 'merge' : 'set', ref, value: clone(value) });
        return tx;
      },
      update(ref, value) {
        writing = true;
        changes.push({ type: 'update', ref, value: clone(value) });
        return tx;
      },
      delete(ref) {
        writing = true;
        changes.push({ type: 'delete', ref });
        return tx;
      },
    };
    const result = await fn(tx);
    if (!changes.length) return result;
    for (const { type, ref, value } of changes) {
      const rows = (state[ref.name] ??= {});
      if (type === 'delete') delete rows[ref.id];
      else if (type === 'set') rows[ref.id] = value;
      else {
        if (type === 'update' && !Object.hasOwn(rows, ref.id)) throw new Error('Kayıt bulunamadı.');
        rows[ref.id] = { ...rows[ref.id], ...value };
      }
    }
    if (localStorage.getItem(KEY) !== original) throw new Error('Başka sekmede veri değişti; tekrar deneyin.');
    localStorage.setItem(KEY, encode(state));
    notify();
    return result;
  };
  const run = () => (globalThis.navigator?.locks ? navigator.locks.request(KEY, work) : work());
  const pending = queue.then(run);
  queue = pending.catch(() => {});
  return pending;
}
export const runTransaction = (_, fn) => transaction(fn);
export const addDoc = async (ref, value) => {
  const r = doc(ref);
  await transaction((tx) => {
    tx.set(r, value);
  });
  return r;
};
export const updateDoc = (ref, value) =>
  transaction((tx) => {
    tx.update(ref, value);
  });
export const deleteDoc = (ref) =>
  transaction((tx) => {
    tx.delete(ref);
  });
