const assert = require('node:assert/strict');
const ts = require('typescript'),
  vm = require('node:vm'),
  fs = require('node:fs'),
  path = require('node:path');
function isolatedStore() {
  const state = {
    'breedingPairs/p': { pairCode: '18', maleFishId: 'f', femaleFishId: 'f', isActive: true },
    'fishes/f': { name: 'Silver' },
    'tanks/t': { name: 'A', isActive: true },
    'tanks/u': { name: 'B', isActive: true },
    'tankStocks/s': { tankId: 't', fishTypeId: 'f', quantity: 40, unitCost: 0, estimated: false },
    'spawnEvents/old': { unknownLegacyField: 'leave alone' },
  };
  let next = 0;
  const snapshot = (p) => ({ ref: p, id: p.split('/')[1], exists: () => !!state[p], data: () => state[p] });
  const api = {
    query: (name, ...clauses) => ({ name, clauses }),
    where: (field, op, value) => ({ field, op, value }),
    orderBy: () => null,
    collection: (_, n) => n,
    doc: (a, b, c) => (c ? a + '/' + b + '/' + c : b ? a + '/' + b : a + '/' + ++next),
    Timestamp: { now: () => new Date(), fromDate: (d) => d },
    getDoc: async (p) => snapshot(p),
    getDocs: async (request) => {
      const name = typeof request === 'string' ? request : request.name;
      const clauses = typeof request === 'string' ? [] : request.clauses;
      const docs = Object.keys(state)
        .filter((p) => p.startsWith(name + '/'))
        .filter((p) => clauses.every((c) => !c || (c.op === '==' && state[p][c.field] === c.value)))
        .map(snapshot);
      return { docs, forEach: (fn) => docs.forEach(fn) };
    },
    runTransaction: async (_, fn) => {
      let writes = [],
        writing = false;
      const result = await fn({
        get: async (p) => {
          assert.equal(writing, false, 'All reads must precede writes');
          return snapshot(p);
        },
        set: (p, v) => {
          writing = true;
          writes.push(() => (state[p] = v));
        },
        update: (p, v) => {
          writing = true;
          writes.push(() => (state[p] = { ...state[p], ...v }));
        },
        delete: (p) => {
          writing = true;
          writes.push(() => delete state[p]);
        },
      });
      writes.forEach((w) => w());
      return result;
    },
  };
  // Config db uses an empty string so paths in the mock stay collection/id.
  const cache = {};
  function load(file) {
    file = path.resolve(file);
    if (cache[file]) return cache[file];
    const exports = {};
    cache[file] = exports;
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText;
    const req = (n) =>
      n === 'firebase/firestore'
        ? api
        : n.includes('config/firebase')
          ? { db: '' }
          : load(path.resolve(path.dirname(file), n) + '.ts');
    vm.runInNewContext(code, { exports, require: req, console, Date, Intl, TextEncoder, structuredClone });
    return exports;
  }
  // Normalize Firestore doc overloads.
  api.doc = (a, b, c) => {
    if (c) return b + '/' + c;
    if (b) return a + '/' + b;
    const id = String(++next);
    return { id, toString: () => a + '/' + id };
  };
  return { load, state };
}
module.exports = isolatedStore;
