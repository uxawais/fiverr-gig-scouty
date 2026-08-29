import type { NextAuthConfig } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';

export const authConfig: NextAuthConfig = {
  providers: [
    Credentials({
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      // Real authorize logic is in auth.ts — this stub is for Edge compatibility
      authorize: async () => null,
    }),
  ],
  pages: {
    signIn: '/login',
  },
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      const isLoggedIn = !!auth?.user;
      const isPublicPath =
        nextUrl.pathname === '/login' ||
        nextUrl.pathname.startsWith('/api/auth') ||
        nextUrl.pathname === '/api/health';

      if (isPublicPath) return true;
      if (isLoggedIn) return true;
      return false; // Redirect to login
    },
  },
  session: {
    strategy: 'jwt',
  },
};
