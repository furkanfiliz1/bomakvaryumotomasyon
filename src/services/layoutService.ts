import { collection, doc, getDoc, runTransaction, Timestamp, Transaction } from 'firebase/firestore';
import { db } from '../config/firebase';
import type { Draft, Plan, Published } from '../types/layout';
import type { Tank } from '../types/tank';
import { initialPartitions, divide, DividerAction, partitions, resolveSection } from '../utils/partitions';
import { validatePlan, checkRackCapacity } from '../utils/layout';

export const newId = () => doc(collection(db, 'tanks')).id;
export const currentRef = () => doc(db, 'aquariumLayouts', 'current');
const draftRef = (author: string) => doc(db, 'aquariumDrafts', 'user-' + encodeURIComponent(author));
export async function getLayout() {
  return (await getDoc(currentRef())).data() as Published | undefined;
}
export async function getDraft(author: string) {
  return (await getDoc(draftRef(author))).data() as Draft | undefined;
}
export function requireActive(t: Tank | undefined, inventoryId?: string, slot?: string) {
  if (!t || t.isActive === false || t.inventoryId !== inventoryId)
    throw Error('Güncel envanterden aktif bir akvaryum seçin.');
  if (slot !== undefined && !resolveSection(t, slot)) throw Error('Bölme bulunamadı. Tekrar seçin.');
}
export async function activeTank(tx: Transaction, id: string, slot?: string) {
  const t = (await tx.get(doc(db, 'tanks', id))).data() as Tank | undefined;
  const inventory = (await tx.get(currentRef())).data()?.inventoryId;
  requireActive(t, inventory, slot);
  return t!;
}
export function saveDraft(author: string, draft: Draft) {
  validatePlan(draft.plan);
  return runTransaction(db, async (tx) => {
    const ref = draftRef(author),
      old = (await tx.get(ref)).data(),
      active = (await tx.get(currentRef())).data();
    if ((old?.version || 0) !== draft.version || (active?.revision || 0) !== draft.base)
      throw Error('Plan başka bir ekranda değişti. Taslağı dışa aktarın ve güncel planı açın.');
    const version = draft.version + 1;
    tx.set(ref, { ...draft, version, updatedAt: Timestamp.now() });
    return version;
  });
}
export const testInventoryEnabled =
  (typeof db === 'object' && 'localPreview' in db && db.localPreview === true) ||
  db.app?.options.projectId === 'bomakvaryum-test';

export async function publishPlan(
  plan: Plan,
  base: number,
  author: string,
  operationId: string,
  draftVersion: number,
  freshInventory = false,
) {
  if (freshInventory && !testInventoryEnabled) throw Error('Yalnız test envanteri yenilenebilir.');
  validatePlan(plan);
  plan.racks.forEach((r) => checkRackCapacity(plan, r));
  if (!plan.floors.length || !plan.tanks.length) throw Error('Uygulamak için en az bir akvaryum gerekli.');
  const ref = currentRef(),
    receipt = doc(db, 'aquariumLayoutVersions', operationId);
  return runTransaction(db, async (tx) => {
    const live = (await tx.get(ref)).data() as Published | undefined;
    if ((await tx.get(receipt)).exists()) {
      if (live?.operationId === operationId) return live;
      throw Error('Plan zaten uygulanmış. Güncel sürümü açın.');
    }
    if ((live?.revision || 0) !== base)
      throw Error('Plan değişti. Yerel çiziminizi dışa aktarın ve güncel planı açın.');
    const draft = (await tx.get(draftRef(author))).data();
    if ((draft?.version || 0) !== draftVersion)
      throw Error('Diğer ekranda yeni taslak var. Önce taslağı kontrol edin.');
    const inventoryId = freshInventory ? operationId : live?.inventoryId || operationId;
    const previousPlan = freshInventory ? undefined : live?.plan;
    const known = new Map(previousPlan?.tanks.map((t) => [t.id, t.code]));
    for (const [k, n] of Object.entries(previousPlan?.counters || {}))
      if ((plan.counters[k] || 0) < n) throw Error('Tank numarası geriye alınamaz.');
    for (const t of plan.tanks)
      if (known.has(t.id) && known.get(t.id) !== t.code) throw Error('Onaylı tankın kodu değiştirilemez.');
    const added = plan.tanks.filter((t) => !known.has(t.id));
    if (added.length > 400) throw Error('Tek seferde en fazla 400 yeni akvaryum ekleyin.');
    const docs = await Promise.all(added.map((t) => tx.get(doc(db, 'tanks', t.id))));
    const now = Timestamp.now();
    docs.forEach((s, i) => {
      if (s.exists()) {
        if (
          freshInventory ||
          !live ||
          s.data().inventoryId !== inventoryId ||
          !s.data().isActive ||
          s.data().code !== added[i].code
        )
          throw Error('Tank kimliği çakışıyor.');
        return;
      }
      tx.set(s.ref, {
        inventoryId,
        name: added[i].code,
        code: added[i].code,
        isActive: true,
        partitions: initialPartitions(added[i].initialCompartments),
        partitionVersion: 0,
        createdAt: now,
        updatedAt: now,
      });
    });
    const next = { inventoryId, revision: base + 1, operationId, author, plan, updatedAt: now };
    tx.set(receipt, next);
    tx.set(ref, next);
    if (draft) tx.delete(draftRef(author));
    return next;
  });
}
export function changeDivider(t: Tank, action: DividerAction, operationId: string, author: string) {
  return runTransaction(db, async (tx) => {
    const history = doc(db, 'tankMovements', operationId);
    if ((await tx.get(history)).exists()) return;
    const tank = await activeTank(tx, t.id!);
    if (!tank.inventoryId || tank.partitionVersion !== t.partitionVersion)
      throw Error('Bölmeler değişti. Güncel bölmeleri kontrol edin.');
    const before = partitions(tank),
      after = divide(before, action);
    const now = Timestamp.now();
    tx.update(doc(db, 'tanks', t.id!), {
      partitions: after,
      partitionVersion: (tank.partitionVersion || 0) + 1,
      updatedAt: now,
    });
    tx.set(history, { type: action.type, author, tankId: t.id, inventoryId: tank.inventoryId, before, after, at: now });
  });
}
