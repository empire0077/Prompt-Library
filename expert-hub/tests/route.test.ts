import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fromHash, itemIn, queryIn, searchPage, toHash } from '../shared/route';

test('a search survives the trip through the address', () => {
  for (const q of ['สรุปประชุม', 'ร่าง TOR 50%', 'A/B test #1 & more?', '']) {
    assert.equal(queryIn(fromHash(toHash(searchPage(q)))), q);
  }
});
test('other pages are not searches, and a broken address is no page', () => {
  assert.equal(queryIn('explore'), null);
  assert.equal(fromHash('#search/50%'), '');
  assert.equal(itemIn('item-12'), 12);
  assert.equal(itemIn('item-x'), null);
});
