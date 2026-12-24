import { activeTank } from './layoutService';
import { resolveSection } from '../utils/partitions';
import { collection, doc, getDocs, runTransaction, Timestamp } from 'firebase/firestore';
import { db } from '../config/firebase';
import { BreedingPair, CountKind, FryBatch, FryMovement, SpawnEvent } from '../types/breeding';
import { calendarDay } from '../utils/reportPeriod';
import { validDay, wholeQuantity } from '../utils/breeding';

const ref = (name: string, id: string) => doc(db, name, id);
const fresh = (name: string) => doc(collection(db, name)).id;
async function list<T>(name: string): Promise<T[]> {
  const snapshot = await getDocs(collection(db, name));
  return snapshot.docs.map((d) => ({ ...d.data(), id: d.id }) as T);
}
function requireDay(day: string) {
  if (!validDay(day)) throw new Error('Geçerli bir tarih girin. Gelecek tarih kullanılamaz.');
}
async function tankExists(tx: Parameters<Parameters<typeof runTransaction>[1]>[0], id?: string | null, slot?: string) {
  if (id) return activeTank(tx, id, slot || 'main');
}
export type PairInput = Pick<
  BreedingPair,
  'sectionId' | 'pairCode' | 'maleFishId' | 'femaleFishId' | 'tankId' | 'isActive' | 'notes'
