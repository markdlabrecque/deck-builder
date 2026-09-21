import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { EMPTY_FILTERS, filterCards, matchesColors, sortCards } from '../lib/collection.ts';

const { cards } = JSON.parse(await readFile(new URL('../public/data/cards.json', import.meta.url), 'utf8'));
assert.equal(filterCards(cards, '', EMPTY_FILTERS).length, cards.length);
assert.equal(matchesColors(['U', 'G'], ['U'], 'exact'), false);
assert.equal(matchesColors(['U', 'G'], ['U', 'G'], 'exact'), true);
assert.equal(matchesColors([], ['U', 'G'], 'within'), true);
assert.equal(matchesColors(['U', 'B'], ['U', 'G'], 'within'), false);
assert.equal(matchesColors([], ['C'], 'exact'), true);
assert.equal(matchesColors(['U'], ['U', 'G'], 'all'), false);

const rares = filterCards(cards, '', { ...EMPTY_FILTERS, rarities: ['rare', 'mythic'], types: ['Creature'], manaMin: '2', manaMax: '4' });
assert.ok(rares.length > 0);
assert.ok(rares.every((card) => ['rare', 'mythic'].includes(card.rarity) && card.typeLine.includes('Creature') && card.manaValue >= 2 && card.manaValue <= 4));
const fixture = { ...cards[0], colors: [], prices: { usd: null }, power: null, manaValue: 0 };
const offColorAbility = { ...fixture, colors: ['G'], colorIdentity: ['G', 'U'] };
assert.equal(filterCards([offColorAbility], '', { ...EMPTY_FILTERS, colors: ['U'] }).length, 0, 'Identity-only colors must not match');
assert.equal(filterCards([offColorAbility], '', { ...EMPTY_FILTERS, colors: ['G'], colorMode: 'exact' }).length, 1, 'Filters use actual card color');
assert.equal(filterCards([fixture], '', { ...EMPTY_FILTERS, priceMax: '5' }).length, 0, 'Missing prices are not zero');
assert.equal(filterCards([{ ...fixture, power: '*' }], '', { ...EMPTY_FILTERS, powerMin: '0' }).length, 0, 'Variable stats are not numeric');
assert.equal(filterCards([fixture], '', { ...EMPTY_FILTERS, manaMin: '0', manaMax: '0' }).length, 1, 'Zero is a valid range');
assert.equal(filterCards([fixture], '', { ...EMPTY_FILTERS, manaMin: '4', manaMax: '2' }).length, 0, 'Inverted range has no matches');
for (const direction of ['asc', 'desc']) {
  assert.equal(sortCards([{ ...fixture, name: 'Unknown' }, { ...fixture, name: 'Priced', prices: { usd: '1.00' } }], 'price', direction).at(-1).name, 'Unknown');
}
console.log(`Filter checks passed against ${cards.length} cards, including card-color-only filtering, combined filters, zero ranges, missing prices, and variable stats.`);
