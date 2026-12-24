'use client';

/**
 * Thin fetch wrapper for client components.
 * Throws an `ApiError` carrying the server's error `code` so the UI can decide
 * whether to offer the paste-import fallback (PROMPT.md §3).
 */

import type { AnalyzeResultItem, ApiErrorBody } from './types';

export class ApiError extends Error {
  code: string;
  retryable: boolean;

  constructor(message: string, code = 'unknown', retryable = false) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.retryable = retryable;
  }
}

async function handle<T>(response: Response): Promise<T> {
  if (response.status === 401) {
    throw new ApiError('Your session expired. Sign in again to continue.', 'unauthorized');
  }
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new ApiError('The server returned an unexpected response. Check the Worker deployment.');
  }
  if (response.ok) {
    return (await response.json()) as T;
  }

  let body: ApiErrorBody | null = null;
  try {
    body = (await response.json()) as ApiErrorBody;
  } catch {
    /* non-JSON error body */
  }

  throw new ApiError(
    body?.error ?? `Request failed with status ${response.status}.`,
    body?.code ?? 'unknown',
    body?.retryable ?? false
  );
}

export async function apiGet<T>(url: string): Promise<T> {
  return handle<T>(await fetch(url, { credentials: 'same-origin' }));
}

export async function apiPost<T>(url: string, body: unknown): Promise<T> {
  return handle<T>(
    await fetch(url, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  );
}

export async function apiPut<T>(url: string, body: unknown): Promise<T> {
  return handle<T>(
    await fetch(url, {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  );
}

export async function apiDelete<T>(url: string): Promise<T> {
  return handle<T>(await fetch(url, { method: 'DELETE', credentials: 'same-origin' }));
}

export async function analyzeGig(url: string, force = false): Promise<string> {
  const { results } = await apiPost<{ results: AnalyzeResultItem[] }>('/api/analyze', {
    urls: [url],
    force,
  });
  const result = results[0];
  if (!result?.gigId || result.status === 'error') {
    throw new ApiError(result?.error ?? 'No snapshot was saved.', result?.code);
  }
  return result.gigId;
}
