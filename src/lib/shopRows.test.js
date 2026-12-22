import test from 'node:test';
import assert from 'node:assert/strict';
import { filterCachedShop, isHiddenShopRow, partitionShopRows } from './shopRows.js';

const rows = [
  { Category: 'Shop', Name: 'Frank’s Coffee', URL: 'https://www.coffeerevolution.shop' },
  { Category: 'Shop', Name: 'Wise Wolf Gold & Silver', URL: 'https://quitefrankly.gold' },
  { Category: 'Affiliate', Name: 'Wise Wolf', URL: 'https://example.com/ww', Note: 'x', Code: 'QF' },
  { Category: 'Affiliate', Name: 'Cultivate Elevate', URL: 'https://cultivateelevate.com', Code: 'QF' },
  { Category: 'Affiliate', Name: 'Gold dealer', URL: 'https://quitefrankly.gold/x' },
];

test('every sheet row shows, Wise Wolf included', () => {
  const { stores, affiliates } = partitionShopRows(rows);
  assert.deepEqual(stores.map((s) => s.label), ['Frank’s Coffee', 'Wise Wolf Gold & Silver']);
  assert.deepEqual(affiliates.map((a) => a.title), ['Wise Wolf', 'Cultivate Elevate', 'Gold dealer']);
});

test('a row can still be held back by name or by link', () => {
  const hidden = { names: ['wise wolf'], urlParts: ['quitefrankly.gold'] };
  assert.equal(isHiddenShopRow('Wise Wolf Gold & Silver', 'https://x', hidden), true);
  assert.equal(isHiddenShopRow('Gold dealer', 'https://quitefrankly.gold/x', hidden), true);
  assert.equal(isHiddenShopRow('Coffee', 'https://y', hidden), false);
  assert.equal(isHiddenShopRow(undefined, undefined, hidden), false);
});

test('a cached copy reads back unchanged, and a missing one is empty', () => {
  const cached = { stores: [{ label: 'Wise Wolf', url: 'https://x' }], affiliates: [{ title: 'A', url: 'https://quitefrankly.gold' }] };
  assert.deepEqual(filterCachedShop(cached), cached);
  assert.deepEqual(filterCachedShop(null), { stores: [], affiliates: [] });
});
