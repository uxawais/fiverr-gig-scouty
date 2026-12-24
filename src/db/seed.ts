import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { settings } from './schema';

async function seed() {
  if (!process.env.DATABASE_URL) {
    console.error('Set DATABASE_URL in .env.local or the environment.');
    process.exit(1);
  }

  const defaults = [
    { key: 'staggerMs', value: '4000' },
    { key: 'cacheTtlHours', value: '24' },
  ];

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    await drizzle(pool).insert(settings).values(defaults).onConflictDoNothing();
  } finally {
    await pool.end();
  }

  console.log('Seed complete!');
}

seed().catch(() => {
  console.error('Seed failed. Check DATABASE_URL and schema.');
  process.exit(1);
});
