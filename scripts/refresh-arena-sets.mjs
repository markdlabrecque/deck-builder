import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { mkdir, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const headers = { Accept: 'application/json', 'User-Agent': 'ArenaViewer/1.0 (local collection viewer)' };
// Verified against Wizards' Standard format page, September 2026.
// Arena uses Through the Omenpaths rather than Spider-Man.
const standard = new Set(['woe','lci','mkm','otj','big','blb','dsk','fdn','dft','tdm','fin','eoe','om1','tla','ecl','tmt','sos','msh','hob']);
async function get(url) {
  const response = await fetch(url, { headers });
  if (!response.ok) throw new Error(`Download failed (${response.status}): ${url}`);
  return response;
}
const sets = (await (await get('https://api.scryfall.com/sets')).json()).data;
await new Promise(resolve => setTimeout(resolve, 150));
const manifest = await (await get('https://api.scryfall.com/bulk-data')).json();
const bulk = manifest.data.find(item => item.type === 'default_cards');
if (!bulk?.jsonl_download_uri) throw new Error('Default Cards JSONL export not available.');
const response = await get(bulk.jsonl_download_uri);
const lines = createInterface({ input: Readable.fromWeb(response.body.pipeThrough(new DecompressionStream('gzip'))), crlfDelay: Infinity });
const arenaSets = new Map();
let scanned=0;
for await (const line of lines) {
  if (!line) continue;
  const card=JSON.parse(line);
  if (++scanned%50000===0) console.log(`Scanned ${scanned} printings…`);
  if (!card.games?.includes('arena') || /token|emblem/.test(card.layout)) continue;
  arenaSets.set(card.set,(arenaSets.get(card.set)||0)+1);
}
// Include the official Arena Standard reskin when Scryfall omits its Arena flag.
const today=new Date().toISOString().slice(0,10);
const rows=sets.filter(set=>(arenaSets.has(set.code)||standard.has(set.code))&&set.released_at<=today).map(set=>({
  code:set.code, name:set.name, releasedAt:set.released_at, standard:standard.has(set.code),
  arenaCards:arenaSets.get(set.code)??null, icon:`/set-icons/${set.code}.svg`, sourceIcon:set.icon_svg_uri,
})).sort((a,b)=>b.releasedAt.localeCompare(a.releasedAt)||a.name.localeCompare(b.name));
await mkdir(new URL('public/set-icons/',root),{recursive:true});
for(let i=0;i<rows.length;i+=6) {
  await Promise.all(rows.slice(i,i+6).map(async row=>{
    const response=await get(row.sourceIcon);
    const svg=await response.text();
    if(!svg.includes('<svg'))throw new Error(`Invalid icon for ${row.code}`);
    await writeFile(new URL(`public/set-icons/${row.code}.svg`,root),svg);
  }));
}
const data={updatedAt:new Date().toISOString(),sourceUpdatedAt:bulk.updated_at,standardSource:'https://magic.wizards.com/en/formats/standard',sets:rows.map(({sourceIcon,...row})=>row)};
await writeFile(new URL('public/data/arena-sets.json',root),JSON.stringify(data,null,2)+'\n');
console.log(`Saved ${rows.length} Arena sets and icons; ${rows.filter(row=>row.standard).length} Standard sets.`);
