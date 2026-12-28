import type { Tank, TankStock } from '../types/tank';
import type { BreedingPair, FryBatch } from '../types/breeding';
import type { Published, Partition } from '../types/layout';

export type TankListRow = Tank & {
  tankId: string;
  slot?: string;
  physicalCode: string;
  scope: 'current' | 'unplaced' | 'archive';
  usage: 'Stoklu' | 'Çift var' | 'Yavru var' | 'Konum belirsiz' | 'Boş';
  roomName?: string;
};

/** One current row per real compartment; old physical codes remain metadata, not extra tanks. */
export function tankListRows(
  tanks: Tank[],
  stocks: TankStock[],
  pairs: BreedingPair[],
  batches: FryBatch[],
  published?: Published,
): TankListRow[] {
  const placements = new Map(published?.plan.tanks.map((p) => [p.id, p]));
  const racks = new Map(published?.plan.racks.map((r) => [r.id, r]));
  const rooms = new Map(published?.plan.rooms.map((r) => [r.id, r]));
  const result: TankListRow[] = [];
  for (const tank of tanks) {
    if (!tank.id) continue;
    const tankId = tank.id;
    const placement = placements.get(tankId);
    const planned = !!published && !!placement && tank.inventoryId === published.inventoryId && !tank.archived;
    const scope = tank.archived ? 'archive' : published && !planned ? 'unplaced' : 'current';
    const roomName = placement && rooms.get(racks.get(placement.rackId)?.roomId || '')?.name;
    const usage = (slots?: string[]): TankListRow['usage'] => {
      const matches = (r: { tankId?: string | null; sectionId?: string }) =>
        r.tankId === tankId && (!slots || slots.includes(r.sectionId || 'main'));
      if (stocks.some((s) => matches(s) && (s.quantity > 0 || s.unknown))) return 'Stoklu';
      if (pairs.some((p) => matches(p) && p.isActive)) return 'Çift var';
      if (batches.some((b) => matches(b) && b.stage !== 'closed')) return 'Yavru var';
      // An old row without a resolvable compartment must not make the actual section look empty.
      if (slots) {
        const known = new Set(tank.partitions?.flatMap((p) => p.slots) || ['main']);
        const unresolved = (r: { tankId?: string | null; sectionId?: string }) =>
          r.tankId === tankId && !known.has(r.sectionId || 'main');
        if (
          stocks.some((s) => unresolved(s) && (s.quantity > 0 || s.unknown)) ||
          pairs.some((p) => unresolved(p) && p.isActive) ||
          batches.some((b) => unresolved(b) && b.stage !== 'closed')
        ) return 'Konum belirsiz';
      }
      return 'Boş';
    };
    if (planned) {
      const parts: Partition[] = tank.partitions?.length ? tank.partitions : [{ id: 'main', slots: ['main'], share: 10000 }];
      parts.forEach((part, index) => {
        const label = part.label || tank.name + (parts.length > 1 ? ' / ' + String.fromCharCode(65 + index) : '');
        result.push({
          ...tank,
          id: JSON.stringify([tankId, part.id]), tankId, slot: part.id, physicalCode: tank.code,
          code: label, name: label, scope, roomName, usage: usage(part.slots),
        });
      });
    } else {
      result.push({ ...tank, tankId, physicalCode: tank.code, scope, roomName, usage: usage() });
    }
  }
  return result.sort((a, b) => a.code.localeCompare(b.code, 'tr', { numeric: true }));
}
