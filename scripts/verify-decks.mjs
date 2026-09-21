import assert from 'node:assert/strict';
import { getDeckStats } from '../lib/deck-stats.ts';
import { cardCopyLimit, changeQuantity, countCardCopies, emptyLibrary, isBasicLand, limitDeckLibrary, mergeDeckImport, newDeck, parseDeckLibrary } from '../lib/decks.ts';

const first = newDeck();
const twoCopies = changeQuantity(first, 123, 2);
assert.equal(first.cards.length, 0, 'Updates must not mutate previous saved data');
assert.deepEqual(twoCopies.cards, [{ arenaId: 123, quantity: 2 }]);
assert.equal(changeQuantity(twoCopies, 123, -2).cards.length, 0);
assert.equal(changeQuantity(twoCopies, 123, 2000).cards[0].quantity, 4);
const names = new Map([[123, 'Example card'], [456, 'Example card']]);
const printings = changeQuantity(twoCopies, 456, 4, names);
assert.equal(countCardCopies(printings, 123, names), 4);
assert.equal(printings.cards.find(entry => entry.arenaId === 456).quantity, 2);
assert.equal(countCardCopies(changeQuantity(printings, 456, 1, names), 456, names), 4);
const library = { version: 1, activeDeckId: first.id, decks: [twoCopies] };
assert.deepEqual(parseDeckLibrary(JSON.stringify(library)), library);
assert.deepEqual(parseDeckLibrary(JSON.stringify(emptyLibrary())), emptyLibrary());
for (const patch of [{version:2}, {activeDeckId:'missing'}, {decks:[{...first,cards:[{arenaId:123,quantity:-1}]}]}, {decks:[{...first,cards:[{arenaId:123,quantity:1.5}]}]}, {decks:[{...first,cards:[{arenaId:123,quantity:1},{arenaId:123,quantity:1}]}]}, {decks:[first,first]}, {decks:[{...first,name:1}]}]) {
  assert.throws(() => parseDeckLibrary(JSON.stringify({...library,...patch})));
}
assert.throws(() => parseDeckLibrary('{broken'));
const merged = mergeDeckImport(library, library);
assert.equal(merged.decks.length, 2);
assert.notEqual(merged.decks[0].id, merged.decks[1].id);
assert.deepEqual(merged.decks[1].cards, twoCopies.cards);
assert.equal(merged.activeDeckId, merged.decks[1].id);
assert.equal(library.decks.length, 1);
const legacy = {...library, decks:[{...first, cards:[{arenaId:123,quantity:6},{arenaId:456,quantity:2}]}]};
assert.equal(parseDeckLibrary(JSON.stringify(legacy)).decks[0].cards[0].quantity, 6, 'Legacy data stays readable');
assert.deepEqual(limitDeckLibrary(legacy, names).decks[0].cards, [{arenaId:123,quantity:4}]);
assert.equal(legacy.decks[0].cards[0].quantity, 6, 'Migration must not mutate the original data');
assert.deepEqual(mergeDeckImport(emptyLibrary(),legacy,names).decks[0].cards, [{arenaId:123,quantity:4}]);
for (const typeLine of ['Basic Land — Forest', 'Basic Snow Land — Island', 'Basic Land']) {
  assert.equal(isBasicLand(typeLine), true, `${typeLine} has the Basic supertype`);
}
for (const typeLine of ['Land — Forest Island', 'Legendary Land', 'Snow Land', 'Land Creature — Forest Dryad', 'Creature — Basic', 'Land // Basic Land — Forest']) {
  assert.equal(isBasicLand(typeLine), false, `${typeLine} is not a basic land card`);
}
const landNames = new Map([[1,'Forest'],[2,'Forest'],[3,'Snow-Covered Island'],[4,'Wastes'],[5,'Breeding Pool'],[6,'Breeding Pool']]);
const basicLands = new Set([1,2,3,4]);
assert.equal(cardCopyLimit(1,basicLands),Infinity);
assert.equal(cardCopyLimit(5,basicLands),4);
let landDeck = changeQuantity(first,1,24,landNames,basicLands);
landDeck = changeQuantity(landDeck,2,12,landNames,basicLands);
assert.equal(countCardCopies(landDeck,1,landNames),36,'Basic lands are unlimited across printings');
landDeck = changeQuantity(landDeck,3,20,landNames,basicLands);
landDeck = changeQuantity(landDeck,4,1000,landNames,basicLands);
assert.equal(landDeck.cards.find(c=>c.arenaId===4).quantity,1000,'No arbitrary basic-land cap');
landDeck = changeQuantity(landDeck,5,3,landNames,basicLands);
landDeck = changeQuantity(landDeck,6,3,landNames,basicLands);
assert.equal(countCardCopies(landDeck,5,landNames),4,'Nonbasic lands share the four-copy cap across printings');
assert.equal(changeQuantity(landDeck,1,-1,landNames,basicLands).cards.find(c=>c.arenaId===1).quantity,23);
const landLibrary = {...library,decks:[landDeck]};
assert.deepEqual(parseDeckLibrary(JSON.stringify(landLibrary)),landLibrary);
assert.strictEqual(limitDeckLibrary(landLibrary,new Map(),new Set()),landLibrary,'Do not cap cards while metadata is loading');
assert.strictEqual(limitDeckLibrary(landLibrary,landNames,basicLands),landLibrary,'Valid basic land counts survive reload');
assert.deepEqual(mergeDeckImport(emptyLibrary(),landLibrary,landNames,basicLands).decks[0].cards,landDeck.cards,'Imported basic lands are preserved');
const overLimitLands = {...library,decks:[{...first,cards:[{arenaId:1,quantity:24},{arenaId:5,quantity:3},{arenaId:6,quantity:4},{arenaId:999,quantity:20}]}]};
assert.deepEqual(limitDeckLibrary(overLimitLands,landNames,basicLands).decks[0].cards,[{arenaId:1,quantity:24},{arenaId:5,quantity:3},{arenaId:6,quantity:1},{arenaId:999,quantity:20}]);
assert.equal(changeQuantity(overLimitLands.decks[0],999,-1,landNames,basicLands).cards.find(c=>c.arenaId===999).quantity,19,'Removing an unresolved card only removes the requested amount');
assert.throws(()=>parseDeckLibrary(JSON.stringify({...library,decks:[{...first,cards:[{arenaId:1,quantity:Number.MAX_SAFE_INTEGER+1}]}]})));
const statsDeck = {...first,cards:[{arenaId:1,quantity:4},{arenaId:2,quantity:3},{arenaId:3,quantity:2},{arenaId:4,quantity:1},{arenaId:5,quantity:2},{arenaId:6,quantity:1},{arenaId:7,quantity:1}]};
const statsCards = new Map([[1,{typeLine:'Creature — Elf',manaValue:1}],[2,{typeLine:'Basic Land — Forest',manaValue:0}],[3,{typeLine:'Instant',manaValue:2}],[4,{typeLine:'Artifact Creature — Golem',manaValue:8}],[5,{typeLine:'Artifact',manaValue:0}],[6,{typeLine:'Land Creature — Dryad',manaValue:0}]]);
const stats = getDeckStats(statsDeck,statsCards);
assert.deepEqual([stats.total,stats.creatures,stats.spells,stats.lands,stats.unavailable],[14,5,4,4,1]);
assert.equal(stats.curve.find(b=>b.cost===0).total,2,'Zero-cost spells count, lands do not');
assert.equal(stats.curve.find(b=>b.cost===1).total,4,'Curve is weighted by copies');
assert.equal(stats.curve.find(b=>b.cost===7).creatures,1,'Seven-plus bucket includes expensive creatures');
assert.equal(stats.average,16/9);
assert.equal(getDeckStats(first,statsCards).average,null);
console.log('Deck checks passed: Standard land copy limits, cross-printing counts, delayed metadata, persistence, validation, imports, and deck statistics.');
