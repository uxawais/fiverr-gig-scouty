import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import { users, settings } from './schema';
import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';

async function seed() {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !password) {
    console.error('ADMIN_EMAIL and ADMIN_PASSWORD environment variables are required');
    process.exit(1);
  }

  const sql = neon(process.env.DATABASE_URL!);
  const db = drizzle(sql);

  const passwordHash = await bcrypt.hash(password, 12);

  // Upsert admin user
  const existing = await db.select().from(users).where(eq(users.email, email));
  if (existing.length === 0) {
    await db.insert(users).values({ email, passwordHash });
    console.log(`Admin user created: ${email}`);
  } else {
    await db.update(users).set({ passwordHash }).where(eq(users.email, email));
    console.log(`Admin user updated: ${email}`);
  }

  // Seed default settings
  const defaults = [
    { key: 'staggerMs', value: '4000' },
    { key: 'cacheTtlHours', value: '24' },
  ];

  for (const { key, value } of defaults) {
    const existingSetting = await db.select().from(settings).where(eq(settings.key, key));
    if (existingSetting.length === 0) {
      await db.insert(settings).values({ key, value });
      console.log(`Setting created: ${key} = ${value}`);
    }
  }

  console.log('Seed complete!');
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
