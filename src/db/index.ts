import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

// Hosted Turso when TURSO_DATABASE_URL is set (with TURSO_AUTH_TOKEN);
// otherwise a local libSQL file for development.
const url = process.env.TURSO_DATABASE_URL || "file:./local.db";
const authToken = process.env.TURSO_AUTH_TOKEN || undefined;

const globalForDb = globalThis as unknown as { __stockingDb?: ReturnType<typeof drizzle<typeof schema>> };

export function getDb() {
  if (!globalForDb.__stockingDb) {
    const client = createClient({ url, authToken });
    globalForDb.__stockingDb = drizzle(client, { schema });
  }
  return globalForDb.__stockingDb;
}

export const isHostedDatabase = Boolean(process.env.TURSO_DATABASE_URL && !process.env.TURSO_DATABASE_URL.startsWith("file:"));
