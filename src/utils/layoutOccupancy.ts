import type { BreedingPair } from '../types/breeding';
import type { Tank, TankStock } from '../types/tank';
import { partitions, portion } from './partitions';

export function pairOccupancy(pairs: BreedingPair[]): TankStock[] {
  return pairs
    .filter((p) => p.isActive && p.tankId)
    .map((p) => ({
      id: 'pair:' + p.id,
      tankId: p.tankId!,
      sectionId: p.sectionId || 'main',
      fishTypeId: p.maleFishId,
      fishTypeName: p.maleFishName === p.femaleFishName ? p.maleFishName : p.maleFishName + ' / ' + p.femaleFishName,
      quantity: 2,
      grade: 'Çift ' + p.pairCode,
      purpose: 'breeding',
    }));
}
export function displayGroup(s: TankStock) {
  const grade = s.grade || { small: 'Küçük', medium: 'Orta', large: 'Büyük' }[s.size || 'medium'];
  const type =
    s.purpose === 'breeding' && !s.id?.startsWith('pair:') ? grade + (s.colony ? ' · koloni' : ' · damızlık') : grade;
  return (s.fishTypeName || 'Tür bilinmiyor') + ' · ' + portion(s) + ' · ' + type;
}
// Sampling conveys relative density without rendering hundreds of meshes. Exact count always remains in the label.
export function displayFishCount(s: Pick<TankStock, 'quantity' | 'unknown'>, groupCount = 1) {
  if (s.unknown) return 1;
  if (s.quantity <= 0) return 0;
  const n =
    s.quantity <= 3
      ? s.quantity
      : s.quantity <= 10
        ? 4
        : s.quantity <= 40
          ? 5
          : s.quantity <= 100
            ? 7
            : s.quantity <= 300
              ? 9
              : 12;
  return Math.min(n, Math.max(1, Math.floor(12 / Math.max(1, groupCount))));
}
export function rackOccupancy(tanks: Tank[], rows: TankStock[]) {
  let total = 0,
    occupied = 0,
    pairs = 0,
    brood = 0;
  for (const tank of tanks) {
    for (const part of partitions(tank)) {
      total++;
      const groups = rows.filter(
        (s) => s.tankId === tank.id && part.slots.includes(s.sectionId || 'main') && (s.quantity > 0 || s.unknown),
      );
      if (groups.length) occupied++;
      pairs += groups.filter((s) => s.id?.startsWith('pair:')).length;
      brood += groups.filter((s) => s.purpose === 'breeding' && !s.id?.startsWith('pair:')).length;
    }
  }
  return { total, occupied, pairs, brood };
}

export function displaySizeFactor(s: Pick<TankStock, 'grade' | 'size' | 'purpose'>) {
  if (s.purpose === 'breeding' || s.grade?.startsWith('Çift')) return 1.25;
  const byGrade: Record<string, number> = {
    Damızlık: 1.25,
    'Damızlık altı': 1.12,
    'Satış üstü': 1.05,
    Satış: 0.9,
    'Satış altı': 0.75,
    'Satış altının altı': 0.62,
    'Piç üstü': 0.52,
    Piç: 0.42,
    Yavru: 0.35,
  };
  return (s.grade && byGrade[s.grade]) || (s.size === 'small' ? 0.7 : s.size === 'large' ? 1.2 : 1);
}
