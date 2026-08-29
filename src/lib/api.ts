import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { FetchError } from './errors';

export async function requireSession() {
  return await auth();
}

export function unauthorized() {
  return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
}

export function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}

export function notFound(message = 'Not found.') {
  return NextResponse.json({ error: message }, { status: 404 });
}

/** Map any thrown error to a JSON response the UI can act on. */
export function apiError(error: unknown) {
  if (error instanceof FetchError) {
    // 422 tells the client "we could not get the page — offer paste import".
    return NextResponse.json(
      { error: error.message, code: error.code, retryable: error.retryable },
      { status: 422 }
    );
  }

  console.error('[api] unhandled error:', error);
  return NextResponse.json(
    {
      error: error instanceof Error ? error.message : 'Unexpected server error.',
      code: 'unknown',
    },
    { status: 500 }
  );
}
