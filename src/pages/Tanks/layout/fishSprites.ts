type PackedAtlas = 'angelfish' | 'cichlids';
const standaloneAspects = {
  gold: 1,
  marble: 455 / 484,
  'marble-veil': 484 / 456,
  'blue-zebra': 484 / 291,
  pleco: 486 / 205,
  l144: 486 / 203,
  snail: 486 / 257,
  'albino-angel': 375 / 486,
  'albino-koi': 400 / 486,
  betta: 486 / 416,
  goldfish: 486 / 377,
  oranda: 406 / 318,
  platy: 406 / 257,
  molly: 406 / 240,
  'swordtail-koi': 406 / 209,
  'swordtail-marble': 406 / 212,
  'glo-tetra': 406 / 336,
  'black-pleco': 406 / 199,
  'apple-snail': 406 / 221,
  cory: 406 / 206,
  shrimp: 406 / 166,
  'guppy-yellow-tuxedo': 406 / 236,
  'guppy-red-tail-dumbo': 406 / 235,
  'guppy-half-black': 406 / 237,
  'guppy-red-tuxedo-koi': 406 / 232,
  'guppy-albino-koi': 406 / 223,
  'guppy-full-platinum': 406 / 231,
  'guppy-full-red': 406 / 240,
  'guppy-blue-glass': 406 / 232,
  'guppy-red-rose': 406 / 249,
  'guppy-blue-neon': 406 / 246,
  'guppy-hp-white': 406 / 263,
  'guppy-blue-moscow': 406 / 247,
  'guppy-red-blonde': 406 / 259,
  'guppy-snow-white': 406 / 258,
};
type StandaloneAtlas = keyof typeof standaloneAspects;
export type FishAtlas = PackedAtlas | StandaloneAtlas | 'fahris';
export const fishTextureAtlases: FishAtlas[] = [
  'angelfish',
  'cichlids',
  ...(Object.keys(standaloneAspects) as StandaloneAtlas[]),
];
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

const standalone = (atlas: StandaloneAtlas, generic = false): FishSprite => ({
  atlas,
  cell: 0,
  aspect: standaloneAspects[atlas],
  uv: [0, 0, 1, 1],
  ...(generic ? { generic: true as const } : {}),
});

const guppyVariants: Record<string, StandaloneAtlas> = {
  'yellow tuxedo': 'guppy-yellow-tuxedo',
  'red tail dumbo': 'guppy-red-tail-dumbo',
  'half black': 'guppy-half-black',
  'red tuxedo koi': 'guppy-red-tuxedo-koi',
  'albino koi': 'guppy-albino-koi',
  'full platinum': 'guppy-full-platinum',
  'full red': 'guppy-full-red',
  'blue glass': 'guppy-blue-glass',
  'red rose': 'guppy-red-rose',
  'blue neon': 'guppy-blue-neon',
  'hp white': 'guppy-hp-white',
  'blue moscow': 'guppy-blue-moscow',
  'red blonde': 'guppy-red-blonde',
  'snow white': 'guppy-snow-white',
};
function pickVariant<T>(variants: T[], index: number) {
  return variants[Math.abs(Math.trunc(index)) % variants.length];
}

