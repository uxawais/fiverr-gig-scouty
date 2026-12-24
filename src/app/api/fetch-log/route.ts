import { NextResponse } from 'next/server';
import { requireSession, unauthorized, apiError } from '@/lib/api';
import { getDb } from '@/db';
import { fetchLog } from '@/db/schema';
import { desc } from 'drizzle-orm';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/fetch-log — the Settings activity view.
 *
 * This is also the audit trail for PROMPT.md §3: every row records whether the
 * data came from the proxy ('proxy'), a pasted page ('paste'), or the database
 * cache ('cache'). A cached re-analysis must produce zero 'proxy' rows.
 */
export async function GET(request: Request) {
  if (!(await requireSession())) return unauthorized();

  try {
    const db = getDb();
    const limitParam = Number(new URL(request.url).searchParams.get('limit') ?? '50');
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 200) : 50;

    const rows = await db
      .select()
      .from(fetchLog)
      .orderBy(desc(fetchLog.createdAt))
      .limit(limit);

    return NextResponse.json({ entries: rows });
  } catch (error) {
    return apiError(error);
  }
}
