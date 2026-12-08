import { handleApi } from "../server/app.js";
import type { Database, Fetcher } from "../server/db.js";

interface WorkerEnv {
  DB: Database;
  ASSETS: Fetcher;
  APP_NAME?: string;
  ALLOWED_ORIGINS?: string;
  CROSS_SITE_COOKIES?: string;
}

// D1 schema, applied once per isolate (CREATE TABLE IF NOT EXISTS is idempotent).
const MIGRATION_SQL = `CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL UNIQUE,
  pass_hash TEXT,
  pass_salt TEXT,
  is_guest INTEGER NOT NULL DEFAULT 0,
  rating INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  played INTEGER NOT NULL DEFAULT 0,
  best_streak INTEGER NOT NULL DEFAULT 0,
  streak INTEGER NOT NULL DEFAULT 0,
  deck TEXT NOT NULL DEFAULT 'ivory',
  created_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS progress (
  user_id TEXT NOT NULL,
  game_id TEXT NOT NULL,
  played INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  best_finish INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, game_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  code TEXT,
  game_id TEXT NOT NULL,
  variant TEXT NOT NULL,
  seats INTEGER NOT NULL,
  state TEXT NOT NULL,
  players TEXT NOT NULL,
  status TEXT NOT NULL,
  ranked INTEGER NOT NULL DEFAULT 0,
  difficulty TEXT NOT NULL DEFAULT 'normal',
  owner TEXT NOT NULL,
  settled INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_matches_code ON matches(code);
CREATE INDEX IF NOT EXISTS idx_matches_owner ON matches(owner, created_at);
CREATE INDEX IF NOT EXISTS idx_matches_updated ON matches(updated_at);

CREATE TABLE IF NOT EXISTS auth_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip TEXT NOT NULL,
  ts INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_attempts_ip ON auth_attempts(ip, ts);

CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_chat_match ON chat_messages(match_id, created_at);

CREATE TABLE IF NOT EXISTS friendships (
  pair_low TEXT NOT NULL,
  pair_high TEXT NOT NULL,
  status TEXT NOT NULL,
  requested_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (pair_low, pair_high)
);

CREATE INDEX IF NOT EXISTS idx_friendships_high ON friendships(pair_high);`;

let migrated: Promise<void> | null = null;

function ensureSchema(env: WorkerEnv): Promise<void> {
  if (!migrated) {
    const statements = MIGRATION_SQL.split(";")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    migrated = (async () => {
      for (const s of statements) {
        try {
          await (env.DB as unknown as { prepare: (sql: string) => { run: () => Promise<unknown> } }).prepare(s).run();
        } catch (e) {
          console.error("MIGRATION FAIL:", s.slice(0, 80).replace(/\n/g, " "), "->", String(e));
          throw e;
        }
      }
    })();
    migrated.catch(() => {
      migrated = null;
    });
  }
  return migrated;
}

function withSecurity(response: Response): Response {
  const copy = new Response(response.body, response);
  copy.headers.set("X-Content-Type-Options", "nosniff");
  copy.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  copy.headers.set("Permissions-Policy", "geolocation=(), camera=(), microphone=(), payment=()");
  copy.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  copy.headers.set(
    "Content-Security-Policy",
    "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'self' https://*.freebuff.site https://*.agent37.app; form-action 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; font-src 'self'",
  );
  return copy;
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) {
      // Static assets normally bypass the Worker (see run_worker_first).
      return withSecurity(await env.ASSETS.fetch(request));
    }
    await ensureSchema(env);
    return handleApi(request, env);
  },
};

export type { Database } from "../server/db.js";
