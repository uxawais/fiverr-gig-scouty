import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import { users, settings } from './schema';
import bcrypt from 'bcryptjs';

async function seed() {
  const email = process.env.ADMIN_EMAIL?.trim();
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !password || !process.env.DATABASE_URL) {
    console.error('Set ADMIN_EMAIL, ADMIN_PASSWORD and DATABASE_URL in .env.local or the environment.');
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const defaults = [
    { key: 'staggerMs', value: '4000' },
    { key: 'cacheTtlHours', value: '24' },
  ];

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    await drizzle(pool).transaction(async (tx) => {
      await tx.execute(sql`create extension if not exists pgcrypto`);
      await tx.insert(users).values({ email, passwordHash })
        .onConflictDoUpdate({ target: users.email, set: { passwordHash } });
      await tx.insert(settings).values(defaults).onConflictDoNothing();
    });
  } finally {
    await pool.end();
  }

  console.log('Seed complete!');
}

seed().catch(() => {
  console.error('Seed failed. Check DATABASE_URL, schema and permission to enable pgcrypto.');
  process.exit(1);
});
