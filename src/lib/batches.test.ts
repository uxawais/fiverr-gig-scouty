import { expect, it } from 'vitest';
import { ANALYZE_BATCH_SIZE, IMPORT_BATCH_SIZE, MAX_ANALYZE_URLS, MAX_BACKUP_GIGS, splitBatches } from './batches';

it('chunks a full analysis submission in order within the Free request budget', () => {
  const values = Array.from({ length: MAX_ANALYZE_URLS }, (_, i) => i);
  const batches = splitBatches(values, ANALYZE_BATCH_SIZE);
  expect(batches.flat()).toEqual(values);
  expect(batches.map(b => b.length)).toEqual([5, 5, 5, 5, 5]);
  expect(1 + 7 * ANALYZE_BATCH_SIZE).toBeLessThan(50);
});

it('restores all backup records in ordered, bounded batches', () => {
  const values = Array.from({ length: MAX_BACKUP_GIGS }, (_, i) => i);
  const batches = splitBatches(values, IMPORT_BATCH_SIZE);
  expect(batches.flat()).toEqual(values);
  expect(batches.at(-1)).toHaveLength(5);
  expect(1 + 2 * IMPORT_BATCH_SIZE).toBeLessThan(50);
  expect(splitBatches([], IMPORT_BATCH_SIZE)).toEqual([]);
});
