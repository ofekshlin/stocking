// Applies SQL migrations from ./drizzle to the configured libSQL database.
// Uses TURSO_DATABASE_URL / TURSO_AUTH_TOKEN when set, otherwise ./local.db.
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";

const url = process.env.TURSO_DATABASE_URL || "file:./local.db";
const client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN || undefined });
await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
console.log("Migrations applied to", url.startsWith("file:") ? url : "hosted database");
client.close();
