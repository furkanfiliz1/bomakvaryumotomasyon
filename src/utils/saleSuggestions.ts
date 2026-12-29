import { includedInSaleValue } from './stockPurpose';
import { Tank, TankStock } from '../types/tank';
import { Fish } from '../types/fish';

export function gradePrice(fish: Pick<Fish, 'gradePrices' | 'unitPrice'> | undefined, grade: string) {
  return fish?.gradePrices?.[grade] ?? fish?.unitPrice ?? 0;
}
export function suggestedSalePrice(stock: TankStock, fish?: Fish) {
  return (stock.grade ? fish?.gradePrices?.[stock.grade] : undefined) ?? stock.estimatedPrice ?? fish?.unitPrice ?? 0;
}
export function saleSuggestions(
  stocks: TankStock[],
  tanks: Tank[],
  items: { stockId: string; quantity: number; gift: number }[],
) {
  return stocks
    .filter(
      (s) =>
        s.id &&
        !s.unknown &&
        s.grade === 'Satış' &&
        includedInSaleValue(s) &&
        s.quantity > 0 &&
        tanks.some((t) => t.id === s.tankId && t.isActive && !t.archived && t.inventoryId === s.inventoryId),
    )
    .map((s) => ({
      ...s,
      available: s.quantity - items.filter((i) => i.stockId === s.id).reduce((n, i) => n + i.quantity + i.gift, 0),
    }))
    .filter((s) => s.available > 0)
    .sort(
      (a, b) =>
        (a.tankName || a.tankId).localeCompare(b.tankName || b.tankId, 'tr', { numeric: true }) ||
        (a.fishTypeName || '').localeCompare(b.fishTypeName || '', 'tr'),
    );
}
