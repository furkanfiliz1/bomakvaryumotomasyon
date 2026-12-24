import { Timestamp } from 'firebase/firestore';

export type CountKind = 'unknown' | 'estimated' | 'exact';
export type FryStage = 'eggs' | 'growing' | 'ready' | 'closed';
export interface BreedingPair {
  id: string;
  pairCode: string;
  maleFishId: string;
  maleFishName: string;
  femaleFishId: string;
  femaleFishName: string;
  sectionId?: string;
  tankId?: string;
  isActive: boolean;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}
export interface FryBatch {
  id: string;
  schemaVersion: 1;
  pairId: string | null;
  pairCode: string;
  fishTypeId: string;
  fishTypeName: string;
  spawnEventId: string;
  eggCollectedOn: string;
  freeSwimmingOn: string | null;
  sectionId?: string;
  tankId: string | null;
  quantity: number | null;
  eggQuantity: number | null;
  eggCountKind: CountKind;
  sourceBatchIds?: string[];
  mixedAges?: boolean;
  countKind: CountKind;
  stage: FryStage;
  notes: string;
  parentBatchId: string | null;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}
export interface SpawnEvent {
  id: string;
  schemaVersion?: number;
  pairId?: string;
  eggCollectedOn?: string;
  fryBatchId?: string;
}
export interface FryMovement {
  id: string;
  batchId: string;
  type: string;
  quantity?: number;
  countKind?: CountKind;
  sectionId?: string;
  tankId?: string | null;
  note: string;
  date: string;
  createdAt?: Timestamp;
}
