import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { setTimeout } from 'node:timers/promises';

// Cache the exact Scryfall artwork used by this collection; no runtime API calls.
const root = new URL('../', import.meta.url);
const headers = { 'User-Agent': 'ArenaViewer/1.0', Accept: 'application/json' };
const response = await fetch('https://api.scryfall.com/symbology', { headers });
if (!response.ok) throw new Error(`Symbol index: ${response.status}`);
const { data } = await response.json();
const collection = JSON.parse(await readFile(new URL('public/data/cards.json', root), 'utf8'));
const needed = new Set(['{W}', '{U}', '{B}', '{R}', '{G}', '{C}', ...collection.cards.flatMap(card => card.manaCost.match(/\{[^}]+\}/g) ?? [])]);
const manifest = {};
await mkdir(new URL('public/symbols/', root), { recursive: true });
for (const token of [...needed].sort()) {
  const symbol = data.find(item => item.symbol === token);
  if (!symbol?.svg_uri) throw new Error(`Missing artwork for ${token}`);
  const source = new URL(symbol.svg_uri);
  if (source.protocol !== 'https:' || source.hostname !== 'svgs.scryfall.io') throw new Error(`Unexpected symbol source: ${source}`);
  const name = token.slice(1, -1).replaceAll('/', '-');
  if (!/^[A-Za-z0-9-]+$/.test(name)) throw new Error(`Unsupported symbol filename: ${name}`);
  await setTimeout(100);
  const asset = await fetch(source, { headers: { ...headers, Accept: 'image/svg+xml' } });
  if (!asset.ok) throw new Error(`${token}: ${asset.status}`);
  const svg = await asset.text();
  if (!svg.includes('<svg')) throw new Error(`Invalid SVG for ${token}`);
  await writeFile(new URL(`public/symbols/${name}.svg`, root), svg);
  manifest[token] = { src: `/symbols/${name}.svg`, label: symbol.english };
}
await writeFile(new URL('lib/mana-symbols.json', root), JSON.stringify(manifest, null, 2) + '\n');
console.log(`Cached ${needed.size} mana symbols in ${fileURLToPath(new URL('public/symbols/', root))}`);
