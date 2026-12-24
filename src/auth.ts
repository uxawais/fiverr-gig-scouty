import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { getDb } from '@/db';
import { users } from '@/db/schema';
import { and, eq, sql } from 'drizzle-orm';

export const {
  handlers,
  auth,
  signIn,
  signOut,
} = NextAuth({
  pages: { signIn: '/login' },
  session: { strategy: 'jwt' },
  providers: [
    Credentials({
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        const { email, password } = credentials;
        if (typeof email !== 'string' || typeof password !== 'string' || !password) return null;
        // pgcrypto checks the seeded bcrypt hash outside the Worker's CPU budget.
        // Bind the password as a query parameter and keep DB errors out of Auth.js logs.
        try {
          const [user] = await getDb().select({ id: users.id, email: users.email })
            .from(users)
            .where(and(
              eq(users.email, email.trim()),
              eq(users.passwordHash, sql`crypt(${password}, ${users.passwordHash})`),
            ));
          return user ?? null;
        } catch {
          throw new Error('Unable to verify credentials. Check /api/health.');
        }
      },
    }),
  ],
});
