import { NextResponse } from 'next/server';
import { requireSession, unauthorized, apiError } from '@/lib/api';
import { getSettingsForClient, updateSettings } from '@/lib/settings';
import { rateLimitState } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/settings — jinaApiKey (masked), staggerMs, cacheTtlHours, proxy state. */
export async function GET() {
  if (!(await requireSession())) return unauthorized();

  try {
    return NextResponse.json({
      settings: await getSettingsForClient(),
      rateLimit: rateLimitState(),
    });
  } catch (error) {
    return apiError(error);
  }
}

/** PUT /api/settings — partial update. A masked key is treated as "unchanged". */
export async function PUT(request: Request) {
  if (!(await requireSession())) return unauthorized();

  try {
    const body = await request.json();
    const patch: Record<string, string | number> = {};

    if (typeof body?.jinaApiKey === 'string') patch.jinaApiKey = body.jinaApiKey;
    if (body?.staggerMs !== undefined) patch.staggerMs = body.staggerMs;
    if (body?.cacheTtlHours !== undefined) patch.cacheTtlHours = body.cacheTtlHours;

    await updateSettings(patch);

    return NextResponse.json({
      settings: await getSettingsForClient(),
      rateLimit: rateLimitState(),
    });
  } catch (error) {
    return apiError(error);
  }
}
