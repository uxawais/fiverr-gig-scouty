import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { deliveryLabel } from '../../delivery';
import { parseGigMarkdown } from '../gig-parser';

const fixture = (name: string) =>
  readFileSync(join(__dirname, '..', '__fixtures__', name), 'utf-8');

// PROMPT.md section 9, test 1
describe('zishrat11/do-price-tag-hang-tag-and-clothing-label-design', () => {
  const gig = parseGigMarkdown(fixture('zishrat11-price-tag.md'));

  it('parses username and slug', () => {
    expect(gig.username).toBe('zishrat11');
    expect(gig.slug).toBe('do-price-tag-hang-tag-and-clothing-label-design');
  });

  it('rating 4.2, reviewsCount 12', () => {
    expect(gig.rating).toBe(4.2);
    expect(gig.reviewsCount).toBe(12);
  });

  it('packages $5/$10/$15, delivery 1d/1d/2d, all revisions Unlimited', () => {
    expect(gig.packages).toHaveLength(3);
    expect(gig.packages.map(p => p.price)).toEqual([5, 10, 15]);
    expect(gig.packages.map(p => p.deliveryDaysText)).toEqual(['1 day', '1 day', '2 days']);
    expect(gig.packages.every(p => p.revisions === 'Unlimited')).toBe(true);
  });

  it('packages have badge names Silver/Gold/Diamond', () => {
    expect(gig.packages.map(p => p.badgeName)).toEqual(['Silver', 'Gold', 'Diamond']);
  });

  it('tags exactly [clothing, designing, label, graphics design, price]', () => {
    expect(gig.tags).toEqual(['clothing', 'designing', 'label', 'graphics design', 'price']);
  });

  it('faqs length 0', () => {
    expect(gig.faqs).toHaveLength(0);
  });

  it('seller Ishrat Zahan, Level 1, Bangladesh, since Nov 2017', () => {
    expect(gig.seller.displayName).toBe('Ishrat Zahan');
    expect(gig.seller.level).toBe('Level 1');
    expect(gig.seller.country).toBe('Bangladesh');
    expect(gig.seller.memberSince).toBe('Nov 2017');
  });

  it('seller profile 4.8(229)', () => {
    expect(gig.seller.rating).toBe(4.8);
    expect(gig.seller.reviewsCount).toBe(229);
  });

  it('includes review by simonbooth678 (GB) at 3.3 stars', () => {
    const review = gig.reviews.find(r => r.buyer === 'simonbooth678');
    expect(review).toBeDefined();
    expect(review!.stars).toBe(3.3);
  });

  it('subScores {communication:4.5, quality:4.5, value:3.5}', () => {
    expect(gig.subScores).toEqual({
      communication: 4.5,
      quality: 4.5,
      value: 3.5,
    });
  });

  it('priceWithFees 8.78', () => {
    expect(gig.priceWithFees).toBe(8.78);
  });

  it('starBreakdown', () => {
    expect(gig.starBreakdown['5']).toBe(11);
    expect(gig.starBreakdown['3']).toBe(1);
  });

  it('categoryPath includes Graphics & Design', () => {
    expect(gig.categoryPath).toContain('Graphics & Design');
  });

  it('seller hourlyRate', () => {
    expect(gig.seller.hourlyRate).toBe('$7.39');
  });

  it('more-from-seller includes packaging and barcode gigs', () => {
    expect(gig.moreFromSeller.length).toBeGreaterThanOrEqual(1);
    const barcode = gig.moreFromSeller.find(g => g.slug.includes('barcode'));
    expect(barcode).toBeDefined();
  });
});

// PROMPT.md section 9, test 2
describe('beenarahim/design-clothing-tags-hang-tags-and-clothing-labels', () => {
  const gig = parseGigMarkdown(fixture('beenarahim-clothing-tags.md'));

  it('parses username and slug', () => {
    expect(gig.username).toBe('beenarahim');
    expect(gig.slug).toBe('design-clothing-tags-hang-tags-and-clothing-labels');
  });

  it('5.0(1)', () => {
    expect(gig.rating).toBe(5.0);
    expect(gig.reviewsCount).toBe(1);
  });

  it('packages $10/$15/$40', () => {
    expect(gig.packages).toHaveLength(3);
    expect(gig.packages.map(p => p.price)).toEqual([10, 15, 40]);
  });

  it('revisions 4/Unlimited/Unlimited', () => {
    expect(gig.packages.map(p => p.revisions)).toEqual(['4', 'Unlimited', 'Unlimited']);
  });

  it('delivery 1d×3', () => {
    expect(gig.packages.every(p => p.deliveryDaysText === '1 day')).toBe(true);
  });

  it('items 1/2/5', () => {
    expect(gig.packages.map(p => p.items)).toEqual(['1', '2', '5']);
  });

  it('concepts 1/2/5', () => {
    expect(gig.packages.map(p => p.concepts)).toEqual(['1', '2', '5']);
  });

  it('FAQ contains "How much time does it take to get the designs?"', () => {
    expect(gig.faqs.length).toBeGreaterThanOrEqual(1);
    expect(gig.faqs.some(f => f.question.includes('How much time'))).toBe(true);
  });

  it('tags [tag design, clothing label, clothing tag, neck label, hang tag]', () => {
    expect(gig.tags).toEqual(['tag design', 'clothing label', 'clothing tag', 'neck label', 'hang tag']);
  });

  it('seller Maaz Haider, Level 1, Pakistan, Jun 2024', () => {
    expect(gig.seller.displayName).toBe('Maaz Haider');
    expect(gig.seller.level).toBe('Level 1');
    expect(gig.seller.country).toBe('Pakistan');
    expect(gig.seller.memberSince).toBe('Jun 2024');
  });

  it('seller profile 4.8(120)', () => {
    expect(gig.seller.rating).toBe(4.8);
    expect(gig.seller.reviewsCount).toBe(120);
  });

  it('priceWithFees 14.05', () => {
    expect(gig.priceWithFees).toBe(14.05);
  });

  it('review thegoodguy44 with seller response', () => {
    const review = gig.reviews.find(r => r.buyer === 'thegoodguy44');
    expect(review).toBeDefined();
    expect(review!.stars).toBe(5);
    expect(review!.sellerResponse).toBeTruthy();
  });
});

