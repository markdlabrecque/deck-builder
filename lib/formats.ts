import type { Card } from './collection';

export const ARENA_FORMATS = [
  { value: 'standard', label: 'Standard', legality: 'standard' },
  { value: 'standardbo3', label: 'Traditional Standard', legality: 'standard' },
  { value: 'alchemy', label: 'Alchemy', legality: 'alchemy' },
  { value: 'alchemybo3', label: 'Traditional Alchemy', legality: 'alchemy' },
  { value: 'pioneer', label: 'Pioneer', legality: 'pioneer' },
  { value: 'pioneerbo3', label: 'Traditional Pioneer', legality: 'pioneer' },
  { value: 'historic', label: 'Historic', legality: 'historic' },
  { value: 'historicbo3', label: 'Traditional Historic', legality: 'historic' },
  { value: 'timeless', label: 'Timeless', legality: 'timeless' },
  { value: 'timelessbo3', label: 'Traditional Timeless', legality: 'timeless' },
] as const;
export type DeckFormat = typeof ARENA_FORMATS[number]['value'];
export type FormatCard = Pick<Card, 'name' | 'legalities' | 'games'>;
export const isDeckFormat = (value: unknown): value is DeckFormat => ARENA_FORMATS.some(format => format.value === value);
export const formatLabel = (value?: DeckFormat) => ARENA_FORMATS.find(format => format.value === value)?.label ?? 'Choose a format';

// Wizards' Arena-only Best-of-One exceptions, checked September 2026.
// https://magic.wizards.com/en/banned-restricted-list
const BO1_BANS: Partial<Record<DeckFormat, readonly string[]>> = {
  standard: ['Leyline of Resonance'], pioneer: ["Tibalt's Trickery"],
};
export function cardFormatStatus(card: FormatCard | undefined, format?: DeckFormat): string {
  if (!format) return 'legal'; // Preserve legacy decks until a format is chosen.
  if (!card || !card.games.includes('arena')) return 'unavailable';
  if (BO1_BANS[format]?.includes(card.name)) return 'banned';
  const key = ARENA_FORMATS.find(item => item.value === format)!.legality;
  return card.legalities[key] ?? 'unknown';
}
export function isLegalForFormat(card: FormatCard | undefined, format?: DeckFormat): boolean {
  const status = cardFormatStatus(card, format);
  return status === 'legal' || status === 'restricted';
}
export function formatCopyLimit(card: FormatCard | undefined, format: DeckFormat | undefined, normalLimit: number): number {
  return cardFormatStatus(card, format) === 'restricted' ? 1 : normalLimit;
}
