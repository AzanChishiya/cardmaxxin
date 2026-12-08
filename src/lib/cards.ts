export type Suit = "S" | "H" | "D" | "C";

export interface Card {
  id: string;
  s: Suit;
  r: number; // 1 = Ace ... 13 = King
}

export const SUITS: Suit[] = ["S", "H", "D", "C"];
export const SUIT_GLYPH: Record<Suit, string> = { S: "♠", H: "♥", D: "♦", C: "♣" };
export const RANK_LABEL: Record<number, string> = {
  1: "A",
  2: "2",
  3: "3",
  4: "4",
  5: "5",
  6: "6",
  7: "7",
  8: "8",
  9: "9",
  10: "10",
  11: "J",
  12: "Q",
  13: "K",
};

export function isRed(card: Card | string): boolean {
  if (typeof card === "string") return card.endsWith("H") || card.endsWith("D");
  return card.s === "H" || card.s === "D";
}

export function rankLabel(r: number): string {
  return RANK_LABEL[r] ?? String(r);
}

export function cardCode(card: Card): string {
  return `${rankLabel(card.r)}${SUIT_GLYPH[card.s]}`;
}

/** Deterministic mulberry32 generator, so a match can be replayed from its seed. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: T[], rand: () => number): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = items[i];
    items[i] = items[j];
    items[j] = tmp;
  }
  return items;
}

export function makeDeck(copies = 1): Card[] {
  const deck: Card[] = [];
  for (let c = 0; c < copies; c++) {
    for (const s of SUITS) {
      for (let r = 1; r <= 13; r++) {
        deck.push({ id: `${s}${r}-${c}`, s, r });
      }
    }
  }
  return deck;
}

export function sortHand(cards: Card[]): Card[] {
  return [...cards].sort((a, b) => (a.s === b.s ? a.r - b.r : a.s.localeCompare(b.s)));
}

export function pick<T>(items: T[], rand: () => number): T {
  return items[Math.floor(rand() * items.length)];
}

export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
