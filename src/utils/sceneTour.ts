import type { Plan } from '../types/layout';
import type { Tank, TankStock } from '../types/tank';
import type { BreedingPair, FryBatch } from '../types/breeding';
import type { TankIndicators } from './tankIndicators';
import { partitions, locationName } from './partitions';
import { isTrial } from './breeding';
import { stockPurpose } from './stockPurpose';

export const sceneFilters = [
  ['all', 'Tüm akvaryumlar'],
  ['count', 'Sayım gerekli'],
  ['empty', 'Boş akvaryumlar'],
  ['trial', 'Deneme çiftleri'],
  ['fry', 'Yavru kontrolü'],
  ['sale', 'Satışa hazır'],
] as const;
export type SceneFilter = (typeof sceneFilters)[number][0];
export type SceneTarget = {
  key: string;
  id: string;
  slot: string;
  roomId: string;
  name: string;
  path: string;
  filters: SceneFilter[];
};
export function sceneTargets(
  plan: Plan,
  tanks: Tank[],
  stocks: TankStock[],
  pairs: BreedingPair[],
  batches: FryBatch[],
  indicators: TankIndicators,
): SceneTarget[] {
  const results: SceneTarget[] = [];
  const byId = new Map(tanks.filter((t) => t.isActive && !t.archived).map((t) => [t.id, t]));
  const order = (a: string, b: string) => a.localeCompare(b, 'tr', { numeric: true });
  for (const floor of plan.floors)
    for (const room of plan.rooms.filter((r) => r.floorId === floor.id))
      for (const rack of plan.racks.filter((r) => r.roomId === room.id).sort((a, b) => order(a.name, b.name)))
        for (const p of plan.tanks
          .filter((t) => t.rackId === rack.id)
          .sort((a, b) => a.level - b.level || a.x - b.x || order(a.code, b.code))) {
          const t = byId.get(p.id);
          if (!t) continue;
          for (const part of partitions(t)) {
            const key = p.id + '|' + part.id;
            const belongs = (row: { tankId?: string | null; sectionId?: string }) =>
              row.tankId === p.id && part.slots.includes(row.sectionId || 'main');
            const groups = stocks.filter((s) => belongs(s) && (s.quantity > 0 || s.unknown));
            const trialPairs = pairs.filter((s) => belongs(s) && s.isActive);
            const fry = batches.filter((s) => belongs(s) && s.stage !== 'closed');
            const filters: SceneFilter[] = ['all'];
            if (indicators[key]?.some((b) => b.short === 'Sayım')) filters.push('count');
            if (!groups.length && !trialPairs.length && !fry.length) filters.push('empty');
            if (trialPairs.some(isTrial)) filters.push('trial');
            if (fry.length || groups.some((s) => ['Piç', 'Piç üstü', 'Sırtlanmış'].includes(s.grade || '')))
              filters.push('fry');
            if (groups.some((s) => stockPurpose(s) === 'sale' && s.grade === 'Satış' && s.quantity > 0 && !s.unknown))
              filters.push('sale');
            results.push({
              key,
              id: p.id,
              slot: part.id,
              roomId: room.id,
              name: locationName(t, part.id),
              path: floor.name + ' · ' + room.name,
              filters,
            });
          }
        }
  return results;
}
