 import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { getDb } from "@/db";
import * as schema from "@/db/schema";

export const googleConfigured = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

/**
 * Development-only sign-in (email + password) so household-scoped data can be
 * tested locally without Google OAuth credentials. Always disabled in
 * production builds (next build / next start set NODE_ENV=production).
 */
export const devLoginEnabled = process.env.NODE_ENV !== "production" && process.env.STOCKING_DEV_LOGIN !== "off";

export const auth = betterAuth({
  appName: "Stocking",
  database: drizzleAdapter(getDb(), { provider: "sqlite", schema }),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,
  emailAndPassword: { enabled: devLoginEnabled },
  socialProviders: googleConfigured
    ? {
        google: {
          clientId: process.env.GOOGLE_CLIENT_ID as string,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
        },
      }
    : {},
  user: {
    deleteUser: { enabled: true },
  },
  plugins: [nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
