// Builds the demo database that deployments without Turso use (for example Git builds on Vercel,
// where the git-ignored ./local.db does not exist). Applies the SQL migrations in ./drizzle to a
// fresh ./demo.db. Schema only: no users, sessions or household data, so it holds no secrets.
// At runtime src/db/index.ts copies it to /tmp when running on Vercel without Turso.
import { rmSync } from "node:fs";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";

const file = "./demo.db";
for (const suffix of ["", "-wal", "-shm", "-journal"]) rmSync(file + suffix, { force: true });

const client = createClient({ url: "file:" + file });
await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
const tables = await client.execute("select count(*) as n from sqlite_master where type = 'table'");
console.log("Demo database built at", file, "with", tables.rows[0].n, "tables");
client.close();
