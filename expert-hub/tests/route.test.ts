import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fromHash, itemIn, queryIn, returnPath, searchPage, toHash } from '../shared/route';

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

test('sign-in returns to the page it started from, and never to another site', () => {
  const search = toHash(searchPage("ร่าง TOR 50% (ใหม่) A/B it's"));
  for (const hash of ['#item-12', '#create', '#cat-finance', search]) assert.equal(returnPath(hash), `/${hash}`);
  for (const bad of [undefined, '', '#', 'https://evil.test', '//evil.test', '/evil', '#a\r\nSet-Cookie: x=1', ['#item-1'], `#${'a'.repeat(3000)}`]) assert.equal(returnPath(bad), '/');
});
