import { NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { users } from '@/db/schema';

export const dynamic = 'force-dynamic';

function unavailable(reason: string) {
  return NextResponse.json({ ok: false, reason }, {
    status: 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function GET() {
  if (!process.env.AUTH_SECRET || !process.env.DATABASE_URL) {
    return unavailable('missing_configuration');
  }
  if (process.env.NODE_ENV === 'production' && !process.env.AUTH_URL &&
      !process.env.AUTH_TRUST_HOST && !process.env.VERCEL) {
    return unavailable('missing_auth_origin');
  }

  try {
    // Check schema availability without returning account or connection details.
    const db = getDb();
    const result = await db.execute(sql`
      select to_regprocedure('crypt(text,text)') is not null as can_login,
        bool_and(to_regclass(name) is not null) as ready
      from unnest(array['users', 'gigs', 'sellers', 'packages', 'faqs', 'tags', 'reviews',
        'snapshots', 'changes', 'fetch_log', 'settings']) as required(name)
    `);
    if (!result.rows[0]?.ready) return unavailable('schema_incomplete');
    if (!result.rows[0]?.can_login) return unavailable('pgcrypto_missing');
    const [admin] = await db.select({ id: users.id }).from(users).limit(1);
    if (!admin) return unavailable('admin_not_seeded');
    return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return unavailable('database_unavailable');
  }
}
