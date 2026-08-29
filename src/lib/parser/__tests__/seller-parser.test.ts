import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { parseSellerMarkdown } from '../seller-parser';

const fixture = (name: string) =>
  readFileSync(join(__dirname, '..', '__fixtures__', name), 'utf-8');

// PROMPT.md section 9, test 5 — profile page layout
// (https://www.fiverr.com/{username})
describe('seller lookup: zishrat11 (profile page)', () => {
  const seller = parseSellerMarkdown(fixture('zishrat11-profile.md'));

  it('parses username', () => {
    expect(seller.username).toBe('zishrat11');
  });

  it('parses display name', () => {
    expect(seller.displayName).toBe('Ishrat Zahan');
  });

  it('parses seller headline', () => {
    expect(seller.title).toBe('Graphic Design Expert');
  });

  it('parses country Bangladesh', () => {
    expect(seller.country).toBe('Bangladesh');
  });

  it('parses level', () => {
    expect(seller.level).toBe('Level 1');
  });

  it('parses profile rating 4.8(229)', () => {
    expect(seller.rating).toBe(4.8);
    expect(seller.reviewsCount).toBe(229);
  });

  it('parses languages', () => {
    expect(seller.languages).toEqual(['English', 'Bengali', 'Hindi']);
  });

  it('parses average response time', () => {
    expect(seller.avgResponse).toBe('1 hour');
  });

  it('parses hourly rate', () => {
    expect(seller.hourlyRate).toBe('$7.39');
  });

  it('parses a non-empty bio', () => {
    expect(seller.bio).toBeTruthy();
    expect(seller.bio!.length).toBeGreaterThan(50);
  });

  // MISSING data is data (PROMPT.md §6). The reader proxy does not render
  // "Member since" / "Last delivery" on the profile-page layout at all — they
  // only appear in the gig-page sidebar. We return null rather than guessing.
  it('member since is null — not rendered on the profile layout', () => {
    expect(seller.memberSince).toBeNull();
  });

  it('last delivery is null — not rendered on the profile layout', () => {
    expect(seller.lastDelivery).toBeNull();
  });

  it('gig catalog includes design-barcode-label-sticker-hangtag-price-tag-etc', () => {
    const barcode = seller.gigCatalog.find((g) =>
      g.slug.includes('design-barcode-label-sticker-hangtag-price-tag-etc')
    );
    expect(barcode).toBeDefined();
    expect(barcode!.rating).toBe(4.8);
    expect(barcode!.reviewsCount).toBe(142);
    expect(barcode!.fromPrice).toBe(9);
  });

  it('gig catalog has multiple gigs', () => {
    expect(seller.gigCatalog.length).toBeGreaterThanOrEqual(2);
  });

  it('gig catalog entries carry their titles', () => {
    const barcode = seller.gigCatalog.find((g) =>
      g.slug.includes('design-barcode-label-sticker-hangtag-price-tag-etc')
    );
    expect(barcode!.title).toMatch(/^I will design barcode label/i);
  });
});

// Same parser, gig-page sidebar layout ("## Get to know <Name>").
// This layout DOES render the member-since / last-delivery metadata, so the
// ground-truth values from PROMPT.md §9 are asserted here against a real fixture.
describe('seller lookup: zishrat11 (gig page sidebar)', () => {
  const seller = parseSellerMarkdown(fixture('zishrat11-price-tag.md'), 'zishrat11');

  it('parses username', () => {
    expect(seller.username).toBe('zishrat11');
  });

  it('parses display name and headline', () => {
    expect(seller.displayName).toBe('Ishrat Zahan');
    expect(seller.title).toBe('Graphic Design Expert');
  });

  it('parses country Bangladesh', () => {
    expect(seller.country).toBe('Bangladesh');
  });

  it('parses member since Nov 2017', () => {
    expect(seller.memberSince).toBe('Nov 2017');
  });

  it('parses last delivery', () => {
    expect(seller.lastDelivery).toBe('3 weeks');
  });

  it('parses average response time', () => {
    expect(seller.avgResponse).toBe('1 hour');
  });

  it('parses level', () => {
    expect(seller.level).toBe('Level 1');
  });

  it('parses languages from the bold list', () => {
    expect(seller.languages).toEqual(['Bengali', 'English', 'Hindi']);
  });

  it('parses profile rating 4.8(229), not a gig card rating', () => {
    expect(seller.rating).toBe(4.8);
    expect(seller.reviewsCount).toBe(229);
  });

  it('parses hourly rate', () => {
    expect(seller.hourlyRate).toBe('$7.39');
  });
});

// No-level seller: hhpjhfddfg has no Fiverr level badge (PROMPT.md §9 test 3).
describe('seller with no level badge', () => {
  const seller = parseSellerMarkdown(fixture('hhpjhfddfg-luxury-tags.md'), 'hhpjhfddfg');

  it('level is null', () => {
    expect(seller.level).toBeNull();
  });

  it('parses display name and country', () => {
    expect(seller.displayName).toBe('Pasidu M');
    expect(seller.country).toBe('Sri Lanka');
  });

  it('parses member since Oct 2023', () => {
    expect(seller.memberSince).toBe('Oct 2023');
  });

  it('parses profile rating 4.9(11)', () => {
    expect(seller.rating).toBe(4.9);
    expect(seller.reviewsCount).toBe(11);
  });
});
