import type { Deck } from './decks';

type StatsCard = { typeLine: string; manaValue: number };
export function getDeckStats(deck: Deck, cards: ReadonlyMap<number, StatsCard>) {
  let total = 0, creatures = 0, spells = 0, lands = 0, unavailable = 0, costTotal = 0, costCopies = 0;
  const buckets = new Map(Array.from({ length: 8 }, (_, cost) => [cost, { cost, creatures: 0, spells: 0, total: 0 }]));
  for (const entry of deck.cards) {
    total += entry.quantity;
    const card = cards.get(entry.arenaId);
    if (!card) { unavailable += entry.quantity; continue; }
    // Classify the front face, and give lands priority over other card types.
    const types = card.typeLine.split(' // ')[0].split(' — ')[0];
    if (/\bLand\b/.test(types)) { lands += entry.quantity; continue; }
    const creature = /\bCreature\b/.test(types);
    if (creature) creatures += entry.quantity;
    else spells += entry.quantity;
    if (!Number.isFinite(card.manaValue) || card.manaValue < 0) continue;
    costTotal += card.manaValue * entry.quantity;
    costCopies += entry.quantity;
    const cost = Math.min(7, card.manaValue);
    const bucket = buckets.get(cost) ?? { cost, creatures: 0, spells: 0, total: 0 };
    bucket[creature ? 'creatures' : 'spells'] += entry.quantity;
    bucket.total += entry.quantity;
    buckets.set(cost, bucket);
  }
  return { total, creatures, spells, lands, unavailable, average: costCopies ? costTotal / costCopies : null,
    curve: [...buckets.values()].sort((a, b) => a.cost - b.cost) };
}
