import type { Card, Collection } from './collection';
import { normalizeScryfallCard } from './scryfall-card.mjs';

export const MAX_COLLECTION_BYTES = 5_000_000;

export async function resolveCollection(entries: Ownership[], existing: Card[], signal: AbortSignal, progress: (done: number, total: number) => void): Promise<Card[]> {
  const catalog = new Map(existing.map(card => [card.arenaId, card]));
  const missing = entries.filter(entry => entry.owned > 0 && !catalog.has(entry.arenaId));
  progress(0, missing.length);
  for (const [index, entry] of missing.entries()) {
    signal.throwIfAborted();
    // Keep requests sequential and below Scryfall's rate limit.
    if (index) await new Promise(resolve => setTimeout(resolve, 150));
    signal.throwIfAborted();
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(abort, 20_000);
    try {
      const response = await fetch(`https://api.scryfall.com/cards/arena/${entry.arenaId}`, { signal: controller.signal, headers: { Accept: 'application/json' } });
      if (response.status !== 404) {
        if (!response.ok) throw new Error('Card lookup is unavailable. Try again later; your collection has not changed.');
        const card = await response.json() as Record<string, unknown>;
        if (card.arena_id !== entry.arenaId || typeof card.name !== 'string' || typeof card.type_line !== 'string' || typeof card.id !== 'string')
          throw new Error('Card lookup returned unexpected data. Your collection has not changed.');
        catalog.set(entry.arenaId, normalizeScryfallCard(card, entry.owned) as Card);
      }
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
    }
    progress(index + 1, missing.length);
  }
  signal.throwIfAborted();
  return [...catalog.values()];
}
export type Ownership = { arenaId: number; owned: number };
export type CollectionSnapshot = { version: 1; revision: string; importedAt: string; fileName: string; entries: Ownership[]; catalog: Card[] };

export function parseCollectionUpload(raw: string): Ownership[] {
  if (new TextEncoder().encode(raw).length > MAX_COLLECTION_BYTES) throw new Error('Choose a collection JSON file smaller than 5 MB.');
  let data;
  try { data = JSON.parse(raw.replace(/^\uFEFF/, '')); } catch { throw new Error('This file is not valid JSON. Your collection has not changed.'); }
  const rows = Array.isArray(data) ? data : data?.cards;
  if (!Array.isArray(rows) || rows.length > 50_000) throw new Error('Expected a cards array with grpId and owned values (maximum 50,000 entries).');
  const seen = new Set<number>();
  let total = 0;
  return rows.map((row, index) => {
    const arenaId = row?.grpId ?? row?.arenaId;
    if (!Number.isSafeInteger(arenaId) || arenaId <= 0 || !Number.isSafeInteger(row?.owned) || row.owned < 0)
      throw new Error(`Card ${index + 1} needs a positive Arena ID and a nonnegative whole-number owned count.`);
    if (seen.has(arenaId)) throw new Error(`Arena ID ${arenaId} appears more than once. Remove the duplicate and try again.`);
    seen.add(arenaId); total += row.owned;
    if (!Number.isSafeInteger(total)) throw new Error('The collection total is too large.');
    return { arenaId, owned: row.owned };
  });
}

export function collectionFromSnapshot(snapshot: CollectionSnapshot): { collection: Collection; catalog: Card[] } {
  const quantities = new Map(snapshot.entries.map(entry => [entry.arenaId, entry.owned]));
  const catalog = snapshot.catalog.map(card => ({ ...card, owned: quantities.get(card.arenaId) ?? 0 }));
  const known = new Set(catalog.map(card => card.arenaId));
  const owned = snapshot.entries.filter(entry => entry.owned > 0);
  return {
    catalog,
    collection: {
      generatedAt: snapshot.importedAt, sourceUpdatedAt: snapshot.importedAt,
      totalUnique: owned.length, totalOwned: owned.reduce((sum, entry) => sum + entry.owned, 0),
      missingArenaIds: owned.filter(entry => !known.has(entry.arenaId)).map(entry => entry.arenaId),
      cards: catalog.filter(card => card.owned > 0),
    },
  };
}
