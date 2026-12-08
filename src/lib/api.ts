import type { Difficulty, GameAction, GameId, GameView } from "../games/types";

/** Empty means same-origin `/api`, which is what Vercel and Cloudflare both use. */
const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "");

export function apiUrl(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  return `${API_BASE}${path}`;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const method = options.method ?? (options.body === undefined ? "GET" : "POST");
  const response = await fetch(apiUrl(path), {
    method,
    // "include" also covers same-origin; it only matters for a split API host.
    credentials: "include",
    headers: options.body === undefined ? undefined : { "Content-Type": "application/json" },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok) {
    const message =
      payload && typeof payload === "object" && "error" in payload
        ? String((payload as { error: unknown }).error)
        : "Request failed.";
    throw new ApiError(response.status, message);
  }
  return payload as T;
}

export interface RankDTO {
  rating: number;
  tier: string;
  division: number;
  label: string;
  tierIndex: number;
  band: "low" | "mid" | "high";
  divisionFloor: number;
  divisionCeiling: number;
  progress: number;
}

export interface ProfileUser {
  id: string;
  name: string;
  rating: number;
  rank: RankDTO;
  wins: number;
  losses: number;
  played: number;
  streak: number;
  bestStreak: number;
  deck: string;
  isGuest: boolean;
}

export interface ProgressRow {
  gameId: string;
  played: number;
  wins: number;
  bestFinish: number;
}

export interface MePayload {
  user: ProfileUser;
  progress: ProgressRow[];
}

export interface MatchPlayerDTO {
  seat: number;
  userId: string | null;
  name: string;
  bot: boolean;
  ready: boolean;
}

export interface MatchSnapshot {
  id: string;
  code: string | null;
  gameId: GameId;
  variant: string;
  seats: number;
  ranked: boolean;
  difficulty: Difficulty;
  status: "lobby" | "playing" | "over";
  you: number | null;
  isOwner: boolean;
  players: MatchPlayerDTO[];
  view: GameView | null;
  rating: { before: number; after: number; delta: number; label: string } | null;
}

export interface LeaderboardEntry {
  position: number;
  name: string;
  rating: number;
  wins: number;
  played: number;
  label: string;
}

export interface MatchActionBody {
  action: GameAction;
}

export interface ChatMessage {
  id: string;
  userId: string;
  name: string;
  text: string;
  at: number;
}

export interface ChatPayload {
  messages: ChatMessage[];
}

export interface FriendEntry {
  id: string;
  name: string;
  rating: number;
  label: string;
}

export interface FriendsPayload {
  friends: FriendEntry[];
  incoming: FriendEntry[];
  outgoing: FriendEntry[];
}