export function fishSprite(
  name?: string,
  category?: string,
  allowTestMascot = false,
  variantIndex = 0,
): FishSprite | undefined {
  const n = normalize(name).trim(),
    c = normalize(category);
  if (allowTestMascot && n === 'fahris') return { atlas: 'fahris', cell: 0, aspect: 1.5, uv: [0, 0, 1, 1] };
  const veil = /\btul\b|veil/.test(n);
  const angel = /melek|angel/.test(n + ' ' + c);
  const livebearer = /canli doguran|lepistes|guppy/.test(c);
  const guppyName = n
    .replace(/\b(lepistes|guppy)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  // Guppy names include Blue, Koi and Platinum; resolve those BEFORE angelfish rules.
  if (!angel && (livebearer || !c || /lepistes|guppy/.test(n))) {
    if (guppyVariants[guppyName]) return standalone(guppyVariants[guppyName]);
    if (/lepistes|guppy/.test(n + ' ' + c))
      return standalone(pickVariant(Object.values(guppyVariants), variantIndex), !/karisik|mixed/.test(n));
  }
  if (angel && /karisik|mixed/.test(n))
    return pickVariant(
      [
        sprite('angelfish', 0),
        standalone('marble'),
        sprite('angelfish', 4),
        sprite('angelfish', 7),
        sprite('angelfish', 6),
        standalone('gold'),
        standalone('albino-angel'),
        sprite('angelfish', 5),
      ],
      variantIndex,
    );
  if (angel && /albino/.test(n) && /koi/.test(n)) return standalone('albino-koi');
  if (angel && /albino/.test(n)) return standalone('albino-angel');
  if (/kilic|swordtail|xiphophorus hellerii/.test(n)) {
    if (/marble|mermer/.test(n)) return standalone('swordtail-marble');
    return standalone('swordtail-koi', !/koi/.test(n));
  }
  if (/plati|\bplaty\b/.test(n)) return standalone('platy', !/^(plati|platy)$/.test(n));
  if (/\bmoli\b|\bmolly\b/.test(n)) return standalone('molly', !/^(moli|molly|siyah moli|black molly)$/.test(n));
  if (/\b(betta|beta)\b/.test(n)) return standalone('betta', !/^(betta|beta|betta splendens|beta baligi)$/.test(n));
  if (/oranda/.test(n)) return standalone('oranda');
  if (/japon|goldfish|ryukin|teleskop|ranchu/.test(n + ' ' + c) && !angel)
    return standalone('goldfish', !/^(japon|japon baligi|goldfish)$/.test(n));
  if ((angel && /\b(gold|golden|altin)\b/.test(n)) || (!c && /^(gold|golden)(?: tul| veil)?$/.test(n)))
    return standalone('gold');
  if (/\b144\b|l\s*144/.test(n)) return standalone('l144');
  if (/copcu|corydoras/.test(n)) return standalone('cory', !/^(copcu|corydoras|bronz copcu)$/.test(n));
  if (/karides|shrimp|neocaridina/.test(n))
    return standalone('shrimp', !/^(karides|shrimp|kiraz karides|red cherry)$/.test(n));
  if (/kara vatoz|siyah vatoz|black pleco/.test(n)) return standalone('black-pleco');
  if (/vatoz|ancistrus/.test(n + ' ' + c) && /albino|lemon|sari/.test(n)) return standalone('l144', true);
  if (/vatoz|ancistrus|pleco/.test(n + ' ' + c)) return standalone('pleco', !/cuce|ancistrus/.test(n));
  if (/elma/.test(n) && (/saly[ao]ngoz|snail/.test(n) || /omurgasiz/.test(c))) return standalone('apple-snail');
  if (/saly[ao]ngoz|nerit|nerite|ramshorn|helena|snail/.test(n + ' ' + c)) return standalone('snail', !/nerit/.test(n));
  if (/transgenetik|glofish/.test(n) && /tetra/.test(n + ' ' + c)) return standalone('glo-tetra');
  if (/demasoni/.test(n)) return sprite('cichlids', 4);
  if (/iceman|ice man/.test(n)) return sprite('cichlids', 5);
  if (/maswa|duboisi/.test(n)) return sprite('cichlids', 6);
  if (/mavi zebra|blue zebra|blue convict/.test(n) && !angel) return standalone('blue-zebra');
  if (/zebra/.test(n) && !angel) return sprite('cichlids', 7);
  if (/yunus|moorii/.test(n)) return sprite('cichlids', 0);
  if (/sari prenses|labidochromis/.test(n)) return sprite('cichlids', 1);
  if (/beyaz prenses/.test(n)) return sprite('cichlids', 2);
  if (/mavi prenses/.test(n)) return sprite('cichlids', 3);
  // An unknown livebearer must not fall into an angelfish color match.
  if (livebearer && !angel) return undefined;
  if (/yarasa|jet black|siyah melek/.test(n)) return sprite('angelfish', 7);
  if (/pinoy/.test(n)) return sprite('angelfish', 5);
  if (/tri.?color|trikolor|koi melek/.test(n)) return sprite('angelfish', 4);
  if (/marble|mermer/.test(n)) return standalone(veil ? 'marble-veil' : 'marble');
  if (/silver/.test(n)) return sprite('angelfish', veil ? 1 : 0);
  if (/\bblue\b|mavi melek/.test(n) && !/ciklet/.test(c)) return sprite('angelfish', 6);
  if (angel) return { ...sprite('angelfish', veil ? 1 : 0), generic: true };
  return undefined;
}

export function surfaceMotionForSprite(sprite?: FishSprite): boolean | 'bottom' {
  if (sprite?.atlas === 'cory') return 'bottom';
  return !!sprite && ['pleco', 'l144', 'black-pleco', 'snail', 'apple-snail', 'shrimp'].includes(sprite.atlas);
}
export function isSurfaceAnimal(sprite?: FishSprite) {
  return !!surfaceMotionForSprite(sprite);
}
export function fishSpeciesSizeScale(sprite?: FishSprite) {
  if (!sprite) return 1;
  if (['snail', 'apple-snail', 'shrimp'].includes(sprite.atlas)) return 0.38;
  if (sprite.atlas.startsWith('guppy-')) return 0.6;
  if (['platy', 'molly', 'glo-tetra', 'cory', 'betta'].includes(sprite.atlas)) return 0.75;
  return 1;
}
export function fishVisualStatus(name?: string, category?: string): 'specific' | 'generic' | 'missing' {
  const sprite = fishSprite(name, category);
  return !sprite ? 'missing' : sprite.generic ? 'generic' : 'specific';
}
