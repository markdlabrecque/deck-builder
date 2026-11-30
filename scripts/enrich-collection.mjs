import { createInterface } from 'node:readline';
import { normalizeScryfallCard } from '../lib/scryfall-card.mjs';
import { Readable } from 'node:stream';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const ROOT = new URL('../', import.meta.url);
const inputPath = process.env.MTGA_COLLECTION_INPUT || new URL('data/mtga-collection.json', ROOT);
const outputPath = process.env.MTGA_CARDS_OUTPUT || new URL('public/data/cards.json', ROOT);
const source = JSON.parse((await readFile(inputPath, 'utf8')).replace(/^\uFEFF/, ''));
const owned = new Map(source.cards.map((card) => [Number(card.grpId), Number(card.owned)]));

console.log(`Looking up ${owned.size.toLocaleString()} Arena card IDs in Scryfall bulk data…`);
const manifestResponse = await fetch('https://api.scryfall.com/bulk-data', {
  headers: { Accept: 'application/json', 'User-Agent': 'ArenaViewer/1.0 (local collection viewer)' },
});
if (!manifestResponse.ok) throw new Error(`Scryfall bulk manifest failed: ${manifestResponse.status}`);
const manifest = await manifestResponse.json();
const bulk = manifest.data.find((entry) => entry.type === 'default_cards');
if (!bulk?.jsonl_download_uri) throw new Error('Scryfall default-cards JSONL export was not found.');

const response = await fetch(bulk.jsonl_download_uri, {
  headers: { Accept: 'application/gzip', 'User-Agent': 'ArenaViewer/1.0 (local collection viewer)' },
});
if (!response.ok || !response.body) throw new Error(`Scryfall bulk download failed: ${response.status}`);

const lines = createInterface({
  input: Readable.fromWeb(response.body.pipeThrough(new DecompressionStream('gzip'))),
  crlfDelay: Infinity,
});
const cards = [];
const foundArenaIds = new Set();
for await (const line of lines) {
  if (!line) continue;
  const card = JSON.parse(line);
  if (!owned.has(card.arena_id) || foundArenaIds.has(card.arena_id)) continue;
  foundArenaIds.add(card.arena_id);
  cards.push(normalizeScryfallCard(card, owned.get(card.arena_id)));
}

cards.sort((a, b) => a.name.localeCompare(b.name));
const missing = [...owned.keys()].filter((id) => !foundArenaIds.has(id));
const output = {
  generatedAt: new Date().toISOString(),
  sourceUpdatedAt: bulk.updated_at,
  source: 'Scryfall Default Cards bulk data',
  totalUnique: cards.length,
  totalOwned: cards.reduce((sum, card) => sum + card.owned, 0),
  missingArenaIds: missing,
  cards,
};

await mkdir(new URL('public/data/', ROOT), { recursive: true });
await writeFile(outputPath, JSON.stringify(output));
console.log(`Wrote ${cards.length.toLocaleString()} cards; ${missing.length} Arena IDs were not present in Scryfall.`);
