/**
 * The smallest database surface the API needs. Cloudflare D1 satisfies it
 * natively; `server/pg.ts` implements it over Postgres for Vercel.
 */
export interface DbResult<T = unknown> {
  results?: T[];
  success: boolean;
  meta?: { changes?: number };
}

export interface DbStatement {
  bind(...values: unknown[]): DbStatement;
  first<T = unknown>(): Promise<T | null>;
  run<T = unknown>(): Promise<DbResult<T>>;
  all<T = unknown>(): Promise<DbResult<T>>;
}

export interface Database {
  prepare(query: string): DbStatement;
}

export interface Fetcher {
  fetch(request: Request): Promise<Response>;
}

export interface ApiEnv {
  DB: Database;
  APP_NAME?: string;
  /** Extra origins allowed to call the API cross-origin, comma separated. */
  ALLOWED_ORIGINS?: string;
  /** "1" switches cookies to SameSite=None; Secure for split deployments. */
  CROSS_SITE_COOKIES?: string;
}

export interface UserRow {
  id: string;
  name: string;
  name_key: string;
  pass_hash: string | null;
  pass_salt: string | null;
  is_guest: number;
  rating: number;
  wins: number;
  losses: number;
  played: number;
  best_streak: number;
  streak: number;
  deck: string;
  created_at: number;
  last_seen: number;
}

export interface MatchRow {
  id: string;
  code: string | null;
  game_id: string;
  variant: string;
  seats: number;
  state: string;
  players: string;
  status: "lobby" | "playing" | "over";
  ranked: number;
  difficulty: string;
  owner: string;
  settled: number;
  updated_at: number;
  created_at: number;
}

export interface MatchPlayer {
  seat: number;
  userId: string | null;
  name: string;
  bot: boolean;
  ready: boolean;
}
