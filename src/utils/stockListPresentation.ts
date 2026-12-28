import type { Tank, TankStock } from '../types/tank';

/** Keep reconciliation reachable for unresolved stock; hide retired empty records from daily UI. */
export function pendingLegacyTanks(tanks: Tank[], stocks: TankStock[]) {
  const unresolved = new Set(stocks.filter((s) => s.quantity !== 0 || s.unknown).map((s) => s.tankId));
  return tanks.filter((t) => unresolved.has(t.id || '') || (!t.legacyRemoved && !t.legacyClosed));
}

export function stockListState(stock: Pick<TankStock, 'quantity' | 'unknown'>) {
  return stock.unknown || stock.quantity > 0 ? 'present' : stock.quantity === 0 ? 'zero' : 'invalid';
}
