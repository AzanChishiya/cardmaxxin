import pg from "pg";
import type { Database, DbResult, DbStatement } from "./db.js";

interface PgQueryResult {
  rows: Record<string, unknown>[];
  rowCount: number | null;
}

export interface PgRunner {
  query(sql: string, values?: unknown[]): Promise<PgQueryResult>;
}

/**
 * Turns `?` placeholders into Postgres `$1..$n`, skipping quoted literals so
 * text such as '?' inside a string is left alone.
 */
export function toPostgres(sql: string): string {
  let out = "";
  let quote: string | null = null;
  let index = 0;
  for (let i = 0; i < sql.length; i++) {
    const char = sql[i];
    if (quote) {
      out += char;
      if (char === quote) quote = null;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      out += char;
      continue;
    }
    if (char === "?") {
      index += 1;
      out += `$${index}`;
      continue;
    }
    out += char;
  }
  return out;
}

function statement(runner: PgRunner, sql: string, values: unknown[]): DbStatement {
  return {
    bind(...next: unknown[]) {
      return statement(runner, sql, next);
    },
    async first<T = unknown>(): Promise<T | null> {
      const result = await runner.query(sql, values);
      return (result.rows[0] ?? null) as T | null;
    },
    async all<T = unknown>(): Promise<DbResult<T>> {
      const result = await runner.query(sql, values);
      return { results: result.rows as T[], success: true };
    },
    async run<T = unknown>(): Promise<DbResult<T>> {
      const result = await runner.query(sql, values);
      return { success: true, meta: { changes: result.rowCount ?? 0 } };
    },
  };
}

/** Wraps a pg pool (or a PGlite-compatible runner) in the D1-shaped API. */
export function createPgDatabase(runner: PgRunner): Database {
  return {
    prepare(sql: string) {
      return statement(runner, toPostgres(sql), []);
    },
  };
}

export function connectionString(): string | undefined {
  return (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.SUPABASE_DB_URL ||
    undefined
  );
}

export function hasDatabase(): boolean {
  return Boolean(connectionString());
}

let cached: Database | null = null;
let typesPatched = false;

function patchTypeParsers(): void {
  if (typesPatched) return;
  typesPatched = true;
  // node-postgres hands back int8/numeric as strings. Timestamps and counts are
  // the only big numbers we store and they always fit in a JS number.
  const types = (pg as unknown as { types: { setTypeParser: (oid: number, fn: (value: string) => unknown) => void } })
    .types;
  types.setTypeParser(20, (value) => Number(value));
  types.setTypeParser(1700, (value) => Number(value));
}

function needsSsl(url: string): boolean {
  if (/sslmode=(require|prefer|verify)/i.test(url)) return true;
  return !/localhost|127\.0\.0\.1|\[::1\]/.test(url);
}

/**
 * One pool per lambda instance. Cached on the module so warm invocations reuse
 * connections instead of opening a new handshake per request.
 */
export function databaseFromEnv(): Database {
  if (cached) return cached;
  const url = connectionString();
  if (!url) throw new Error("DATABASE_URL is not set");
  patchTypeParsers();
  const pool = new (pg as unknown as {
    Pool: new (config: Record<string, unknown>) => PgRunner & { end: () => Promise<void> };
  }).Pool({
    connectionString: url,
    max: 4,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 8_000,
    ssl: needsSsl(url) ? { rejectUnauthorized: false } : undefined,
  });
  cached = createPgDatabase(pool);
  return cached;
}