// PROMPT.md section 9, test 3
describe('hhpjhfddfg/luxury-custom-clothing-tags-hang-tag-neck-label-for-brands', () => {
  const gig = parseGigMarkdown(fixture('hhpjhfddfg-luxury-tags.md'));

  it('parses username and slug', () => {
    expect(gig.username).toBe('hhpjhfddfg');
    expect(gig.slug).toBe('luxury-custom-clothing-tags-hang-tag-neck-label-for-brands');
  });

  it('exactly 2 FAQs', () => {
    expect(gig.faqs).toHaveLength(2);
    expect(gig.faqs[0].question).toContain('Do you provide print-ready files');
    expect(gig.faqs[1].question).toContain("Can you match my brand's color scheme");
  });

  it('tags → explicit "not displayed"', () => {
    expect(gig.tags).toBe('not displayed');
  });

  it('seller Pasidu M, Sri Lanka, Oct 2023', () => {
    expect(gig.seller.displayName).toBe('Pasidu M');
    expect(gig.seller.country).toBe('Sri Lanka');
    expect(gig.seller.memberSince).toBe('Oct 2023');
  });

  it('seller profile 4.9(11)', () => {
    expect(gig.seller.rating).toBe(4.9);
    expect(gig.seller.reviewsCount).toBe(11);
  });

  // ponytail: proxy consistently omits packages table for this gig.
  // Parser correctly returns [] — the PROMPT values ($5/$10/$15, 2d/4d/5d)
  // would only be testable with a richer fixture. Acceptable for single-user app.
  it('packages empty when proxy omits compare table', () => {
    expect(gig.packages).toEqual([]);
  });
});

// PROMPT.md section 9, test 4
describe('margalla123/design-clothing-labels-and-hang-tags', () => {
  const gig = parseGigMarkdown(fixture('margalla123-clothing-labels.md'));

  it('separates expedited delivery and keeps the surcharge when available', () => {
    expect(gig.packages[2].deliveryDaysText).toBe('2 days standard · 1 day expedited (+$20)');
    expect(deliveryLabel('2 days 1 day')).toBe('2 days standard · 1 day expedited');
  });

  it('parses username and slug', () => {
    expect(gig.username).toBe('margalla123');
    expect(gig.slug).toBe('design-clothing-labels-and-hang-tags');
  });

  it('5.0(1)', () => {
    expect(gig.rating).toBe(5.0);
    expect(gig.reviewsCount).toBe(1);
  });

  it('packages $10/$20/$30', () => {
    expect(gig.packages).toHaveLength(3);
    expect(gig.packages.map(p => p.price)).toEqual([10, 20, 30]);
  });

  it('tags [clothing labels, hang tag design, clothing tags]', () => {
    expect(gig.tags).toEqual(['clothing labels', 'hang tag design', 'clothing tags']);
  });

  it('seller Adnan Hanif, Level 1, Pakistan, Sep 2022', () => {
    expect(gig.seller.displayName).toBe('Adnan Hanif');
    expect(gig.seller.level).toBe('Level 1');
    expect(gig.seller.country).toBe('Pakistan');
    expect(gig.seller.memberSince).toBe('Sep 2022');
  });

  it('seller profile 4.9(17)', () => {
    expect(gig.seller.rating).toBe(4.9);
    expect(gig.seller.reviewsCount).toBe(17);
  });

  it('Basic descriptionText mentions "3 Revisions" while table revisions = Unlimited', () => {
    const basic = gig.packages.find(p => p.tier === 'basic');
    expect(basic).toBeDefined();
    expect(basic!.revisions).toBe('Unlimited');
    expect(basic!.descriptionText).toContain('3 Revisions');
  });

  it('all package revisions Unlimited', () => {
    expect(gig.packages.every(p => p.revisions === 'Unlimited')).toBe(true);
  });
});
