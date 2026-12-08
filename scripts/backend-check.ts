/**
 * Backend smoke test. Runs the real API (server/app.ts) on the Postgres adapter
 * that Vercel uses, against an in-process PGlite database, and exercises auth,
 * CORS, casual/ranked matches, settlement and rooms.
 *
 *   npm run check:api
 */
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { handleApi } from "../server/app";
import { createPgDatabase, toPostgres } from "../server/pg";
import type { ApiEnv } from "../server/db";
import type { MatchSnapshot, MePayload, LeaderboardEntry } from "../src/lib/api";

// Controllable clock: every request moves the table 680ms forward, enough to
// clear the bot pace without pretending days have passed.
const realNow = Date.now;
let frozen = 1_700_000_000_000;
Date.now = () => frozen;

const HOST = "https://cardmaxxin.vercel.app";
let failures = 0;
let checks = 0;

function check(label: string, condition: boolean, detail = ""): void {
  checks += 1;
  if (condition) {
    console.log(`  ok   ${label}`);
    return;
  }
  failures += 1;
  console.log(`  FAIL ${label}${detail ? ` — ${detail}` : ""}`);
}

interface CallOptions {
  method?: string;
  body?: unknown;
  cookies?: string;
  origin?: string;
  url?: string;
  forwardedHost?: string;
  contentType?: string;
}

interface CallResult {
  status: number;
  data: any;
  cookies: string[];
  headers: Headers;
}

async function call(path: string, options: CallOptions = {}): Promise<CallResult> {
  frozen += 680;
  const method = options.method ?? (options.body === undefined ? "GET" : "POST");
  const headers = new Headers();
  if (options.origin !== null) headers.set("Origin", options.origin ?? HOST);
  if (options.forwardedHost) headers.set("X-Forwarded-Host", options.forwardedHost);
  headers.set("X-Forwarded-Proto", "https");
  if (options.body !== undefined) headers.set("Content-Type", options.contentType ?? "application/json");
  if (options.cookies) headers.set("Cookie", options.cookies);
  const response = await handleApi(
    new Request(`${options.url ?? HOST}${path}`, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    }),
    env,
  );
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  return {
    status: response.status,
    data,
    cookies: response.headers.getSetCookie?.() ?? [],
    headers: response.headers,
  };
}

function sessionFrom(cookies: string[]): string {
  const pair = cookies.find((value) => value.startsWith("cmx_session="));
  if (!pair) return "";
  return pair.split(";")[0];
}

const pglite = new PGlite();
await pglite.exec(readFileSync(new URL("../migrations/0002_postgres.sql", import.meta.url), "utf8"));

const env: ApiEnv = {
  DB: createPgDatabase({
    async query(sql: string, values?: unknown[]) {
      const result = await pglite.query(sql, values as unknown[]);
      return { rows: result.rows as Record<string, unknown>[], rowCount: result.affectedRows ?? 0 };
    },
  }),
  APP_NAME: "CardMaxxin",
};

console.log("schema\n");
const tables = await pglite.query<{ table_name: string }>(
  "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name",
);
check(
  "all five tables created",
  ["auth_attempts", "matches", "progress", "sessions", "users"].every((name) =>
    tables.rows.some((row) => row.table_name === name),
  ),
  tables.rows.map((row) => row.table_name).join(","),
);
check("placeholder conversion", toPostgres("a = ? AND b = ?") === "a = $1 AND b = $2");
check("placeholders inside strings untouched", toPostgres("x = '?' AND y = ?") === "x = '?' AND y = $1");

console.log("\nhealth + errors\n");
const health = await call("/api/health");
check("health is public", health.status === 200 && health.data.ok === true);
check("signed-out /api/me is 401", (await call("/api/me")).status === 401);
const notJson = await call("/api/session/guest", { body: { name: "Tester" }, contentType: "text/plain" });
check("non-JSON POST is 415", notJson.status === 415);

