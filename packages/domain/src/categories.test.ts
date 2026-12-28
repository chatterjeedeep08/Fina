import { expect, test } from 'vitest';
import { categoryGroups, categoryIds, categoryLabel, isCategory } from './categories';

test('every category has its own id and label', () => {
  const all = categoryGroups.flatMap((g) => [...g.categories]);
  expect(categoryIds).toHaveLength(all.length);
  expect(new Set(all.map((c) => c.label)).size).toBe(all.length);
  expect(categoryLabel('fuel')).toBe('Fuel');
});

test('only listed ids are categories', () => {
  expect(isCategory('rent')).toBe(true);
  expect(isCategory('yacht')).toBe(false);
  expect(isCategory(null)).toBe(false);
});
