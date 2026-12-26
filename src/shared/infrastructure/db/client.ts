import "server-only";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { getDatabasePoolMax, getDatabaseUrl, shouldRequireDatabaseSsl } from "./env";
import * as schema from "./schema";

export type AppDatabase = PostgresJsDatabase<typeof schema>;

const STATEMENT_TIMEOUT_MS = 5000;

let sql: ReturnType<typeof postgres> | undefined;
let db: AppDatabase | undefined;

function createSql() {
  const url = getDatabaseUrl();
  return postgres(url, {
    max: getDatabasePoolMax(),
    ssl: shouldRequireDatabaseSsl(url) ? "require" : undefined,
    // A slow query gives its connection back after 5 s instead of holding one of the pool's few
    // connections (DATABASE_POOL_MAX) while the requests behind it queue.
    connection: { statement_timeout: STATEMENT_TIMEOUT_MS },
  });
}

export function getSql() {
  if (!sql) {
    sql = createSql();
  }
  return sql;
}

export function getDb(): AppDatabase {
  if (!db) {
    db = drizzle(getSql(), { schema });
  }
  return db;
}