console.log("\norigin handling (the sign-up bug)\n");
const proxied = await call("/api/session/guest", {
  body: { name: "Proxy Guest" },
  url: "http://10.0.0.4:3000",
  forwardedHost: "pv-abc123.freebuff.site",
  origin: "https://pv-abc123.freebuff.site",
});
check("proxied same-host origin is accepted", proxied.status === 200, `status ${proxied.status} ${JSON.stringify(proxied.data)}`);
const ownOrigin = await call("/api/session/guest", { body: { name: "Own Guest" } });
check("same-origin sign-up works", ownOrigin.status === 200);
const vercelPreview = await call("/api/session/guest", {
  body: { name: "Preview Guest" },
  origin: "https://cardmaxxin-abc.vercel.app",
});
check("vercel preview origin is accepted", vercelPreview.status === 200);
const hostile = await call("/api/session/guest", { body: { name: "Evil Guest" }, origin: "https://evil.example" });
check("foreign origin is rejected", hostile.status === 403, `status ${hostile.status}`);
const preflight = await call("/api/auth/signup", { method: "OPTIONS", origin: "https://cardmaxxin-abc.vercel.app" });
check("preflight is 204", preflight.status === 204);
check(
  "preflight allows credentials",
  preflight.headers.get("Access-Control-Allow-Origin") === "https://cardmaxxin-abc.vercel.app" &&
    preflight.headers.get("Access-Control-Allow-Credentials") === "true",
);
const blockedPreflight = await call("/api/auth/signup", { method: "OPTIONS", origin: "https://evil.example" });
check("preflight from a foreign origin is refused", blockedPreflight.status === 403);

console.log("\nguest → account\n");
const guest = await call("/api/session/guest", { body: { name: "AzanH" } });
const guestCookie = sessionFrom(guest.cookies);
check("guest gets a session cookie", guest.status === 200 && guestCookie.length > 0);
check("guest gets a readable profile cookie", guest.cookies.some((value) => value.startsWith("cmx_profile=")));
const guestMe = await call("/api/me", { cookies: guestCookie });
check("guest can read /api/me", guestMe.status === 200 && guestMe.data.user.name === "AzanH");
const badName = await call("/api/session/guest", { body: { name: "x" } });
check("short name is refused", badName.status === 400);

const signup = await call("/api/auth/signup", { body: { name: "AzanH", password: "table-pass-1" }, cookies: guestCookie });
const accountCookie = sessionFrom(signup.cookies);
check("signup claims the guest seat", signup.status === 200 && signup.data.user.isGuest === false);
check("claimed seat keeps its id", signup.data.user.id === guest.data.user.id);
const duplicate = await call("/api/auth/signup", { body: { name: "AzanH", password: "another-pass" } });
check("duplicate name is 409", duplicate.status === 409, `status ${duplicate.status}`);
const wrongPass = await call("/api/auth/login", { body: { name: "AzanH", password: "not-the-pass" } });
check("wrong password is 401", wrongPass.status === 401);
const login = await call("/api/auth/login", { body: { name: "azanh", password: "table-pass-1" } });
check("login is case-insensitive", login.status === 200 && login.data.user.name === "AzanH");
const logout = await call("/api/auth/logout", { body: {}, cookies: accountCookie });
check("logout clears both cookies", logout.status === 200 && logout.cookies.length === 2, `${logout.cookies.length} cookies`);
check("the old session is dead", (await call("/api/me", { cookies: accountCookie })).status === 401);
const relogin = await call("/api/auth/login", { body: { name: "AzanH", password: "table-pass-1" } });
const activeCookie = sessionFrom(relogin.cookies);
check("signing back in mints a new session", relogin.status === 200 && activeCookie !== accountCookie);
check("unknown endpoint is 404", (await call("/api/nope", { cookies: activeCookie })).status === 404);

console.log("\ncasual table on the server\n");
const casual = await call("/api/matches", {
  body: { gameId: "uno", seats: 4, variant: "classic", difficulty: "hard", mode: "casual" },
  cookies: activeCookie,
});
check("casual match is created", casual.status === 200 && casual.data?.status === "playing", JSON.stringify(casual.data).slice(0, 160));
check("casual match is not ranked", casual.data?.ranked === false);
check("bots fill the seats", casual.data?.players?.length === 4 && casual.data.players.filter((p: any) => p.bot).length === 3);
check("server returns a view for the human", Boolean(casual.data?.view));