>;
export interface SpawnInput {
  pairId: string;
  fishTypeId: string;
  eggCollectedOn: string;
  sectionId?: string;
  tankId: string | null;
  quantity: number | null;
  countKind: CountKind;
  notes: string;
}
export type BatchAction = 'count' | 'loss' | 'transfer' | 'swim' | 'ready' | 'close' | 'split' | 'stock' | 'merge';
export interface MovementInput {
  type: BatchAction;
  date: string;
  quantity?: number;
  countKind?: CountKind;
  sectionId?: string;
  tankId?: string;
  stockId?: string;
  targetBatchId?: string;
  note: string;
}
export const breedingService = {
  newId: () => fresh('fryMovements'),
  getPairs: () => list<BreedingPair>('breedingPairs'),
  getBatches: () => list<FryBatch>('fryBatches'),
  getEvents: () => list<SpawnEvent>('spawnEvents'),
  getMovements: () => list<FryMovement>('fryMovements'),
  async savePair(id: string, input: PairInput, creating = false) {
    const code = input.pairCode.trim();
    if (!input.maleFishId || !input.femaleFishId) throw new Error('Erkek ve dişi türünü seçin.');
    if (!code) throw new Error('Çift kodu girin.');
    // Pair code uniqueness is coordinated through a deterministic index for new writes.
    const codeRef = ref('breedingPairCodes', encodeURIComponent(code.toLocaleLowerCase('tr-TR')));
    const existingPairs = await this.getPairs();
    if (existingPairs.some((p) => p.id !== id && p.pairCode === code)) throw new Error('Bu çift kodu kullanılıyor.');
    await runTransaction(db, async (tx) => {
      const pair = await tx.get(ref('breedingPairs', id));
      const index = await tx.get(codeRef);
      const male = await tx.get(ref('fishes', input.maleFishId));
      const female = await tx.get(ref('fishes', input.femaleFishId));
      await tankExists(tx, input.tankId, input.sectionId);
      if (!male.exists() || !female.exists()) throw new Error('Erkek ve dişi türünü seçin.');
      if (!creating && !pair.exists()) throw new Error('Çift bulunamadı.');
      if (index.exists() && index.data().pairId !== id) throw new Error('Bu çift kodu kullanılıyor.');
      const previousCode = pair.data()?.pairCode;
      if (previousCode && previousCode !== code) {
        const previousIndex = await tx.get(
          ref('breedingPairCodes', encodeURIComponent(String(previousCode).toLocaleLowerCase('tr-TR'))),
        );
        if (previousIndex.data()?.pairId === id) tx.delete(previousIndex.ref);
      }
      tx.set(codeRef, { pairId: id });
      tx.set(ref('breedingPairs', id), {
        ...pair.data(),
        ...input,
        pairCode: code,
        maleFishName: male.data().name,
        femaleFishName: female.data().name,
        createdAt: pair.data()?.createdAt || Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
    });
  },
  async startBatch(id: string, input: SpawnInput) {
    requireDay(input.eggCollectedOn);
    if (!input.pairId || !input.fishTypeId) throw new Error('Çift ve yavru türünü seçin.');
    if (!['unknown', 'exact', 'estimated'].includes(input.countKind)) throw new Error('Sayım türünü seçin.');
    const quantity = input.countKind === 'unknown' ? null : wholeQuantity(input.quantity, true);
    await runTransaction(db, async (tx) => {
      const previous = await tx.get(ref('fryBatches', id));
      if (previous.exists()) return;
      const event = await tx.get(ref('spawnEvents', id));
      const pair = await tx.get(ref('breedingPairs', input.pairId));
      const fish = await tx.get(ref('fishes', input.fishTypeId));
      await tankExists(tx, input.tankId, input.sectionId);
      if (event.exists()) throw new Error('Bu kayıt kimliği zaten kullanılıyor.');
      if (!pair.exists() || !pair.data().isActive) throw new Error('Aktif bir çift seçin.');
      if (!fish.exists()) throw new Error('Yavrunun türünü seçin.');
      const data: Omit<FryBatch, 'id'> = {
        schemaVersion: 1,
        pairId: input.pairId,
        pairCode: pair.data().pairCode,
        fishTypeId: input.fishTypeId,
        fishTypeName: fish.data().name,
        eggCollectedOn: input.eggCollectedOn,
        freeSwimmingOn: null,
        spawnEventId: id,
        tankId: input.tankId,
        sectionId: input.sectionId || 'main',
        quantity: null,
        countKind: 'unknown',
        eggQuantity: quantity,
        eggCountKind: input.countKind,
        stage: 'eggs',
        parentBatchId: null,
        notes: input.notes,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      };
      tx.set(ref('spawnEvents', id), {
        schemaVersion: 1,
        pairId: input.pairId,
        eggCollectedOn: input.eggCollectedOn,
        fryBatchId: id,
        createdAt: Timestamp.now(),
      });
      tx.set(ref('fryBatches', id), data);
      tx.set(ref('fryMovements', id), {
        batchId: id,
        type: 'start',
        date: input.eggCollectedOn,
        note: input.notes,
        createdAt: Timestamp.now(),
      });
    });
  },
  async move(batchId: string, operationId: string, input: MovementInput) {
    requireDay(input.date);
    if (!['count', 'loss', 'transfer', 'swim', 'ready', 'close', 'split', 'stock', 'merge'].includes(input.type))
      throw new Error('Geçersiz işlem.');
    await runTransaction(db, async (tx) => {
      const prior = await tx.get(ref('fryMovements', operationId));
      if (prior.exists()) {
        if (prior.data().batchId !== batchId || prior.data().type !== input.type)
          throw new Error('Bu işlem kimliği başka bir kayda ait.');
        return;
      }
      const snapshot = await tx.get(ref('fryBatches', batchId));
      if (!snapshot.exists()) throw new Error('Yavru partisi bulunamadı.');
      const batch = snapshot.data() as FryBatch;
      if (batch.schemaVersion !== 1) throw new Error('Bu kayıt sürümü desteklenmiyor.');
      if (batch.stage === 'closed') throw new Error('Kapalı partide işlem yapılamaz.');
      if (input.date < batch.eggCollectedOn) throw new Error('İşlem tarihi yumurta alma tarihinden önce olamaz.');
      if (input.type !== 'swim' && input.date !== calendarDay(new Date()))
        throw new Error('Sayım ve stok hareketleri bugünün tarihiyle kaydedilir.');
      const update: Partial<FryBatch> = { updatedAt: Timestamp.now() };
      const n = ['count', 'loss', 'split', 'stock'].includes(input.type)
        ? wholeQuantity(input.quantity, input.type === 'count')
        : undefined;
      if (input.type === 'count') {
        if (!batch.freeSwimmingOn) throw new Error('Yavru sayımından önce serbest yüzüş tarihini girin.');
        if (!input.countKind || !['exact', 'estimated'].includes(input.countKind))
          throw new Error('Net veya tahmini sayım seçin.');
        update.quantity = n!;
        update.countKind = input.countKind;
      } else if (input.type === 'loss' || input.type === 'split' || input.type === 'stock') {
        if (batch.quantity == null || batch.countKind === 'unknown')
          throw new Error('Önce net veya tahmini sayım girin.');
        if (n! > batch.quantity) throw new Error('Partide yeterli balık yok.');
        update.quantity = batch.quantity - n!;
      }
      if (input.type === 'transfer' || input.type === 'split') {
        if (!input.tankId) throw new Error('Farklı bir hedef tank seçin.');
        await tankExists(tx, input.tankId, input.sectionId);
        if (input.tankId === batch.tankId) {
          const tank = await activeTank(tx, input.tankId);
          if (resolveSection(tank, input.sectionId)?.id === resolveSection(tank, batch.sectionId)?.id)
            throw Error('Farklı tank veya bölme seçin.');
        }
        if (input.type === 'transfer') {
          update.tankId = input.tankId;
          update.sectionId = input.sectionId || 'main';
        } else if (batch.stage === 'eggs') throw new Error('Yumurta aşamasında boylama yapılamaz.');
      }
      if (input.type === 'swim') {
        if (batch.freeSwimmingOn) throw new Error('Serbest yüzüş tarihi zaten kaydedilmiş.');
        update.freeSwimmingOn = input.date;
        update.stage = 'growing';
      }
      if (input.type === 'ready') {
        if (!batch.freeSwimmingOn) throw new Error('Önce serbest yüzüş tarihini girin.');
        update.stage = 'ready';
      }
      if (input.type === 'close') {
        if (batch.quantity !== 0 && !input.note.trim())
          throw new Error('Sayısı sıfır olmayan partiyi kapatırken açıklama girin.');
        if (batch.quantity && batch.quantity > 0)
          throw new Error('Önce balıkları transfer edin veya kayıp/sayım işlemiyle kalan adedi sıfırlayın.');
        update.stage = 'closed';
      }
      if (input.type === 'merge') {
        if (!input.targetBatchId || input.targetBatchId === batchId) throw new Error('Farklı bir hedef parti seçin.');
        const targetRef = ref('fryBatches', input.targetBatchId);
        const targetSnap = await tx.get(targetRef);
        const target = targetSnap.data() as FryBatch | undefined;
        if (
          !target ||
          target.schemaVersion !== 1 ||
          target.stage === 'closed' ||
          !target.freeSwimmingOn ||
          !batch.freeSwimmingOn ||
          target.fishTypeId !== batch.fishTypeId
        )
          throw new Error('Aynı türden açık bir yavru partisi seçin.');
        if (
          target.quantity == null ||
          batch.quantity == null ||
          target.countKind === 'unknown' ||
          batch.countKind === 'unknown'
        )
          throw new Error('Birleştirmeden önce iki partiyi de sayın.');
        if (!target.tankId || target.tankId !== batch.tankId) throw new Error('Önce iki partiyi aynı tanka taşıyın.');
        const tank = await activeTank(tx, target.tankId);
        if (resolveSection(tank, batch.sectionId)?.id !== resolveSection(tank, target.sectionId)?.id)
          throw Error('Partiler aynı bölmede olmalı.');
        const mixed =
          target.eggCollectedOn !== batch.eggCollectedOn ||
          target.freeSwimmingOn !== batch.freeSwimmingOn ||
          target.mixedAges ||
          batch.mixedAges;
        const sourceBatchIds = [
          ...new Set([...(target.sourceBatchIds || [input.targetBatchId]), ...(batch.sourceBatchIds || [batchId])]),
        ];
        tx.update(targetRef, {
          quantity: wholeQuantity(wholeQuantity(target.quantity, true) + wholeQuantity(batch.quantity, true), true),
          countKind: target.countKind === 'exact' && batch.countKind === 'exact' ? 'exact' : 'estimated',
          stage: 'growing',
          mixedAges: !!mixed,
          sourceBatchIds,
          pairId: target.pairId === batch.pairId ? target.pairId : null,
          pairCode: target.pairId === batch.pairId ? target.pairCode : 'Karışık',
          eggCollectedOn: [target.eggCollectedOn, batch.eggCollectedOn].sort()[0],
          updatedAt: Timestamp.now(),
        });
        update.quantity = 0;
        update.stage = 'closed';
      }
      if (input.type === 'stock') {
        if (batch.stage !== 'ready' || batch.countKind !== 'exact')
          throw new Error('Satış stokuna aktarım için net sayım ve satışa hazır aşaması gerekli.');
        if (!input.stockId) throw new Error('Hedef stok kaydını seçin.');
        const stockRef = ref('tankStocks', input.stockId);
        const stock = await tx.get(stockRef);
        const s = stock.data();
        if (
          !s ||
          s.fishTypeId !== batch.fishTypeId ||
          s.estimated ||
          s.unknown ||
          s.origin === 'purchase' ||
          Number(s.unitCost) !== 0
        )
          throw new Error('Aynı türden, net sayımlı, kendi üretim stoku seçin.');
        const dest = await activeTank(tx, s.tankId, s.sectionId || 'main');
        if (s.inventoryId !== dest.inventoryId) throw Error('Arşiv stoku seçilemez.');
        const q = wholeQuantity(s.quantity, true);
        tx.update(stockRef, {
          version: (s.version || 0) + 1,
          quantity: wholeQuantity(q + n!, true),
          totalCost: 0,
          lastUpdated: Timestamp.now(),
        });
      }
      if ((input.type === 'stock' || input.type === 'split' || input.type === 'loss') && update.quantity === 0)
        update.stage = 'closed';
      if (input.type === 'split') {
        const childId = operationId;
        tx.set(ref('fryBatches', childId), {
          ...batch,
          id: childId,
          parentBatchId: batchId,
          tankId: input.tankId,
          sectionId: input.sectionId || 'main',
          quantity: n,
          eggQuantity: null,
          eggCountKind: 'unknown',
          notes: input.note,
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        });
      }
      if (input.type === 'merge')
        tx.set(ref('fryMovements', operationId + '-received'), {
          batchId: input.targetBatchId,
          type: 'merge',
          sourceBatchId: batchId,
          quantity: batch.quantity,
          date: input.date,
          note: input.note,
          createdAt: Timestamp.now(),
        });
      tx.update(snapshot.ref, update);
      tx.set(ref('fryMovements', operationId), {
        batchId,
        type: input.type,
        date: input.date,
        note: input.note,
        ...(n !== undefined ? { quantity: n } : {}),
        ...(input.countKind ? { countKind: input.countKind } : {}),
        ...(input.tankId ? { tankId: input.tankId } : {}),
        ...(input.stockId ? { stockId: input.stockId } : {}),
        ...(input.targetBatchId ? { targetBatchId: input.targetBatchId } : {}),
        ...(input.type === 'split' ? { childBatchId: operationId } : {}),
        createdAt: Timestamp.now(),
      });
    });
  },
};
