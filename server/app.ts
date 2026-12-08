import { CATALOG, isDeckTheme } from "../src/games/catalog.js";
import { engineFor, isGameId } from "../src/games/registry.js";
import type { Difficulty, GameAction, GameId } from "../src/games/types.js";
import {
  botDifficultyFor,
  eloDelta,
  opponentRatingFor,
  placementScore,
  rankFromRating,
} from "../src/lib/elo.js";
import type { ApiEnv, Database, MatchPlayer, MatchRow, UserRow } from "./db.js";

const SESSION_COOKIE = "cmx_session";
const PROFILE_COOKIE = "cmx_profile";
const SESSION_TTL = 1000 * 60 * 60 * 24 * 30;
const BOT_PACE = 650;
const MAX_SEATS = 7;
const MIN_SEATS = 2;
const OPEN_MATCH_LIMIT = 12;
const STALE_MATCH_MS = 1000 * 60 * 60 * 12;
const ATTEMPT_LIMIT = 12;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const BODY_LIMIT = 24_000;
const BOT_NAMES = [
  "Vesper",
  "Kairo",
  "Lumen",
  "Sable",
  "Onyx",
  "Quill",
  "Nyx",
  "Zephyr",
  "Rune",
  "Halo",
  "Enigma",
  "Mirage",
  "Cinder",
  "Atlas",
];
const DIFFICULTY_VALUES: Difficulty[] = ["easy", "normal", "hard", "expert"];
/** Hosts that browsers legitimately reach through a proxy or preview deployment. */
const PREVIEW_SUFFIXES = [".freebuff.site", ".agent37.app", ".vercel.app"];

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

interface Ctx {
  env: ApiEnv;
  url: URL;
  secure: boolean;
  sameSite: "Lax" | "None";
  ip: string;
}

function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...headers },
  });
}

function withCookies(payload: unknown, cookies: string[], status = 200): Response {
  const response = json(payload, status);
  for (const value of cookies) response.headers.append("Set-Cookie", value);
  return response;
}

function noStore(response: Response): Response {
  const copy = new Response(response.body, response);
  copy.headers.set("Cache-Control", "no-store, max-age=0");
  copy.headers.set("X-Content-Type-Options", "nosniff");
  copy.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  return copy;
}

/* ------------------------------------------------------------------ origin */

function hostOf(origin: string): string {
  try {
    return new URL(origin).host.toLowerCase();
  } catch {
    return "";
  }
}

function isLoopback(host: string): boolean {
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
}

function allowedOrigins(env: ApiEnv): string[] {
  return (env.ALLOWED_ORIGINS ?? "")
    .split(/[\s,]+/)
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Decides whether a browser origin may talk to this API. Comparing Origin with
 * `url.origin` alone rejects every proxied deployment (preview tunnels, Vercel
 * rewrites, split hosts), which is what produced the false "cross-origin
 * request blocked" error on sign-up. We also trust the forwarded host header,
 * an explicit allowlist, loopback and the platform preview domains.
 */
export function resolveOrigin(
  request: Request,
  url: URL,
  env: ApiEnv,
): { origin: string | null; allowed: boolean } {
  const header = request.headers.get("Origin");
  if (!header || header === "null") return { origin: null, allowed: header !== "null" };
  const origin = header.toLowerCase();
  const originHost = hostOf(origin);
  if (!originHost) return { origin: null, allowed: false };

  const forwarded = request.headers.get("X-Forwarded-Host") ?? request.headers.get("Host");
  const host = (forwarded ? forwarded.split(",")[0].trim() : url.host).toLowerCase();
  const protocol = (request.headers.get("X-Forwarded-Proto") ?? url.protocol.replace(":", "")).toLowerCase();

  const allowed =
    origin === url.origin.toLowerCase() ||
    origin === `${protocol}://${host}` ||
    origin === `https://${host}` ||
    origin === `http://${host}` ||
    allowedOrigins(env).includes(origin) ||
    isLoopback(originHost) ||
    PREVIEW_SUFFIXES.some((suffix) => originHost.endsWith(suffix));

  return { origin: allowed ? header : null, allowed };
}

function applyCors(response: Response, origin: string | null): Response {
  const existing = response.headers.get("Vary");
  response.headers.set("Vary", existing ? `${existing}, Origin` : "Origin");
  if (origin) {
    response.headers.set("Access-Control-Allow-Origin", origin);
    response.headers.set("Access-Control-Allow-Credentials", "true");
    response.headers.set("Access-Control-Expose-Headers", "Content-Type");
  }
  return response;
}

function preflight(): Response {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "600",
      Vary: "Origin",
    },
  });
}

/* ------------------------------------------------------------------- utils */

function randomToken(bytes = 32): string {
  const buffer = new Uint8Array(bytes);
  crypto.getRandomValues(buffer);
  return [...buffer].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomSeed(): number {
  const buffer = new Uint32Array(1);
  crypto.getRandomValues(buffer);
  return buffer[0] >>> 1;
}

function hex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256(value: string): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: new TextEncoder().encode(salt), iterations: 100_000, hash: "SHA-256" },
    key,
    256,
  );
  return hex(bits);
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function parseCookies(request: Request): Record<string, string> {
  const header = request.headers.get("Cookie") ?? "";
  const out: Record<string, string> = {};
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    out[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
  }
  return out;
}