/** A complete move for the human seat, built the way each surface builds it. */
function chooseAction(gameId: string, snap: MatchSnapshot): { type: string; [key: string]: unknown } | null {
  const view = snap.view as any;
  if (!view) return null;
  const you = snap.you ?? 0;
  if (gameId === "bluff") {
    if (view.table.pendingWin !== null) {
      return view.actions.some((a: any) => a.type === "challenge") ? { type: "challenge" } : { type: "pass" };
    }
    const ranks: number[] = view.table.playableRanks ?? [];
    for (const rank of ranks) {
      const card = (view.hand ?? []).find((entry: any) => entry.r === rank);
      if (card) return { type: "play", rank, cards: [card.id] };
    }
    if (view.actions.some((a: any) => a.type === "challenge")) return { type: "challenge" };
    return null;
  }
  if (gameId === "teenpatti") {
    if (!view.table.seen_you) return { type: "see" };
    const chips = view.table.chips?.[you] ?? 0;
    const cost = view.table.callCost ?? 0;
    return chips >= cost ? { type: "chaal", cost } : { type: "pack" };
  }
  if (gameId === "sequence") {
    const moves: any[] = view.table.moves ?? [];
    const place = moves.find((move) => move.kind === "place" && move.cells.length > 0);
    if (place) return { type: "play", cardId: place.cardId, cell: place.cells[0] };
    const strike = moves.find((move) => move.kind === "strike" && move.cells.length > 0);
    if (strike) return { type: "strike", cardId: strike.cardId, cell: strike.cells[0] };
    const dead = moves.find((move) => move.kind === "dead");
    if (dead) return { type: "dead", cardId: dead.cardId };
    return (view.actions[0] as any) ?? null;
  }
  return (view.actions[0] as any) ?? null;
}

interface PlayedOut {
  last: CallResult;
  /** The first response that carried a rating delta, if any. */
  rating: MatchSnapshot["rating"];
}

async function playOut(id: string, cookies: string, label: string, gameId = "uno"): Promise<PlayedOut> {
  let rating: MatchSnapshot["rating"] = null;
  let signature = "";
  let stalls = 0;
  for (let step = 0; step < 20_000; step++) {
    const snap = await call(`/api/matches/${id}`, { cookies });
    if (snap.status !== 200) return { last: snap, rating };
    const data = snap.data as MatchSnapshot;
    if (data.rating) rating = data.rating;
    if (data.status === "over") return { last: snap, rating };
    const fingerprint = JSON.stringify(data.view?.table ?? {}) + (data.view?.log?.length ?? 0);
    if (fingerprint === signature) stalls += 1;
    else {
      signature = fingerprint;
      stalls = 0;
    }
    if (stalls > 120) throw new Error(`${label}: table stalled after ${step} polls`);
    const view = data.view;
    if (!view || view.turn === null || view.turn !== data.you) continue;
    const action = chooseAction(gameId, data);
    if (!action) throw new Error(`${label}: no legal action offered`);
    const move = await call(`/api/matches/${id}/action`, { method: "POST", cookies, body: { action } });
    if (move.status !== 200) {
      throw new Error(`${label}: action rejected (${JSON.stringify(action)}) — ${JSON.stringify(move.data)}`);
    }
    if ((move.data as MatchSnapshot).rating) rating = (move.data as MatchSnapshot).rating;
  }
  throw new Error(`${label}: hand did not finish`);
}

const casualEnd = await playOut(casual.data.id, activeCookie, "casual uno");
check("casual hand finishes on the server", casualEnd.last.data.status === "over");
check("casual hand settles no rating", casualEnd.rating === null);

console.log("\nevery engine finishes on the server\n");
for (const gameId of ["uno", "bluff", "teenpatti", "trumps", "sequence"]) {
  const table = await call("/api/matches", {
    body: { gameId, seats: 4, mode: "casual", difficulty: "normal" },
    cookies: activeCookie,
  });
  if (table.status !== 200) {
    check(`${gameId} table opens`, false, JSON.stringify(table.data).slice(0, 160));
    continue;
  }
  try {
    const end = await playOut(table.data.id, activeCookie, gameId, gameId);
    check(
      `${gameId} hand reaches a result`,
      end.last.data?.status === "over" &&
        Array.isArray(end.last.data?.view?.standings) &&
        end.last.data.view.standings.length === 4,
    );
  } catch (error) {
    check(`${gameId} hand reaches a result`, false, error instanceof Error ? error.message : String(error));
  }
}

console.log("\nranked settlement\n");
const ranked = await call("/api/matches", {
  body: { gameId: "uno", seats: 4, variant: "classic" },
  cookies: activeCookie,
});
check("ranked match is ranked", ranked.data?.ranked === true);
const rankedEnd = await playOut(ranked.data.id, activeCookie, "ranked uno");
check("ranked hand reports a rating delta", Boolean(rankedEnd.rating), JSON.stringify(rankedEnd.rating));
const afterMe = await call("/api/me", { cookies: activeCookie });
const storedRating = afterMe.data.user.rating as number;
check(
  "rating persisted to the profile",
  rankedEnd.rating ? storedRating === rankedEnd.rating.after : false,
  `stored ${storedRating} vs ${JSON.stringify(rankedEnd.rating)}`,
);
check("progress row recorded", (afterMe.data as MePayload).progress.length === 1);
const settleAgain = await call(`/api/matches/${ranked.data.id}`, { cookies: activeCookie });
check("a hand settles only once", settleAgain.data.rating === null);
const board = await call("/api/leaderboard", { cookies: activeCookie });
check(
  "leaderboard lists the account",
  board.status === 200 &&
    (board.data as { entries: LeaderboardEntry[] })?.entries?.some((entry) => entry.name === "AzanH") === true,
  `status ${board.status} ${JSON.stringify(board.data).slice(0, 160)}`,
);

