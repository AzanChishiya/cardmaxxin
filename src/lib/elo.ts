import type { Difficulty } from "../games/types.js";

export const TIERS = [
  "Iron",
  "Bronze",
  "Silver",
  "Gold",
  "Platinum",
  "Diamond",
  "Ascendant",
  "Immortal",
] as const;

export type Tier = (typeof TIERS)[number];
export type Band = "low" | "mid" | "high";

const DIVISION = 100;
const TIER_WIDTH = 300;
const IMMORTAL_FLOOR = TIER_WIDTH * 7; // 2100

export interface RankInfo {
  rating: number;
  tier: Tier;
  division: number;
  label: string;
  tierIndex: number;
  band: Band;
  divisionFloor: number;
  divisionCeiling: number;
  progress: number; // 0..1 inside the current division
}

export function rankFromRating(rating: number): RankInfo {
  const ratingSafe = Math.max(0, Math.round(Number.isFinite(rating) ? rating : 0));
  const tierIndex = Math.min(TIERS.length - 1, Math.floor(ratingSafe / TIER_WIDTH));
  const tier = TIERS[tierIndex];
  let division: number;
  let floor: number;
  let ceiling: number;
  if (tierIndex === TIERS.length - 1) {
    division = Math.min(3, Math.floor((ratingSafe - IMMORTAL_FLOOR) / DIVISION) + 1);
    floor = IMMORTAL_FLOOR + (division - 1) * DIVISION;
    ceiling = floor + DIVISION;
  } else {
    division = Math.floor((ratingSafe % TIER_WIDTH) / DIVISION) + 1;
    floor = tierIndex * TIER_WIDTH + (division - 1) * DIVISION;
    ceiling = floor + DIVISION;
  }
  const band: Band = ratingSafe < 900 ? "low" : ratingSafe < 1800 ? "mid" : "high";
  return {
    rating: ratingSafe,
    tier,
    division,
    label: `${tier} ${division}`,
    tierIndex,
    band,
    divisionFloor: floor,
    divisionCeiling: ceiling,
    progress: Math.max(0, Math.min(1, (ratingSafe - floor) / DIVISION)),
  };
}

export const BAND_LABEL: Record<Band, string> = {
  low: "Low elo · Iron to Silver",
  mid: "Mid elo · Gold to Diamond",
  high: "High elo · Ascendant to Immortal",
};

/** The ladder decides how sharp the house bots play in ranked. */
export function botDifficultyFor(rating: number): Difficulty {
  const rank = rankFromRating(rating);
  if (rank.band === "low") return rank.division === 3 ? "normal" : "easy";
  if (rank.band === "mid") return rank.division === 3 ? "hard" : "normal";
  return rank.division === 1 ? "hard" : "expert";
}

export function opponentRatingFor(difficulty: Difficulty): number {
  switch (difficulty) {
    case "easy":
      return 450;
    case "normal":
      return 1050;
    case "hard":
      return 1650;
    default:
      return 2150;
  }
}

export function eloDelta(playerRating: number, opponentRating: number, score: number, k = 32): number {
  const expected = 1 / (1 + Math.pow(10, (opponentRating - playerRating) / 400));
  return Math.round(k * (score - expected));
}

/** Placement score from the seat standings: winner 1, top half 0.5, else 0. */
export function placementScore(seat: number, standings: number[]): number {
  if (standings.length === 0) return 0;
  if (standings[0] === seat) return 1;
  if (standings.indexOf(seat) < Math.ceil(standings.length / 2)) return 0.5;
  return 0;
}

export function formatRating(rating: number): string {
  return Math.max(0, Math.round(rating)).toLocaleString("en-US");
}
