import { mkdirSync } from "node:fs";
import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

/** Works for the local database, a hosted one, and inside a transaction. */
export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

const migrationsFolder = path.join(process.cwd(), "drizzle");
const migrateOptions = { migrationsFolder, migrationsSchema: "laundry" };

/** Hosted databases are always encrypted. Set DATABASE_CA to also check the server's certificate. */
function ssl(url: string) {
  if (/@(localhost|127\.0\.0\.1)[:/]/.test(url)) return undefined;
  const ca = process.env.DATABASE_CA?.replace(/\\n/g, "\n");
  return ca ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: false };
}

async function openHosted(url: string): Promise<DB> {
  const { Pool } = await import("pg");
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const pool = new Pool({ connectionString: url, max: 4, idleTimeoutMillis: 10_000, ssl: ssl(url) });
  return drizzle(pool, { schema }) as unknown as DB;
}

/** A complete Postgres inside Node. Nothing to install. An empty folder means memory only. */
export async function openLocal(folder?: string): Promise<DB> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  if (folder) mkdirSync(folder, { recursive: true });
  const db = drizzle(new PGlite(folder), { schema });
  await migrate(db, migrateOptions);
  return db as unknown as DB;
}

export async function migrateHosted(url: string) {
  const { Pool } = await import("pg");
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");
  const pool = new Pool({ connectionString: url, max: 1, ssl: ssl(url) });
  try {
    await migrate(drizzle(pool), migrateOptions);
  } finally {
    await pool.end();
  }
}

const store = globalThis as unknown as { laundryDb?: Promise<DB> };

export function getDb(): Promise<DB> {
  if (!store.laundryDb) {
    const url = process.env.DATABASE_URL;
    store.laundryDb = url ? openHosted(url) : openLocal(process.env.LOCAL_DB ?? path.join(process.cwd(), ".data", "db"));
    store.laundryDb.catch(() => { store.laundryDb = undefined; });
  }
  return store.laundryDb;
}
