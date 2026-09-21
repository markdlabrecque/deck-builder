import { isDeckFormat, type DeckFormat } from './formats.ts';

export const DECK_STORAGE_KEY = 'vault.decks.v1';
export const MAX_QUANTITY = 4;
export type CardNames = ReadonlyMap<number, string>;
export type BasicLandIds = ReadonlySet<number>;
export type DeckEntry = { arenaId: number; quantity: number };
export type Deck = { id: string; name: string; format?: DeckFormat; cards: DeckEntry[]; updatedAt: string };
export type DeckLibrary = { version: 1; activeDeckId: string | null; decks: Deck[] };
export const emptyLibrary = (): DeckLibrary => ({ version: 1, activeDeckId: null, decks: [] });
export const deckName = (deck: Deck) => deck.name.trim() || 'Untitled deck';
export const deckSize = (deck: Deck) => deck.cards.reduce((total, card) => total + card.quantity, 0);
export const newDeck = (): Deck => ({ id: makeDeckId(), name: 'Untitled deck', format: 'standard', cards: [], updatedAt: new Date().toISOString() });

// Works on local-network HTTP previews as well as HTTPS (randomUUID needs HTTPS).
export function makeDeckId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function parseDeckLibrary(raw: string): DeckLibrary {
  if (raw.length > 2_000_000) throw new Error('Deck backup is too large (maximum 2 MB).');
  const invalid = () => { throw new Error('This is not a valid Vault deck backup. No decks were changed.'); };
  let data;
  try { data = JSON.parse(raw); } catch { return invalid(); }
  if (!data || data.version !== 1 || !Array.isArray(data.decks) || data.decks.length > 500) return invalid();
  const ids = new Set<string>();
  const decks: Deck[] = data.decks.map((deck: Deck) => {
    if (!deck || typeof deck.id !== 'string' || !deck.id || deck.id.length > 120 || ids.has(deck.id)
      || typeof deck.name !== 'string' || deck.name.length > 120 || typeof deck.updatedAt !== 'string'
      || !Number.isFinite(Date.parse(deck.updatedAt)) || !Array.isArray(deck.cards) || deck.cards.length > 2000) return invalid();
    if (deck.format !== undefined && !isDeckFormat(deck.format)) return invalid();
    ids.add(deck.id);
    const cardIds = new Set<number>();
    const cards = deck.cards.map((entry: DeckEntry) => {
      if (!entry || !Number.isSafeInteger(entry.arenaId) || entry.arenaId <= 0 || cardIds.has(entry.arenaId)
        || !Number.isSafeInteger(entry.quantity) || entry.quantity < 1) return invalid();
      cardIds.add(entry.arenaId);
      return { arenaId: entry.arenaId, quantity: entry.quantity };
    });
    return { id: deck.id, name: deck.name, ...(deck.format ? { format: deck.format } : {}), updatedAt: deck.updatedAt, cards };
  });
  if (data.activeDeckId !== null && (typeof data.activeDeckId !== 'string' || !ids.has(data.activeDeckId))) return invalid();
  return { version: 1, decks, activeDeckId: data.activeDeckId };
}

const identity = (arenaId: number, names?: CardNames) => names?.has(arenaId) ? `name:${names.get(arenaId)}` : `id:${arenaId}`;

// CR 100.2a and 205.4c: Basic is a supertype, not a land subtype.
export function isBasicLand(typeLine: string): boolean {
  const types = typeLine.split(' // ')[0].split(' — ')[0].split(/\s+/);
  return types.includes('Basic') && types.includes('Land');
}

export const cardCopyLimit = (arenaId: number, basicLands?: BasicLandIds): number => basicLands?.has(arenaId) ? Infinity : MAX_QUANTITY;

export function countCardCopies(deck: Deck, arenaId: number, names?: CardNames): number {
  return deck.cards.reduce((count, entry) => count + (identity(entry.arenaId, names) === identity(arenaId, names) ? entry.quantity : 0), 0);
}

export function limitDeckLibrary(library: DeckLibrary, names?: CardNames, basicLands?: BasicLandIds): DeckLibrary {
  let changed = false;
  const decks = library.decks.map(deck => {
    const used = new Map<string, number>();
    const cards = deck.cards.flatMap(entry => {
      // Metadata loads after storage. Preserve unresolved cards rather than
      // irreversibly capping basic lands before their types are known.
      if (names && !names.has(entry.arenaId)) return [entry];
      const key = identity(entry.arenaId, names);
      const count = used.get(key) ?? 0;
      const quantity = Math.min(entry.quantity, cardCopyLimit(entry.arenaId, basicLands) - count);
      used.set(key, count + quantity);
      if (quantity !== entry.quantity) changed = true;
      return quantity > 0 ? [{ ...entry, quantity }] : [];
    });
    return { ...deck, cards };
  });
  return changed ? { ...library, decks } : library;
}

export function changeQuantity(deck: Deck, arenaId: number, delta: number, names?: CardNames, basicLands?: BasicLandIds, copyLimit = cardCopyLimit(arenaId, basicLands)): Deck {
  const own = deck.cards.find(entry => entry.arenaId === arenaId)?.quantity ?? 0;
  const otherPrintings = countCardCopies(deck, arenaId, names) - own;
  const limit = Math.min(Number.MAX_SAFE_INTEGER, copyLimit);
  if (delta > 0 && own + otherPrintings >= limit) return deck;
  const quantity = Math.max(0, delta < 0 ? own + delta : Math.min(limit - otherPrintings, own + delta));
  const cards = deck.cards.filter(entry => entry.arenaId !== arenaId);
  if (quantity > 0) cards.push({ arenaId, quantity });
  return { ...deck, cards, updatedAt: new Date().toISOString() };
}

export function mergeDeckImport(current: DeckLibrary, imported: DeckLibrary, names?: CardNames, basicLands?: BasicLandIds): DeckLibrary {
  if (current.decks.length + imported.decks.length > 500) throw new Error('A library can contain up to 500 decks.');
  // Imports are new copies, never replacements for decks already on this device.
  const copies = limitDeckLibrary(imported, names, basicLands).decks.map(deck => ({ ...deck, id: makeDeckId() }));
  return { ...current, decks: [...current.decks, ...copies], activeDeckId: copies[0]?.id ?? current.activeDeckId };
}
