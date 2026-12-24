import { afterEach, expect, it, vi } from 'vitest';
import { analyzeGig } from './client-api';

const url = 'https://www.fiverr.com/example/test-gig';

afterEach(() => { vi.unstubAllGlobals(); });

it('reports a failed refresh even when the analyze endpoint returns HTTP 200', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({
    results: [{ url, status: 'error', code: 'truncated', error: 'Incomplete gig' }],
  })));
  await expect(analyzeGig(url, true)).rejects.toMatchObject({ message: 'Incomplete gig', code: 'truncated' });
});

it('requires a saved gig before reporting success', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ results: [] })));
  await expect(analyzeGig(url, true)).rejects.toThrow('No snapshot was saved');
});
