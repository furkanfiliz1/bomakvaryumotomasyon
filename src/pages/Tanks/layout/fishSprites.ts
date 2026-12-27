type PackedAtlas = 'angelfish' | 'cichlids';
export type FishAtlas =
  | PackedAtlas
  | 'gold'
  | 'fahris'
  | 'marble'
  | 'marble-veil'
  | 'blue-zebra'
  | 'pleco'
  | 'l144'
  | 'snail';
export const standaloneFishAtlas = (atlas: FishAtlas) => atlas !== 'angelfish' && atlas !== 'cichlids';
export type FishSprite = {
  atlas: FishAtlas;
  cell: number;
  aspect: number;
  uv: [number, number, number, number];
  generic?: true;
};

const bounds: Record<PackedAtlas, number[][]> = {
  angelfish: [
    [26, 5, 221, 247],
    [10, 7, 243, 250],
    [25, 4, 222, 247],
    [9, 6, 245, 250],
    [24, 8, 220, 245],
    [24, 6, 223, 247],
    [24, 8, 221, 246],
    [25, 6, 229, 249],
  ],
  cichlids: [
    [10, 75, 254, 216],
    [8, 83, 250, 213],
    [5, 86, 245, 215],
    [0, 79, 248, 214],
    [8, 68, 248, 201],
    [7, 63, 249, 198],
    [5, 62, 250, 206],
    [3, 57, 247, 210],
  ],
};
const normalize = (name = '') =>
  name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i');

function sprite(atlas: PackedAtlas, cell: number): FishSprite {
  const [l, t, r, b] = bounds[atlas][cell];
  const x = (cell % 4) * 256,
    y = Math.floor(cell / 4) * 256;
  // Inset atlas cells to prevent sampling the adjacent fish.
  const left = Math.max(1, l - 2),
    top = Math.max(1, t - 2),
    right = Math.min(255, r + 2),
    bottom = Math.min(255, b + 2);
  return {
    atlas,
    cell,
    aspect: (right - left) / (bottom - top),
    uv: [(x + left) / 1024, 1 - (y + bottom) / 512, (x + right) / 1024, 1 - (y + top) / 512],
  };
}

export function fishSprite(name?: string, category?: string, allowTestMascot = false): FishSprite | undefined {
  const n = normalize(name),
    c = normalize(category);
  if (allowTestMascot && n.trim() === 'fahris') return { atlas: 'fahris', cell: 0, aspect: 1.5, uv: [0, 0, 1, 1] };
  const veil = /\btul\b|veil/.test(n);
  const angel = /melek|angel/.test(n + ' ' + c);
  if ((angel && /\b(gold|golden|altin)\b/.test(n)) || (!c && /^(gold|golden)(?: tul| veil)?$/.test(n)))
    return { atlas: 'gold', cell: 0, aspect: 1, uv: [0, 0, 1, 1] };
  if (/\b144\b|l\s*144/.test(n)) return { atlas: 'l144', cell: 0, aspect: 486 / 203, uv: [0, 0, 1, 1] };
  if (/vatoz|ancistrus/.test(n + ' ' + c) && /albino|lemon|sari/.test(n))
    return { atlas: 'l144', cell: 0, aspect: 486 / 203, uv: [0, 0, 1, 1], generic: true };
  if (/vatoz|ancistrus|pleco/.test(n + ' ' + c))
    return {
      atlas: 'pleco',
      cell: 0,
      aspect: 486 / 205,
      uv: [0, 0, 1, 1],
      ...(/cuce|ancistrus/.test(n) ? {} : { generic: true as const }),
    };
  if (/salyangoz|nerit|nerite|ramshorn|helena/.test(n + ' ' + c))
    return {
      atlas: 'snail',
      cell: 0,
      aspect: 486 / 257,
      uv: [0, 0, 1, 1],
      ...(/nerit/.test(n) ? {} : { generic: true as const }),
    };
  if (/demasoni/.test(n)) return sprite('cichlids', 4);
  if (/iceman|ice man/.test(n)) return sprite('cichlids', 5);
  if (/maswa|duboisi/.test(n)) return sprite('cichlids', 6);
  if (/mavi zebra|blue zebra|blue convict/.test(n) && !angel)
    return { atlas: 'blue-zebra', cell: 0, aspect: 484 / 291, uv: [0, 0, 1, 1] };
  if (/zebra/.test(n) && !/melek|angel/.test(n + c)) return sprite('cichlids', 7);
  if (/yunus|moorii/.test(n)) return sprite('cichlids', 0);
  if (/sari prenses|labidochromis/.test(n)) return sprite('cichlids', 1);
  if (/beyaz prenses/.test(n)) return sprite('cichlids', 2);
  if (/mavi prenses/.test(n)) return sprite('cichlids', 3);
  if (/yarasa|jet black|siyah melek/.test(n)) return sprite('angelfish', 7);
  if (/pinoy/.test(n)) return sprite('angelfish', 5);
  if (/tri.?color|trikolor|koi melek/.test(n)) return sprite('angelfish', 4);
  if (/marble|mermer/.test(n))
    return { atlas: veil ? 'marble-veil' : 'marble', cell: 0, aspect: veil ? 484 / 456 : 455 / 484, uv: [0, 0, 1, 1] };
  if (/silver/.test(n)) return sprite('angelfish', veil ? 1 : 0);
  if (/\bblue\b|mavi melek/.test(n) && !/ciklet/.test(c)) return sprite('angelfish', 6);
  if (/melek|angel/.test(n + c)) return { ...sprite('angelfish', veil ? 1 : 0), generic: true };
  return undefined;
}

export function isSurfaceAnimal(sprite?: FishSprite) {
  return sprite?.atlas === 'pleco' || sprite?.atlas === 'l144' || sprite?.atlas === 'snail';
}
export function fishVisualStatus(name?: string, category?: string): 'specific' | 'generic' | 'missing' {
  const sprite = fishSprite(name, category);
  return !sprite ? 'missing' : sprite.generic ? 'generic' : 'specific';
}
