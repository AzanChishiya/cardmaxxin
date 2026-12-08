export type GameId = "uno" | "bluff" | "teenpatti" | "trumps" | "sequence";
export type Difficulty = "easy" | "normal" | "hard" | "expert";

export interface GameAction {
  type: string;
  [key: string]: unknown;
}

export interface SeatView {
  seat: number;
  name: string;
  cards: number;
  active: boolean;
  score: number;
}

export interface GameView {
  gameId: GameId;
  you: number;
  turn: number | null;
  over: boolean;
  standings: number[];
  log: string[];
  seats: SeatView[];
  hand: unknown[];
  table: Record<string, unknown>;
  actions: GameAction[];
  rules: { seats: number; variant: string; sequencesToWin?: number };
}

export interface Engine<S = any> {
  create(opts: { seats: number; seed: number; variant: string }): S;
  view(state: S, you: number, names?: string[]): GameView;
  act(state: S, seat: number, action: GameAction): { state: S; error?: string };
  actor(state: S): number | null;
  bot(state: S, seat: number, difficulty: Difficulty): GameAction;
  over(state: S): boolean;
  standings(state: S): number[];
}

export const DIFFICULTIES: Difficulty[] = ["easy", "normal", "hard", "expert"];

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  easy: "Casual",
  normal: "Sharp",
  hard: "Ruthless",
  expert: "Grandmaster",
};

export const DIFFICULTY_NOTE: Record<Difficulty, string> = {
  easy: "Loose reads, human mistakes, gentle pressure.",
  normal: "Solid lines, correct odds, occasional bluffs.",
  hard: "Card counting, pot odds, targeted pressure.",
  expert: "Full belief modelling, rollouts and endgame precision.",
};
