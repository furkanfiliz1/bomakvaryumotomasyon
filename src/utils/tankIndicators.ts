import type { Tank, TankStock } from '../types/tank';
import type { BreedingPair, FryBatch } from '../types/breeding';
import { daysSince, isTrial, trialAge } from './breeding';
import { partitions } from './partitions';
import { stockPurpose } from './stockPurpose';

export type TankIndicator = {
  text: string;
  short: string;
  color: 'blue' | 'green' | 'amber' | 'red';
  priority: number;
  eggTileCount?: number;
};
export type TankIndicators = Record<string, TankIndicator[]>;
export const indicatorColors = {
  blue: ['#224d68', '#b9dff8'],
  green: ['#275c46', '#b9efc9'],
  amber: ['#79531c', '#ffdb94'],
  red: ['#743a3a', '#ffc3bb'],
};
export function tankIndicators(
  tanks: Tank[],
  stocks: TankStock[],
  pairs: BreedingPair[],
  batches: FryBatch[],
  reserved: (id: string) => number,
  today: string,
): TankIndicators {
  const result: TankIndicators = {};
  for (const t of tanks)
    for (const part of partitions(t)) {
      const matches = (row: { tankId?: string | null; sectionId?: string }) =>
        row.tankId === t.id && part.slots.includes(row.sectionId || 'main');
      const rows = stocks.filter((s) => matches(s) && (s.quantity > 0 || s.unknown));
      const badges: TankIndicator[] = [];
      const add = (text: string, short: string, color: TankIndicator['color'], priority: number) =>
        badges.push({ text, short, color, priority });
      if (
        rows.some(
          (s) =>
            stockPurpose(s) === 'sale' && (s.estimated || s.unknown) && ['Satış', 'Satış altı'].includes(s.grade || ''),
        )
      )
        add('Sayım gerekli', 'Sayım', 'amber', 80);
      const cart = rows.reduce((total, s) => total + reserved(s.id || ''), 0);
      if (cart > 0) add('Sepette ' + cart, 'Sepet ' + cart, 'blue', 60);
      const trial = pairs.filter((p) => p.isActive && matches(p) && isTrial(p)).map((p) => trialAge(p, today));
      if (trial.length) {
        const day = Math.max(...trial);
        add(
          'Deneme · ' + day + '. gün',
          'D ' + day + '. gün',
          day >= 40 ? 'red' : day >= 20 ? 'amber' : 'blue',
          day >= 40 ? 100 : day >= 20 ? 90 : 40,
        );
      }
      const active = batches.filter((b) => matches(b) && b.stage !== 'closed');
      const eggs = active.filter(
        (b) =>
          !b.freeSwimmingOn &&
          !b.firstCheck &&
          (b.stage === 'eggs' ||
            (b.trackingVersion === 1 &&
              !b.parentBatchId &&
              !b.sourceBatchIds?.length &&
              !b.productionReleased &&
              !b.growoutCheckpoint)),
      );
      const eggDays = eggs
        .map((b) => daysSince(b.eggCollectedOn, today))
        .filter((d): d is number => d !== null && d >= 0);
      const tileCount = eggs.filter((b) => b.eggSite !== 'aquarium').length;
      const aquariumCount = eggs.length - tileCount;
      if (aquariumCount > 0) add('Akvaryumda yumurta · ' + aquariumCount + ' parti', 'Tankta yumurta', 'green', 70);
      if (tileCount > 0)
        badges.push({
          text:
            (tileCount > 1 ? tileCount + ' fayans · ' : '') +
            'Yumurta' +
            (eggDays.length ? ' · ' + Math.max(...eggDays) + ' gün' : ''),
          short: 'Yumurta',
          color: 'green',
          priority: 70,
          eggTileCount: tileCount,
        });
      // Only known, single-age dates are represented as an exact age.
      const ages = [
        ...active
          .filter(
            (b) =>
              b.stage !== 'eggs' &&
              !b.ageUncertain &&
              !b.mixedAges &&
              (!b.freeSwimmingThrough || b.freeSwimmingThrough === b.freeSwimmingOn),
          )
          .map((b) => b.freeSwimmingOn),
        ...rows
          .filter((s) => !s.ageUncertain && (!s.fryAgeThrough || s.fryAgeThrough === s.fryAgeFrom))
          .map((s) => s.fryAgeFrom),
      ]
        .map((d) => daysSince(d, today))
        .filter((d): d is number => d !== null && d >= 0);
      if (ages.length) {
        const min = Math.min(...ages),
          max = Math.max(...ages),
          range = min === max ? String(min) : min + '–' + max;
        add(range + ' günlük', range + 'g', 'blue', 30);
      }
      if (badges.length) result[t.id + '|' + part.id] = badges.sort((a, b) => b.priority - a.priority);
    }
  return result;
}
