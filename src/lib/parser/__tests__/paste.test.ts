import { expect, it } from 'vitest';
import { parseGigMarkdown } from '../gig-parser';
import { readSellerProfile } from '../seller-parser';

it('rejects an unavailable profile even with a known username', () => {
  expect(() => readSellerProfile('Page unavailable', 'example')).toThrow('No seller details');
});

it('reads browser-copied text without Markdown heading markers', () => {
  const parsed = parseGigMarkdown('I will draw a label\r\nAbout this gig\r\nLabel design\r\nFAQ\r\nQuestions');
  expect(parsed.title).toBe('draw a label');
  expect(parsed.description).toBe('Label design');
});

it('accepts partial navigation without a category breadcrumb', () => {
  const parsed = parseGigMarkdown('1. [](home)\n' + 'unrelated line\n'.repeat(500));
  expect(parsed.categoryPath).toEqual([]);
});
