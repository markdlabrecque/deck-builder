export type Card = {
  arenaId: number; owned: number; id: string; name: string;
  image: string | null; imageSmall: string | null; imagePng: string | null;
  manaCost: string; manaValue: number; typeLine: string; oracleText: string;
  power: string | null; toughness: string | null; loyalty: string | null; defense: string | null;
  colors: string[]; colorIdentity: string[]; rarity: string; set: string; setName: string;
  setType: string; collectorNumber: string; artist: string | null; keywords: string[];
  legalities: Record<string, string>; games: string[]; finishes: string[]; layout: string;
  borderColor: string; frame: string; frameEffects: string[]; lang: string; releasedAt: string;
  promoTypes: string[]; producedMana: string[]; flavorText: string | null; scryfallUri: string;
  prices: Record<string, string | null>;
  foil: boolean; nonfoil: boolean; promo: boolean; reprint: boolean; variation: boolean;
  fullArt: boolean; textless: boolean; booster: boolean; reserved: boolean; gameChanger: boolean;
  digital: boolean; storySpotlight: boolean; oversized: boolean;
};

export type Collection = {
  generatedAt: string; sourceUpdatedAt: string; totalUnique: number; totalOwned: number;
  missingArenaIds: number[]; cards: Card[];
};
export const COLOR_OPTIONS = [
  { value: 'W', label: 'White' }, { value: 'U', label: 'Blue' },
  { value: 'B', label: 'Black' }, { value: 'R', label: 'Red' },
  { value: 'G', label: 'Green' }, { value: 'C', label: 'Colorless' },
];
export const CARD_TYPES = ['Creature', 'Instant', 'Sorcery', 'Artifact', 'Enchantment', 'Planeswalker', 'Land', 'Battle'];
export const RARITIES = ['common', 'uncommon', 'rare', 'mythic'];
export const PROPERTY_OPTIONS = [
  ['legendary', 'Legendary'], ['fullArt', 'Full art'], ['digital', 'Digital only'], ['reprint', 'Reprint'], ['promo', 'Promo'],
  ['foil', 'Foil available'], ['nonfoil', 'Nonfoil available'], ['textless', 'Textless'],
  ['booster', 'In boosters'], ['gameChanger', 'Game changer'], ['reserved', 'Reserved list'],
  ['storySpotlight', 'Story spotlight'], ['variation', 'Variation'], ['oversized', 'Oversized'],
] as const;
export const TEXT_FILTERS = {
  subtype: 'Subtype', setName: 'Set', keyword: 'Keyword', oracle: 'Rules text', artist: 'Artist',
  format: 'Format', legality: 'Legality', owned: 'Copies owned',
  manaMin: 'Mana ≥', manaMax: 'Mana ≤', powerMin: 'Power ≥', powerMax: 'Power ≤',
  toughnessMin: 'Toughness ≥', toughnessMax: 'Toughness ≤', loyaltyMin: 'Loyalty ≥', loyaltyMax: 'Loyalty ≤',
  priceMin: 'USD ≥', priceMax: 'USD ≤', releasedAfter: 'Released since', releasedBefore: 'Released until',
  layout: 'Layout', setType: 'Set type', finish: 'Finish', borderColor: 'Border', game: 'Game',
  frame: 'Frame', frameEffect: 'Frame effect', promoType: 'Promo type', producedMana: 'Produces mana',
  lang: 'Language', collectorNumber: 'Collector no.', arenaId: 'Arena ID',
};
export type TextFilter = keyof typeof TEXT_FILTERS;
export type Filters = Record<TextFilter, string> & {
  colors: string[]; rarities: string[]; types: string[]; properties: string[];
  colorSource: 'colors' | 'colorIdentity'; colorMode: 'any' | 'all' | 'exact' | 'within';
};
export const EMPTY_FILTERS: Filters = {
  ...Object.fromEntries(Object.keys(TEXT_FILTERS).map((key) => [key, ''])) as Record<TextFilter, string>,
  colors: [], rarities: [], types: [], properties: [], colorSource: 'colors', colorMode: 'any',
};
export const SORT_OPTIONS = [
  ['name', 'Name'], ['manaValue', 'Mana value'], ['rarity', 'Rarity'], ['owned', 'Copies owned'],
  ['releasedAt', 'Release date'], ['setName', 'Set'], ['price', 'Paper price'],
  ['power', 'Power'], ['toughness', 'Toughness'],
] as const;
export type SortKey = typeof SORT_OPTIONS[number][0];
const FORMAT_NAMES: Record<string, string> = { standardbrawl: 'Standard Brawl', competitivebrawl: 'Competitive Brawl', paupercommander: 'Pauper Commander', oldschool: 'Old School', predh: 'PreDH', mtgo: 'MTGO', en: 'English', modal_dfc: 'Modal double-faced' };
export const labelFor = (value: string) => FORMAT_NAMES[value] ?? value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
const contains = (value: string | null | undefined, query: string) => !query || (value ?? '').toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
const numeric = (value: string | number | null | undefined): number | null => {
  if (value == null || String(value).trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};
const inRange = (value: string | number | null | undefined, min: string, max: string) => {
  if (!min && !max) return true;
  const number = numeric(value);
  return number !== null && (!min || number >= Number(min)) && (!max || number <= Number(max));
};

export function matchesColors(cardColors: string[], selected: string[], mode: Filters['colorMode']) {
  if (!selected.length) return true;
  const colored = selected.filter((color) => color !== 'C');
  if (cardColors.length === 0) return selected.includes('C') || mode === 'within';
  if (!colored.length) return false;
  if (mode === 'any') return colored.some((color) => cardColors.includes(color));
  if (mode === 'within') return cardColors.every((color) => colored.includes(color));
  if (selected.includes('C')) return false;
  return colored.every((color) => cardColors.includes(color)) && (mode !== 'exact' || cardColors.length === colored.length);
}

export function filterCards(cards: Card[], query: string, filters: Filters): Card[] {
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return cards.filter((card) => {
    const text = [card.name, card.typeLine, card.oracleText, card.setName, card.set, card.artist, card.arenaId, card.collectorNumber].join(' ').toLocaleLowerCase();
    if (!words.every((word) => text.includes(word)) || !matchesColors(card[filters.colorSource], filters.colors, filters.colorMode)) return false;
    if (filters.rarities.length && !filters.rarities.includes(card.rarity)) return false;
    const types = card.typeLine.split(' // ').flatMap((face) => face.split(' — ')[0].split(' '));
    if (filters.types.length && !filters.types.some((type) => types.includes(type))) return false;
    if (!contains(card.typeLine.split(' // ').map((face) => face.split(' — ')[1] ?? '').join(' '), filters.subtype)) return false;
    if (!contains(card.oracleText, filters.oracle) || !contains(card.setName, filters.setName) || !contains(card.artist, filters.artist)) return false;
    if (filters.keyword && !card.keywords.some((value) => contains(value, filters.keyword))) return false;
    if (filters.format && card.legalities[filters.format] !== (filters.legality || 'legal')) return false;
    if (filters.owned && !(filters.owned === '4+' ? card.owned >= 4 : filters.owned === '<4' ? card.owned < 4 : card.owned === Number(filters.owned))) return false;
    if (!inRange(card.manaValue, filters.manaMin, filters.manaMax) || !inRange(card.power, filters.powerMin, filters.powerMax) || !inRange(card.toughness, filters.toughnessMin, filters.toughnessMax) || !inRange(card.loyalty, filters.loyaltyMin, filters.loyaltyMax) || !inRange(card.prices.usd, filters.priceMin, filters.priceMax)) return false;
    if ((filters.releasedAfter && card.releasedAt < filters.releasedAfter) || (filters.releasedBefore && card.releasedAt > filters.releasedBefore)) return false;
    for (const key of ['layout', 'setType', 'borderColor', 'frame', 'lang'] as const) {
      if (filters[key] && card[key] !== filters[key]) return false;
    }
    for (const [filter, field] of [['finish', 'finishes'], ['game', 'games'], ['frameEffect', 'frameEffects'], ['promoType', 'promoTypes'], ['producedMana', 'producedMana']] as const) {
      if (filters[filter] && !card[field].includes(filters[filter])) return false;
    }
    if (filters.collectorNumber && card.collectorNumber.toLowerCase() !== filters.collectorNumber.trim().toLowerCase()) return false;
    if (filters.arenaId && String(card.arenaId) !== filters.arenaId.trim()) return false;
    return filters.properties.every((property) => property === 'legendary' ? types.includes('Legendary') : Boolean(card[property as keyof Card]));
  });
}

export function sortCards(cards: Card[], key: SortKey, direction: 'asc' | 'desc') {
  const sign = direction === 'asc' ? 1 : -1;
  return [...cards].sort((a, b) => {
    let comparison = 0;
    if (['price', 'power', 'toughness', 'manaValue', 'owned', 'rarity'].includes(key)) {
      const getValue = (card: Card) => key === 'price' ? numeric(card.prices.usd) : key === 'rarity' ? RARITIES.indexOf(card.rarity) : numeric(card[key as 'power' | 'toughness' | 'manaValue' | 'owned']);
      const x = getValue(a); const y = getValue(b);
      if (x === null && y !== null) return 1;
      if (y === null && x !== null) return -1;
      comparison = x === null || y === null ? 0 : x - y;
    } else comparison = a[key as 'name' | 'releasedAt' | 'setName'].localeCompare(b[key as 'name' | 'releasedAt' | 'setName'], undefined, { numeric: true });
    return sign * comparison || a.name.localeCompare(b.name) || a.arenaId - b.arenaId;
  });
}
export const unique = (cards: Card[], getter: (card: Card) => string | string[] | null) => [...new Set(cards.flatMap((card) => getter(card) ?? []).filter(Boolean))].sort((a, b) => a.localeCompare(b));
