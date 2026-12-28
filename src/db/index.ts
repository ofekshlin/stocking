import { copyFileSync, existsSync } from "node:fs";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

// Hosted Turso when TURSO_DATABASE_URL is set (with TURSO_AUTH_TOKEN);
// otherwise a local libSQL file for development.
const authToken = process.env.TURSO_AUTH_TOKEN || undefined;

/**
 * On Vercel the filesystem is read-only except /tmp, so a database file in the project cannot be
 * opened there. Without Turso, use a copy in /tmp of the bundled demo database (./demo.db, built
 * from the migrations during `pnpm build`, so Git builds include it) or, if that is missing, of
 * ./local.db. Demo mode only reads it (nobody can sign in without Google), and /tmp lives for the
 * life of the instance.
 */
function localDatabaseUrl(): string {
  if (process.env.VERCEL && !process.env.TURSO_DATABASE_URL) {
    const target = "/tmp/stocking-local.db";
    const source = ["./demo.db", "./local.db"].find((f) => existsSync(f));
    try {
      if (!existsSync(target) && source) copyFileSync(source, target);
      if (existsSync(target)) return "file:" + target;
    } catch (err) {
      console.warn("[stocking] could not prepare /tmp database copy", err);
    }
  }
  return process.env.TURSO_DATABASE_URL || "file:./local.db";
}

const globalForDb = globalThis as unknown as { __stockingDb?: ReturnType<typeof drizzle<typeof schema>> };

export function getDb() {
  if (!globalForDb.__stockingDb) {
    const client = createClient({ url: localDatabaseUrl(), authToken });
    globalForDb.__stockingDb = drizzle(client, { schema });
  }
  return globalForDb.__stockingDb;
}

export const isHostedDatabase = Boolean(process.env.TURSO_DATABASE_URL && !process.env.TURSO_DATABASE_URL.startsWith("file:"));