function cookie(ctx: Ctx, name: string, value: string, maxAge: number): string {
  const bits = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    `SameSite=${ctx.sameSite}`,
    `Max-Age=${maxAge}`,
  ];
  if (ctx.secure || ctx.sameSite === "None") bits.push("Secure");
  if (ctx.sameSite === "None") bits.push("Partitioned");
  return bits.join("; ");
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > BODY_LIMIT) throw new HttpError(413, "Request body too large.");
  if (!text) return {};
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("shape");
    return parsed as Record<string, unknown>;
  } catch {
    throw new HttpError(400, "Invalid JSON body.");
  }
}

function cleanName(value: unknown): string {
  const name = String(value ?? "").trim().replace(/\s+/g, " ");
  if (!/^[A-Za-z0-9][A-Za-z0-9 _.'-]{2,15}$/.test(name)) {
    throw new HttpError(400, "Name must be 3-16 characters: letters, numbers, spaces, _ . ' -");
  }
  return name;
}

function cleanPassword(value: unknown): string {
  const password = String(value ?? "");
  if (password.length < 8 || password.length > 128) throw new HttpError(400, "Password must be 8-128 characters.");
  return password;
}

function cleanDifficulty(value: unknown, fallback: Difficulty): Difficulty {
  return DIFFICULTY_VALUES.includes(value as Difficulty) ? (value as Difficulty) : fallback;
}

function clampSeats(value: unknown): number {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return 4;
  return Math.max(MIN_SEATS, Math.min(MAX_SEATS, n));
}

function numeric(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = (error as { code?: unknown }).code;
  if (code === "23505" || code === 2067 || code === 1555) return true;
  const message = String((error as { message?: unknown }).message ?? "");
  return /unique constraint|duplicate key/i.test(message);
}

async function rateLimited(ctx: Ctx): Promise<boolean> {
  const since = Date.now() - ATTEMPT_WINDOW_MS;
  const row = await ctx.env.DB.prepare("SELECT COUNT(*) AS n FROM auth_attempts WHERE ip = ? AND ts > ?")
    .bind(ctx.ip, since)
    .first<{ n: number | string }>();
  return numeric(row?.n) >= ATTEMPT_LIMIT;
}

async function noteFailure(ctx: Ctx): Promise<void> {
  await ctx.env.DB.prepare("INSERT INTO auth_attempts (ip, ts) VALUES (?, ?)").bind(ctx.ip, Date.now()).run();
}

/* --------------------------------------------------------------------- auth */

async function currentUser(ctx: Ctx, request: Request): Promise<UserRow | null> {
  const token = parseCookies(request)[SESSION_COOKIE];
  if (!token || token.length < 32) return null;
  const tokenHash = await sha256(token);
  const row = await ctx.env.DB.prepare(
    "SELECT u.*, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?",
  )
    .bind(tokenHash)
    .first<UserRow & { expires_at: number }>();
  if (!row) return null;
  if (numeric(row.expires_at) < Date.now()) {
    await ctx.env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
    return null;
  }
  return row;
}

async function startSession(ctx: Ctx, userId: string): Promise<string[]> {
  const token = randomToken();
  const tokenHash = await sha256(token);
  const now = Date.now();
  await ctx.env.DB.prepare("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)")
    .bind(tokenHash, userId, now, now + SESSION_TTL)
    .run();
  return [cookie(ctx, SESSION_COOKIE, token, SESSION_TTL / 1000)];
}

function profileCookie(ctx: Ctx, user: UserRow): string {
  const rank = rankFromRating(user.rating);
  return cookie(
    ctx,
    PROFILE_COOKIE,
    JSON.stringify({ n: user.name, r: user.rating, t: rank.label, d: user.deck }),
    60 * 60 * 24 * 30,
  );
}

async function userPayload(env: ApiEnv, user: UserRow) {
  const progress = await env.DB.prepare(
    "SELECT game_id AS gameId, played, wins, best_finish AS bestFinish FROM progress WHERE user_id = ?",
  )
    .bind(user.id)
    .all<{ gameId: string; played: number; wins: number; bestFinish: number }>();
  const rank = rankFromRating(user.rating);
  return {
    user: {
      id: user.id,
      name: user.name,
      rating: numeric(user.rating),
      rank,
      wins: numeric(user.wins),
      losses: numeric(user.losses),
      played: numeric(user.played),
      streak: numeric(user.streak),
      bestStreak: numeric(user.best_streak),
      deck: user.deck,
      isGuest: numeric(user.is_guest) === 1,
    },
    progress: (progress.results ?? []).map((row) => ({
      gameId: row.gameId,
      played: numeric(row.played),
      wins: numeric(row.wins),
      bestFinish: numeric(row.bestFinish),
    })),
  };
}

/* ------------------------------------------------------------------ matches */

function validateVariant(gameId: GameId, variant: unknown): string {
  const meta = CATALOG.find((game) => game.id === gameId);
  if (!meta) throw new HttpError(400, "Unknown game.");
  const requested = String(variant ?? "");
  return meta.variants.some((v) => v.id === requested) ? requested : meta.variants[0].id;
}

function botsFor(players: MatchPlayer[], seats: number): MatchPlayer[] {
  const out = [...players];
  for (let seat = players.length; seat < seats; seat++) {
    out.push({
      seat,
      userId: null,
      name: BOT_NAMES[(seat * 3 + players.length) % BOT_NAMES.length],
      bot: true,
      ready: true,
    });
  }
  return out;
}

async function loadMatch(env: ApiEnv, id: string): Promise<MatchRow> {
  const row = await env.DB.prepare("SELECT * FROM matches WHERE id = ?").bind(id).first<MatchRow>();
  if (!row) throw new HttpError(404, "Table not found.");
  return row;
}

function saveMatch(env: ApiEnv, match: MatchRow): Promise<unknown> {
  return env.DB.prepare("UPDATE matches SET state = ?, players = ?, status = ?, settled = ?, updated_at = ? WHERE id = ?")
    .bind(match.state, match.players, match.status, match.settled, match.updated_at, match.id)
    .run();
}

async function settleRanked(env: ApiEnv, match: MatchRow) {
  if (!match.ranked || match.settled) return null;
  const engine = engineFor(match.game_id);
  if (!engine) return null;
  const state = JSON.parse(match.state);
  if (!engine.over(state)) return null;
  const players = JSON.parse(match.players) as MatchPlayer[];
  const human = players.find((p) => !p.bot && p.userId);
  if (!human?.userId) return null;

  // Only one request may settle a hand, even when several tabs poll at once.
  const claim = await env.DB.prepare("UPDATE matches SET settled = 1 WHERE id = ? AND settled = 0")
    .bind(match.id)
    .run<unknown>();
  if (!claim.meta?.changes) return null;

  const user = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(human.userId).first<UserRow>();
  if (!user) return null;
  const standings = engine.standings(state) as number[];
  const score = placementScore(human.seat, standings);
  const before = numeric(user.rating);
  const delta = eloDelta(before, opponentRatingFor(match.difficulty as Difficulty), score);
  const after = Math.max(0, before + delta);
  const won = standings[0] === human.seat;
  const streak = won ? numeric(user.streak) + 1 : 0;
  await env.DB.prepare(
    "UPDATE users SET rating = ?, played = played + 1, wins = wins + ?, losses = losses + ?, streak = ?, best_streak = ?, last_seen = ? WHERE id = ?",
  )
    .bind(after, won ? 1 : 0, won ? 0 : 1, streak, Math.max(numeric(user.best_streak), streak), Date.now(), user.id)
    .run();
  const bestFinish = standings.indexOf(human.seat) + 1;
  // Plain select + update/insert keeps the same SQL valid on SQLite and Postgres.
  const previous = await env.DB.prepare("SELECT played, wins, best_finish FROM progress WHERE user_id = ? AND game_id = ?")
    .bind(user.id, match.game_id)
    .first<{ played: number; wins: number; best_finish: number }>();
  if (previous) {
    const keptBest = numeric(previous.best_finish) === 0 ? bestFinish : Math.min(numeric(previous.best_finish), bestFinish);
    await env.DB.prepare("UPDATE progress SET played = ?, wins = ?, best_finish = ? WHERE user_id = ? AND game_id = ?")
      .bind(numeric(previous.played) + 1, numeric(previous.wins) + (won ? 1 : 0), keptBest, user.id, match.game_id)
      .run();
  } else {
    await env.DB.prepare("INSERT INTO progress (user_id, game_id, played, wins, best_finish) VALUES (?, ?, 1, ?, ?)")
      .bind(user.id, match.game_id, won ? 1 : 0, bestFinish)
      .run();
  }
  const rank = rankFromRating(after);
  return { before, after, delta, label: rank.label, tier: rank.tier, division: rank.division };
}

async function snapshot(env: ApiEnv, match: MatchRow, user: UserRow, rating: unknown = null) {
  const engine = engineFor(match.game_id);
  if (!engine) throw new HttpError(500, "Engine unavailable.");
  const players = JSON.parse(match.players) as MatchPlayer[];
  const seat = players.find((p) => p.userId === user.id)?.seat;
  if (match.status !== "lobby" && seat === undefined) throw new HttpError(403, "You are not seated at this table.");
  const state = JSON.parse(match.state);
  const view = match.status === "lobby" ? null : engine.view(state, seat ?? 0, players.map((p) => p.name));
  return {
    id: match.id,
    code: match.code,
    gameId: match.game_id,
    variant: match.variant,
    seats: numeric(match.seats),
    ranked: numeric(match.ranked) === 1,
    difficulty: match.difficulty,
    status: match.status,
    you: seat ?? null,
    isOwner: match.owner === user.id,
    players,
    view,
    rating,
  };
}

/**
 * Advances bot seats. One action per request keeps the table readable while the
 * client polls quickly, so a hand moves at a natural pace on the server.
 */
async function tick(env: ApiEnv, match: MatchRow): Promise<void> {
  if (match.status !== "playing") return;
  const engine = engineFor(match.game_id);
  if (!engine) return;
  const state = JSON.parse(match.state);
  if (engine.over(state)) {
    match.status = "over";
    await saveMatch(env, match);
    return;
  }
  if (Date.now() - numeric(match.updated_at) < BOT_PACE) return;
  const actor = engine.actor(state);
  if (actor === null) return;
  const players = JSON.parse(match.players) as MatchPlayer[];
  const player = players.find((p) => p.seat === actor);
  if (!player?.bot) return;
  const names = players.map((p) => p.name);

  // A model miss must never stall the table: walk the advertised legal moves.
  const candidates: GameAction[] = [
    engine.bot(state, actor, match.difficulty as Difficulty),
    ...engine.view(state, actor, names).actions.slice(0, 6),
  ];
  let applied: { state: typeof state } | null = null;
  let lastError = "";
  for (const candidate of candidates) {
    const attempt = engine.act(state, actor, candidate);
    if (!attempt.error) {
      applied = attempt;
      break;
    }
    lastError = attempt.error;
  }
  if (!applied) {
    console.error("bot action rejected", match.game_id, lastError, JSON.stringify(candidates[0]));
    return;
  }
  match.state = JSON.stringify(applied.state);
  match.updated_at = Date.now();
  if (engine.over(applied.state)) match.status = "over";
  await saveMatch(env, match);
}

async function createMatch(
  ctx: Ctx,
  user: UserRow,
  options: { gameId: GameId; variant: string; seats: number; ranked: boolean; difficulty: Difficulty },
): Promise<MatchRow> {
  const engine = engineFor(options.gameId);
  if (!engine) throw new HttpError(500, "Engine unavailable.");
  const now = Date.now();
  const active = await ctx.env.DB.prepare("SELECT COUNT(*) AS n FROM matches WHERE owner = ? AND status != 'over'")
    .bind(user.id)
    .first<{ n: number | string }>();
  if (numeric(active?.n) >= OPEN_MATCH_LIMIT) throw new HttpError(429, "Finish a few open tables first.");
  await ctx.env.DB.prepare("DELETE FROM matches WHERE updated_at < ?").bind(now - STALE_MATCH_MS).run();

  const players = botsFor([{ seat: 0, userId: user.id, name: user.name, bot: false, ready: true }], options.seats);
  const state = engine.create({ seats: options.seats, seed: randomSeed(), variant: options.variant });
  const id = `${options.ranked ? "m" : "c"}_${crypto.randomUUID()}`;
  await ctx.env.DB.prepare(
    `INSERT INTO matches (id, code, game_id, variant, seats, state, players, status, ranked, difficulty, owner, settled, updated_at, created_at)
     VALUES (?, NULL, ?, ?, ?, ?, ?, 'playing', ?, ?, ?, 0, ?, ?)`,
  )
    .bind(
      id,
      options.gameId,
      options.variant,
      options.seats,
      JSON.stringify(state),
      JSON.stringify(players),
      options.ranked ? 1 : 0,
      options.difficulty,
      user.id,
      now,
      now,
    )
    .run();
  return loadMatch(ctx.env, id);
}

/* --------------------------------------------------------------- chat/friends */

const COMMUNITY_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS chat_messages (
    id TEXT PRIMARY KEY,
    match_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    text TEXT NOT NULL,
    created_at BIGINT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_chat_match ON chat_messages(match_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS friendships (
    pair_low TEXT NOT NULL,
    pair_high TEXT NOT NULL,
    status TEXT NOT NULL,
    requested_by TEXT NOT NULL,
    created_at BIGINT NOT NULL,
    PRIMARY KEY (pair_low, pair_high)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_friendships_high ON friendships(pair_high)`,
];

const schemaReady = new WeakMap<object, Promise<void>>();

/** Creates the chat and friendship tables once per worker instance. */
function ensureCommunitySchema(env: ApiEnv): Promise<void> {
  const key = env.DB as unknown as object;
  let pending = schemaReady.get(key);
  if (!pending) {
    pending = (async () => {
      for (const sql of COMMUNITY_SCHEMA) await env.DB.prepare(sql).run();
    })();
    pending.catch(() => schemaReady.delete(key));
    schemaReady.set(key, pending);
  }
  return pending;
}

function cleanChat(value: unknown): string {
  const text = String(value ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) throw new HttpError(400, "Type a message first.");
  if (text.length > 240) throw new HttpError(400, "Keep messages under 240 characters.");
  return text;
}

function nickname(value: unknown): string {
  const name = String(value ?? "").trim();
  if (!name) throw new HttpError(400, "Enter a name.");
  if (name.length > 16) throw new HttpError(400, "Names stop at 16 characters.");
  return name.toLowerCase();
}

interface FriendRow {
  id: string;
  name: string;
  rating: number | string;
  status: string;
  requested_by: string;
}

function friendEntry(row: FriendRow) {
  const rating = numeric(row.rating);
  return { id: row.id, name: row.name, rating, label: rankFromRating(rating).label };
}

async function pairRow(env: ApiEnv, low: string, high: string) {
  return env.DB.prepare("SELECT * FROM friendships WHERE pair_low = ? AND pair_high = ?")
    .bind(low, high)
    .first<{ pair_low: string; pair_high: string; status: string; requested_by: string }>();
}

function pairOf(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

function requireSeat(match: MatchRow, userId: string): void {
  const players = JSON.parse(match.players) as MatchPlayer[];
  if (!players.some((p) => p.userId === userId)) {
    throw new HttpError(403, "You are not seated at this table.");
  }
}

/* ------------------------------------------------------------------- routes */

async function handleRoute(ctx: Ctx, request: Request): Promise<Response> {
  const { env, url } = ctx;
  const parts = url.pathname.split("/").filter(Boolean);
  const method = request.method;

  if (parts[1] === "health" && parts.length === 2 && method === "GET") {
    return json({
      ok: true,
      app: env.APP_NAME ?? "CardMaxxin",
      games: CATALOG.map((game) => game.id),
      now: Date.now(),
    });
  }

  if (parts[1] === "session" && parts[2] === "guest" && method === "POST") {
    const body = await readBody(request);
    const name = cleanName(body.name);
    const id = `u_${crypto.randomUUID()}`;
    const now = Date.now();
    await env.DB.prepare(
      `INSERT INTO users (id, name, name_key, is_guest, rating, deck, created_at, last_seen)
       VALUES (?, ?, ?, 1, 0, 'ivory', ?, ?)`,
    )
      .bind(id, name, `g:${id}`, now, now)
      .run();
    const user = (await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(id).first<UserRow>())!;
    const cookies = [...(await startSession(ctx, id)), profileCookie(ctx, user)];
    return withCookies(await userPayload(env, user), cookies);
  }

  if (parts[1] === "auth" && parts[2] === "signup" && method === "POST") {
    if (await rateLimited(ctx)) throw new HttpError(429, "Too many attempts. Try again in 15 minutes.");
    const body = await readBody(request);
    const name = cleanName(body.name);
    const password = cleanPassword(body.password);
    const nameKey = name.toLowerCase();
    const existingSession = await currentUser(ctx, request);
    const clash = await env.DB.prepare("SELECT id FROM users WHERE name_key = ?")
      .bind(nameKey)
      .first<{ id: string }>();
    if (clash && clash.id !== existingSession?.id) throw new HttpError(409, "That name is already taken.");
    const salt = randomToken(16);
    const hash = await hashPassword(password, salt);
    const now = Date.now();
    let userId: string;
    try {
      if (existingSession && numeric(existingSession.is_guest) === 1) {
        userId = existingSession.id;
        await env.DB.prepare(
          "UPDATE users SET name = ?, name_key = ?, pass_hash = ?, pass_salt = ?, is_guest = 0, last_seen = ? WHERE id = ?",
        )
          .bind(name, nameKey, hash, salt, now, userId)
          .run();
      } else {
        userId = `u_${crypto.randomUUID()}`;
        await env.DB.prepare(
          `INSERT INTO users (id, name, name_key, pass_hash, pass_salt, is_guest, rating, deck, created_at, last_seen)
           VALUES (?, ?, ?, ?, ?, 0, ?, 'ivory', ?, ?)`,
        )
          .bind(userId, name, nameKey, hash, salt, 0, now, now)
          .run();
      }
    } catch (error) {
      if (isUniqueViolation(error)) {
        await noteFailure(ctx);
        throw new HttpError(409, "That name is already taken.");
      }
      throw error;
    }
    const user = (await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(userId).first<UserRow>())!;
    const cookies = [...(await startSession(ctx, userId)), profileCookie(ctx, user)];
    return withCookies(await userPayload(env, user), cookies);
  }

  if (parts[1] === "auth" && parts[2] === "login" && method === "POST") {
    if (await rateLimited(ctx)) throw new HttpError(429, "Too many attempts. Try again in 15 minutes.");
    const body = await readBody(request);
    const name = cleanName(body.name);
    const password = cleanPassword(body.password);
    const user = await env.DB.prepare("SELECT * FROM users WHERE name_key = ? AND is_guest = 0")
      .bind(name.toLowerCase())
      .first<UserRow>();
    const salt = user?.pass_salt ?? "missing-account-salt";
    const hash = await hashPassword(password, salt);
    if (!user || !user.pass_hash || !safeEqual(hash, user.pass_hash)) {
      await noteFailure(ctx);
      throw new HttpError(401, "Name or password is incorrect.");
    }
    await env.DB.prepare("UPDATE users SET last_seen = ? WHERE id = ?").bind(Date.now(), user.id).run();
    const cookies = [...(await startSession(ctx, user.id)), profileCookie(ctx, user)];
    return withCookies(await userPayload(env, user), cookies);
  }

  if (parts[1] === "auth" && parts[2] === "logout" && method === "POST") {
    const token = parseCookies(request)[SESSION_COOKIE];
    if (token) {
      const tokenHash = await sha256(token);
      await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
    }
    return withCookies({ ok: true }, [
      cookie(ctx, SESSION_COOKIE, "", 0),
      cookie(ctx, PROFILE_COOKIE, "", 0),
    ]);
  }

  const user = await currentUser(ctx, request);
  if (!user) throw new HttpError(401, "Sign in to continue.");

  if (parts[1] === "me" && parts.length === 2 && method === "GET") {
    const response = json(await userPayload(env, user));
    response.headers.append("Set-Cookie", profileCookie(ctx, user));
    return response;
  }

  if (parts[1] === "me" && parts[2] === "settings" && method === "POST") {
    const body = await readBody(request);
    const deck = String(body.deck ?? "");
    if (!isDeckTheme(deck)) throw new HttpError(400, "Unknown deck theme.");
    await env.DB.prepare("UPDATE users SET deck = ? WHERE id = ?").bind(deck, user.id).run();
    const fresh = (await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(user.id).first<UserRow>())!;
    const response = json({ ok: true, deck });
    response.headers.append("Set-Cookie", profileCookie(ctx, fresh));
    return response;
  }

  if (parts[1] === "me" && parts[2] === "name" && method === "POST") {
    if (numeric(user.is_guest) !== 1) throw new HttpError(400, "Accounts keep the name chosen at signup.");
    const body = await readBody(request);
    const name = cleanName(body.name);
    const clash = await env.DB.prepare("SELECT id FROM users WHERE name_key = ? AND is_guest = 0")
      .bind(name.toLowerCase())
      .first<{ id: string }>();
    if (clash) throw new HttpError(409, "That name belongs to an account.");
    await env.DB.prepare("UPDATE users SET name = ?, last_seen = ? WHERE id = ?").bind(name, Date.now(), user.id).run();
    const fresh = (await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(user.id).first<UserRow>())!;
    const response = json(await userPayload(env, fresh));
    response.headers.append("Set-Cookie", profileCookie(ctx, fresh));
    return response;
  }

  if (parts[1] === "leaderboard" && method === "GET") {
    const rows = await env.DB.prepare(
      "SELECT name, rating, wins, played FROM users WHERE is_guest = 0 ORDER BY rating DESC LIMIT 20",
    ).all<{ name: string; rating: number; wins: number; played: number }>();
    return json({
      entries: (rows.results ?? []).map((row, index) => ({
        position: index + 1,
        name: row.name,
        rating: numeric(row.rating),
        wins: numeric(row.wins),
        played: numeric(row.played),
        label: rankFromRating(numeric(row.rating)).label,
      })),
    });
  }

  if (parts[1] === "matches" && parts.length === 2 && method === "POST") {
    const body = await readBody(request);
    const gameId = String(body.gameId ?? "");
    if (!isGameId(gameId)) throw new HttpError(400, "Unknown game.");
    const ranked = body.mode !== "casual";
    const variant = validateVariant(gameId, body.variant);
    const seats = clampSeats(body.seats);
    const difficulty = ranked ? botDifficultyFor(numeric(user.rating)) : cleanDifficulty(body.difficulty, "normal");
    const match = await createMatch(ctx, user, { gameId, variant, seats, ranked, difficulty });
    return json(await snapshot(env, match, user));
  }

  if (parts[1] === "matches" && parts.length === 3 && method === "GET") {
    const match = await loadMatch(env, parts[2]);
    await tick(env, match);
    const fresh = await loadMatch(env, match.id);
    const rating = fresh.status === "over" ? await settleRanked(env, fresh) : null;
    return json(await snapshot(env, fresh, user, rating));
  }

  if (parts[1] === "matches" && parts[3] === "action" && parts.length === 4 && method === "POST") {
    const match = await loadMatch(env, parts[2]);
    if (match.status !== "playing") throw new HttpError(409, "That hand is not live.");
    const players = JSON.parse(match.players) as MatchPlayer[];
    const player = players.find((p) => p.userId === user.id);
    if (!player) throw new HttpError(403, "You are not seated at this table.");
    const engine = engineFor(match.game_id);
    if (!engine) throw new HttpError(500, "Engine unavailable.");
    const state = JSON.parse(match.state);
    if (engine.over(state)) throw new HttpError(409, "That hand is finished.");
    const body = await readBody(request);
    const action = body.action as GameAction;
    if (!action || typeof action !== "object" || typeof action.type !== "string") {
      throw new HttpError(400, "Missing action.");
    }
    const result = engine.act(state, player.seat, action);
    if (result.error) throw new HttpError(400, result.error);
    match.state = JSON.stringify(result.state);
    match.updated_at = Date.now();
    if (engine.over(result.state)) match.status = "over";
    await saveMatch(env, match);
    const fresh = await loadMatch(env, match.id);
    // Give the next bot its turn inside the same response so the table answers immediately.
    await tick(env, fresh);
    const dealt = await loadMatch(env, match.id);
    const rating = dealt.status === "over" ? await settleRanked(env, dealt) : null;
    return json(await snapshot(env, dealt, user, rating));
  }

  if (parts[1] === "matches" && parts[3] === "rematch" && parts.length === 4 && method === "POST") {
    const match = await loadMatch(env, parts[2]);
    const players = JSON.parse(match.players) as MatchPlayer[];
    if (!players.some((p) => p.userId === user.id)) throw new HttpError(403, "You are not seated at this table.");
    if (match.code) throw new HttpError(400, "Party tables restart from the rooms page.");
    const gameId = match.game_id as GameId;
    if (!isGameId(gameId)) throw new HttpError(500, "Unknown game.");
    const next = await createMatch(ctx, user, {
      gameId,
      variant: match.variant,
      seats: clampSeats(match.seats),
      ranked: numeric(match.ranked) === 1,
      difficulty: cleanDifficulty(match.difficulty, botDifficultyFor(numeric(user.rating))),
    });
    return json(await snapshot(env, next, user));
  }

  if (parts[1] === "rooms" && parts.length === 2 && method === "POST") {
    const body = await readBody(request);
    const gameId = String(body.gameId ?? "");
    if (!isGameId(gameId)) throw new HttpError(400, "Unknown game.");
    const variant = validateVariant(gameId, body.variant);
    const seats = clampSeats(body.seats);
    const difficulty = cleanDifficulty(body.difficulty, "normal");
    const id = `r_${crypto.randomUUID()}`;
    let code = "";
    for (let attempt = 0; attempt < 8; attempt++) {
      code = Array.from(crypto.getRandomValues(new Uint8Array(6)))
        .map((n) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[n % 32])
        .join("");
      const clash = await env.DB.prepare("SELECT id FROM matches WHERE code = ?").bind(code).first<{ id: string }>();
      if (!clash) break;
    }
    const players: MatchPlayer[] = [{ seat: 0, userId: user.id, name: user.name, bot: false, ready: true }];
    const now = Date.now();
    await env.DB.prepare("DELETE FROM matches WHERE updated_at < ?").bind(now - STALE_MATCH_MS).run();
    await env.DB.prepare(
      `INSERT INTO matches (id, code, game_id, variant, seats, state, players, status, ranked, difficulty, owner, settled, updated_at, created_at)
       VALUES (?, ?, ?, ?, ?, '{}', ?, 'lobby', 0, ?, ?, 0, ?, ?)`,
    )
      .bind(id, code, gameId, variant, seats, JSON.stringify(players), difficulty, user.id, now, now)
      .run();
    const match = await loadMatch(env, id);
    return json(await snapshot(env, match, user));
  }

  if (parts[1] === "rooms" && parts[2] === "join" && method === "POST") {
    const body = await readBody(request);
    const code = String(body.code ?? "").trim().toUpperCase();
    if (!/^[A-Z0-9]{4,8}$/.test(code)) throw new HttpError(400, "Enter the 6-character party code.");
    const match = await env.DB.prepare("SELECT * FROM matches WHERE code = ?").bind(code).first<MatchRow>();
    if (!match) throw new HttpError(404, "No table with that code.");
    if (match.status !== "lobby") throw new HttpError(409, "That table has already started.");
    const players = JSON.parse(match.players) as MatchPlayer[];
    if (!players.some((p) => p.userId === user.id)) {
      if (players.length >= numeric(match.seats)) throw new HttpError(409, "That table is full.");
      players.push({ seat: players.length, userId: user.id, name: user.name, bot: false, ready: true });
      match.players = JSON.stringify(players);
      await env.DB.prepare("UPDATE matches SET players = ?, updated_at = ? WHERE id = ?")
        .bind(match.players, Date.now(), match.id)
        .run();
    }
    return json(await snapshot(env, match, user));
  }

  if (parts[1] === "rooms" && parts[3] === "start" && parts.length === 4 && method === "POST") {
    const match = await loadMatch(env, parts[2]);
    if (match.owner !== user.id) throw new HttpError(403, "Only the host can start.");
    if (match.status !== "lobby") throw new HttpError(409, "Already started.");
    const engine = engineFor(match.game_id);
    if (!engine) throw new HttpError(500, "Engine unavailable.");
    const humans = JSON.parse(match.players) as MatchPlayer[];
    const players = botsFor(
      humans.map((p, index) => ({ ...p, seat: index })),
      numeric(match.seats),
    );
    const state = engine.create({ seats: numeric(match.seats), seed: randomSeed(), variant: match.variant });
    match.players = JSON.stringify(players);
    match.state = JSON.stringify(state);
    match.status = "playing";
    match.updated_at = Date.now();
    await env.DB.prepare(
      "UPDATE matches SET players = ?, state = ?, status = 'playing', updated_at = ? WHERE id = ?",
    )
      .bind(match.players, match.state, match.updated_at, match.id)
      .run();
    return json(await snapshot(env, match, user));
  }

  if (parts[1] === "rooms" && parts[3] === "leave" && parts.length === 4 && method === "POST") {
    const match = await loadMatch(env, parts[2]);
    if (match.status !== "lobby") throw new HttpError(409, "You cannot leave a live hand.");
    const players = JSON.parse(match.players) as MatchPlayer[];
    if (match.owner === user.id) {
      await env.DB.prepare("DELETE FROM matches WHERE id = ?").bind(match.id).run();
      return json({ ok: true, closed: true });
    }
    const remaining = players.filter((p) => p.userId !== user.id).map((p, index) => ({ ...p, seat: index }));
    await env.DB.prepare("UPDATE matches SET players = ?, updated_at = ? WHERE id = ?")
      .bind(JSON.stringify(remaining), Date.now(), match.id)
      .run();
    return json({ ok: true, closed: false });
  }

  if (parts[1] === "matches" && parts[3] === "chat" && parts.length === 4) {
    const match = await loadMatch(env, parts[2]);
    requireSeat(match, user.id);
    await ensureCommunitySchema(env);

    if (method === "GET") {
      const after = numeric(url.searchParams.get("after"), 0);
      const rows =
        after > 0
          ? await env.DB.prepare(
              "SELECT id, user_id, name, text, created_at FROM chat_messages WHERE match_id = ? AND created_at > ? ORDER BY created_at ASC LIMIT 100",
            )
              .bind(match.id, after)
              .all<{ id: string; user_id: string; name: string; text: string; created_at: number | string }>()
          : await env.DB.prepare(
              "SELECT id, user_id, name, text, created_at FROM chat_messages WHERE match_id = ? ORDER BY created_at DESC LIMIT 60",
            )
              .bind(match.id)
              .all<{ id: string; user_id: string; name: string; text: string; created_at: number | string }>();
      const list = (rows.results ?? []).slice();
      if (after <= 0) list.reverse();
      return json({
        messages: list.map((row) => ({
          id: row.id,
          userId: row.user_id,
          name: row.name,
          text: row.text,
          at: numeric(row.created_at),
        })),
      });
    }

    if (method === "POST") {
      const body = await readBody(request);
      const text = cleanChat(body.text);
      const message = { id: `msg_${crypto.randomUUID()}`, userId: user.id, name: user.name, text, at: Date.now() };
      await env.DB.prepare(
        "INSERT INTO chat_messages (id, match_id, user_id, name, text, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      )
        .bind(message.id, match.id, user.id, user.name, text, message.at)
        .run();
      return json({ message });
    }
  }

  if (parts[1] === "friends" && parts.length === 2 && method === "GET") {
    await ensureCommunitySchema(env);
    const rows = await env.DB.prepare(
      `SELECT u.id AS id, u.name AS name, u.rating AS rating, f.status AS status, f.requested_by AS requested_by
       FROM friendships f
       JOIN users u ON u.id = CASE WHEN f.pair_low = ? THEN f.pair_high ELSE f.pair_low END
       WHERE f.pair_low = ? OR f.pair_high = ?`,
    )
      .bind(user.id, user.id, user.id)
      .all<FriendRow>();
    const friends: FriendRow[] = [];
    const incoming: FriendRow[] = [];
    const outgoing: FriendRow[] = [];
    for (const row of rows.results ?? []) {
      if (row.status === "accepted") friends.push(row);
      else if (row.requested_by === user.id) outgoing.push(row);
      else incoming.push(row);
    }
    return json({
      friends: friends.map(friendEntry),
      incoming: incoming.map(friendEntry),
      outgoing: outgoing.map(friendEntry),
    });
  }

  if (parts[1] === "friends" && parts[2] === "request" && method === "POST") {
    await ensureCommunitySchema(env);
    const body = await readBody(request);
    let target: UserRow | null = null;
    if (body.userId) {
      target = await env.DB.prepare("SELECT * FROM users WHERE id = ?")
        .bind(String(body.userId))
        .first<UserRow>();
    } else if (body.name) {
      target = await env.DB.prepare("SELECT * FROM users WHERE LOWER(name) = ? ORDER BY created_at ASC LIMIT 1")
        .bind(nickname(body.name))
        .first<UserRow>();
    }
    if (!target) throw new HttpError(404, "No player with that name.");
    if (target.id === user.id) throw new HttpError(400, "You cannot add yourself.");

    const [low, high] = pairOf(user.id, target.id);
    const existing = await pairRow(env, low, high);
    if (existing) {
      if (existing.status === "accepted") throw new HttpError(409, "You are already friends.");
      if (existing.requested_by === user.id) return json({ ok: true, status: "pending" });
      await env.DB.prepare("UPDATE friendships SET status = 'accepted' WHERE pair_low = ? AND pair_high = ?")
        .bind(low, high)
        .run();
      return json({ ok: true, status: "accepted" });
    }

    await env.DB.prepare(
      "INSERT INTO friendships (pair_low, pair_high, status, requested_by, created_at) VALUES (?, ?, 'pending', ?, ?)",
    )
      .bind(low, high, user.id, Date.now())
      .run();
    return json({ ok: true, status: "pending" });
  }

  if (parts[1] === "friends" && parts[2] === "accept" && method === "POST") {
    await ensureCommunitySchema(env);
    const body = await readBody(request);
    const other = String(body.userId ?? "");
    if (!other) throw new HttpError(400, "Missing player.");
    const [low, high] = pairOf(user.id, other);
    const existing = await pairRow(env, low, high);
    if (!existing) throw new HttpError(404, "No request from that player.");
    if (existing.status === "accepted") return json({ ok: true, status: "accepted" });
    if (existing.requested_by === user.id) throw new HttpError(400, "That request is yours to wait on.");
    await env.DB.prepare("UPDATE friendships SET status = 'accepted' WHERE pair_low = ? AND pair_high = ?")
      .bind(low, high)
      .run();
    return json({ ok: true, status: "accepted" });
  }

  if (parts[1] === "friends" && parts[2] === "remove" && method === "POST") {
    await ensureCommunitySchema(env);
    const body = await readBody(request);
    const other = String(body.userId ?? "");
    if (!other) throw new HttpError(400, "Missing player.");
    const [low, high] = pairOf(user.id, other);
    await env.DB.prepare("DELETE FROM friendships WHERE pair_low = ? AND pair_high = ?")
      .bind(low, high)
      .run();
    return json({ ok: true });
  }

  throw new HttpError(404, "Unknown endpoint.");
}

/* ------------------------------------------------------------------- entry */

function clientIp(request: Request): string {
  const forwarded = request.headers.get("X-Forwarded-For") ?? "";
  return (
    request.headers.get("CF-Connecting-IP") ??
    forwarded.split(",")[0].trim() ??
    request.headers.get("X-Real-IP") ??
    "local"
  ) || "local";
}

/**
 * Runtime-neutral API. Both the Cloudflare Worker (`worker/index.ts`) and the
 * Vercel function (`api/[...path].ts`) call straight into this.
 */
export async function handleApi(request: Request, env: ApiEnv): Promise<Response> {
  const url = new URL(request.url);
  const cors = resolveOrigin(request, url, env);

  if (request.method === "OPTIONS") {
    if (!cors.allowed) return applyCors(new Response(null, { status: 403 }), null);
    return applyCors(preflight(), cors.origin);
  }

  const forwardedProto = request.headers.get("X-Forwarded-Proto");
  const ctx: Ctx = {
    env,
    url,
    secure: url.protocol === "https:" || forwardedProto === "https",
    sameSite: env.CROSS_SITE_COOKIES === "1" ? "None" : "Lax",
    ip: clientIp(request),
  };

  try {
    if (request.method !== "GET" && request.method !== "HEAD" && !cors.allowed) {
      throw new HttpError(403, "Cross-origin request blocked.");
    }
    if (request.method === "POST") {
      const contentType = request.headers.get("Content-Type") ?? "";
      if (!contentType.includes("application/json")) throw new HttpError(415, "Expected JSON.");
    }
    const response = noStore(await handleRoute(ctx, request));
    return applyCors(response, cors.origin);
  } catch (error) {
    if (error instanceof HttpError) {
      return applyCors(noStore(json({ error: error.message }, error.status)), cors.origin);
    }
    console.error("api failure", error);
    return applyCors(noStore(json({ error: "Something went wrong on the table." }, 500)), cors.origin);
  }
}

export type { Database, ApiEnv };