console.log("\nrematch\n");
const rematch = await call(`/api/matches/${casual.data.id}/rematch`, { body: {}, cookies: activeCookie });
check(
  "rematch opens a fresh table",
  rematch.status === 200 && rematch.data?.id !== casual.data.id,
  `status ${rematch.status} ${JSON.stringify(rematch.data).slice(0, 160)}`,
);
check("rematch keeps the game and seats", rematch.data?.gameId === "uno" && rematch.data?.seats === 4);

console.log("\nprivate rooms\n");
const host = await call("/api/session/guest", { body: { name: "Mira" } });
const hostCookie = sessionFrom(host.cookies);
const room = await call("/api/rooms", {
  body: { gameId: "teenpatti", seats: 6, variant: "classic", difficulty: "normal" },
  cookies: hostCookie,
});
check("room opens with a party code", room.status === 200 && /^[A-Z0-9]{6}$/.test(room.data.code ?? ""), JSON.stringify(room.data));
const guestJoin = await call("/api/session/guest", { body: { name: "Kairo" } });
const joinCookie = sessionFrom(guestJoin.cookies);
const joined = await call("/api/rooms/join", { body: { code: room.data.code }, cookies: joinCookie });
check("second player joins by code", joined.status === 200 && joined.data.players.length === 2);
const start = await call(`/api/rooms/${room.data.id}/start`, { body: {}, cookies: hostCookie });
check("host starts and bots fill seats", start.status === 200 && start.data.players.length === 6 && start.data.status === "playing");
const stranger = await call("/api/session/guest", { body: { name: "Quill" } });
const late = await call("/api/rooms/join", { body: { code: room.data.code }, cookies: sessionFrom(stranger.cookies) });
check("started room refuses late joiners", late.status === 409);
const otherSeat = await call(`/api/matches/${room.data.id}`, { cookies: joinCookie });
check("guest sees their own seat", otherSeat.status === 200 && otherSeat.data.you === 1);
check("guest receives a private view", Boolean(otherSeat.data.view) && otherSeat.data.view.you === 1);
const outsiderView = await call(`/api/matches/${room.data.id}`, { cookies: sessionFrom(stranger.cookies) });
check("unseated player is refused the table", outsiderView.status === 403);

console.log("\nsecurity + limits\n");
const noJson = await call("/api/matches", { body: { gameId: "uno" }, cookies: activeCookie, contentType: "application/x-www-form-urlencoded" });
check("content type is enforced", noJson.status === 415);
const badGame = await call("/api/matches", { body: { gameId: "poker" }, cookies: activeCookie });
check("unknown game is 400", badGame.status === 400);
const flip = await call(`/api/matches/${room.data.id}/action`, { body: { action: { type: "nope" } }, cookies: joinCookie });
check("nonsense action is refused", flip.status === 400);
const hostLeave = await call(`/api/rooms/${room.data.id}/leave`, { body: {}, cookies: hostCookie });
check("live room cannot be abandoned", hostLeave.status === 409);
const rename = await call("/api/me/name", {
  body: { name: "Mira B" },
  cookies: sessionFrom((await call("/api/session/guest", { body: { name: "Mira C" } })).cookies),
});
check("guest can rename", rename.status === 200 && rename.data.user.name === "Mira B");
const accountRename = await call("/api/me/name", { body: { name: "Someone" }, cookies: activeCookie });
check("accounts cannot rename", accountRename.status === 400);
const settings = await call("/api/me/settings", { body: { deck: "noir" }, cookies: activeCookie });
check("deck setting accepts a real theme", settings.status === 200);
const badDeck = await call("/api/me/settings", { body: { deck: "plaid" }, cookies: activeCookie });
check("deck setting rejects unknown themes", badDeck.status === 400);

await pglite.close();
Date.now = realNow;

console.log(`\n${checks - failures}/${checks} checks passed`);
if (failures > 0) process.exitCode = 1;
