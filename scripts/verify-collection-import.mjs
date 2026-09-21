import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseCollectionUpload, collectionFromSnapshot, resolveCollection } from '../lib/collection-import.ts';

const {cards}=JSON.parse(await readFile(new URL('../public/data/cards.json',import.meta.url),'utf8'));
const forest=cards.find(c=>c.name==='Forest');
const elves=cards.find(c=>c.name==='Llanowar Elves');
assert.deepEqual(parseCollectionUpload('\uFEFF{"cards":[{"grpId":1,"owned":24}]}'),[{arenaId:1,owned:24}]);
assert.deepEqual(parseCollectionUpload('[{"arenaId":1,"owned":0}]'),[{arenaId:1,owned:0}]);
assert.deepEqual(parseCollectionUpload('{"cards":[]}'),[]);
for(const raw of ['broken','{}','{"cards":null}','{"cards":[{"grpId":1,"owned":-1}]}','{"cards":[{"grpId":"1","owned":2}]}','{"cards":[{"grpId":1,"owned":1.2}]}','{"cards":[{"grpId":1,"owned":1},{"arenaId":1,"owned":2}]}'])assert.throws(()=>parseCollectionUpload(raw));
const snapshot={version:1,revision:'test',importedAt:new Date().toISOString(),fileName:'new.json',entries:[{arenaId:forest.arenaId,owned:2},{arenaId:9999999,owned:3}],catalog:[forest,elves]};
const view=collectionFromSnapshot(snapshot);
assert.equal(view.collection.cards.length,1);
assert.equal(view.collection.totalOwned,5);
assert.equal(view.collection.totalUnique,2);
assert.deepEqual(view.collection.missingArenaIds,[9999999]);
assert.equal(view.catalog.find(c=>c.arenaId===elves.arenaId).owned,0);
assert.equal(view.catalog.find(c=>c.arenaId===elves.arenaId).image,elves.image);
assert.notEqual(view.catalog[0],forest,'Do not mutate original metadata');
const originalFetch=globalThis.fetch;
const requested=[];
try {
  globalThis.fetch=async(url,options)=>{
    requested.push({url,options});
    if(url.endsWith('/9999999'))return new Response('{}',{status:404});
    return Response.json({arena_id:9999998,id:'new-card',name:'New land',type_line:'Basic Land — Forest',cmc:0,set:'tst',set_name:'Test',set_type:'expansion',collector_number:'1',rarity:'common',lang:'en',released_at:'2026-01-01',layout:'normal',border_color:'black',frame:'2015',scryfall_uri:'https://scryfall.com',image_uris:{normal:forest.image}});
  };
  const result=await resolveCollection([{arenaId:forest.arenaId,owned:1},{arenaId:9999998,owned:2},{arenaId:9999999,owned:3}],cards,new AbortController().signal,()=>{});
  assert.equal(requested.length,2,'Known metadata never triggers a lookup');
  assert.equal(result.length,cards.length+1);
  assert.equal(result.find(c=>c.arenaId===9999998).name,'New land');
  assert.ok(requested.every(r=>!r.options.body&&r.url.startsWith('https://api.scryfall.com/cards/arena/')),'Only Arena IDs are sent');
  globalThis.fetch=async()=>new Response('{}',{status:503});
  await assert.rejects(()=>resolveCollection([{arenaId:9999998,owned:2}],cards,new AbortController().signal,()=>{}),/unavailable/);
  const controller=new AbortController();controller.abort();
  await assert.rejects(()=>resolveCollection([{arenaId:9999998,owned:2}],cards,controller.signal,()=>{}),{name:'AbortError'});
} finally {globalThis.fetch=originalFetch;}
console.log('PASS: validation, ownership replacement, retained deck metadata, missing IDs, cached/limited lookups, failures and cancellation.');
