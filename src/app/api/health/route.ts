import { NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { getDb } from '@/db';

export const dynamic = 'force-dynamic';

function unavailable(reason: string) {
  return NextResponse.json({ ok: false, reason }, {
    status: 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function GET() {
  if (!process.env.DATABASE_URL) {
    return unavailable('missing_configuration');
  }

  try {
    // Check schema availability without returning account or connection details.
    const db = getDb();
    const result = await db.execute(sql`
      select bool_and(to_regclass(name) is not null) as ready
      from unnest(array['gigs', 'sellers', 'packages', 'faqs', 'tags', 'reviews',
        'snapshots', 'changes', 'fetch_log', 'settings']) as required(name)
    `);
    if (!result.rows[0]?.ready) return unavailable('schema_incomplete');
    return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return unavailable('database_unavailable');
  }
}
