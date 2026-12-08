import type { Card } from "../../lib/cards.js";

/** Lexicographic strength: [category, tiebreak...]. Higher wins. */
export function evaluateTeenPatti(cards: Card[]): number[] {
  const ranks = cards.map((c) => c.r).sort((a, b) => b - a);
  const suits = cards.map((c) => c.s);
  const sameSuit = suits.every((s) => s === suits[0]);
  const [a, b, c] = ranks;

  if (a === b && b === c) return [6, a];

  const isRun = (x: number, y: number, z: number) => x - y === 1 && y - z === 1;
  const isAceLow = ranks[0] === 3 && ranks[1] === 2 && ranks[2] === 1;
  const runHigh = isAceLow ? 14 : isRun(a, b, c) ? a : 0;
  if (runHigh > 0 && sameSuit) return [5, runHigh];
  if (runHigh > 0) return [4, runHigh];

  if (sameSuit) return [3, a, b, c];

  if (a === b) return [2, a, c];
  if (b === c) return [2, b, a];

  return [1, a, b, c];
}

export function compareHands(left: Card[], right: Card[]): number {
  const l = evaluateTeenPatti(left);
  const r = evaluateTeenPatti(right);
  const length = Math.max(l.length, r.length);
  for (let i = 0; i < length; i++) {
    const lv = l[i] ?? 0;
    const rv = r[i] ?? 0;
    if (lv !== rv) return lv - rv;
  }
  return 0;
}

export const TP_CATEGORY: Record<number, string> = {
  6: "Trail",
  5: "Pure sequence",
  4: "Sequence",
  3: "Colour",
  2: "Pair",
  1: "High card",
};
