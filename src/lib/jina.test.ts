import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./settings', () => ({
  getSettings: vi.fn(async () => ({ jinaApiKey: '', staggerMs: 0 })),
}));
vi.mock('./rate-limit', () => ({
  withRateLimit: vi.fn(async (_delay: number, run: () => Promise<unknown>) => run()),
}));

import { fetchFiverrPage, normalizeFiverrUrl, parseFiverrTarget } from './jina';

describe('reader client', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('identifies a seller profile URL even when a gig slug is in its share query', () => {
    const url = normalizeFiverrUrl('https://www.fiverr.com/jeromeelvis?source=gig_page&gigs=slug%3Ado-responsive-business-website%2Cpckg_id%3A1');
    expect(parseFiverrTarget(url)).toEqual({ username: 'jeromeelvis', slug: null });
  });

  it('explains HTTP 401 without fetching again', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 401 }));
    await expect(fetchFiverrPage('https://www.fiverr.com/example')).rejects.toMatchObject({
      code: 'proxy_error', message: expect.stringContaining('HTTP 401'),
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('explains a reader account with insufficient balance without retrying', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 402 }));
    await expect(fetchFiverrPage('https://www.fiverr.com/example')).rejects.toMatchObject({
      code: 'proxy_error', message: expect.stringContaining('insufficient account balance'),
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('rejects a 200 challenge page without retrying or saving it', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(
      'Title: Fiverr\nWarning: Target URL returned error 403: Forbidden\nMarkdown Content:\n## It needs a human touch',
    ));
    await expect(fetchFiverrPage('https://www.fiverr.com/example')).rejects.toMatchObject({
      code: 'proxy_error', message: expect.stringContaining('Fiverr blocked'),
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('returns usable reader content', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('## About this gig\n' + 'x'.repeat(3100)));
    await expect(fetchFiverrPage('https://www.fiverr.com/example/gig')).resolves.toMatchObject({ attempts: 1 });
  });
});
