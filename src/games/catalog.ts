import type { GameId } from "./types.js";

export interface VariantMeta {
  id: string;
  name: string;
  note: string;
}

export interface GameMeta {
  id: GameId;
  name: string;
  players: string;
  tagline: string;
  blurb: string;
  accent: string;
  variants: VariantMeta[];
}

export const CATALOG: GameMeta[] = [
  {
    id: "uno",
    name: "UNO",
    players: "2–7 seats",
    tagline: "Colour, chaos, control.",
    blurb:
      "Six house rule sets, from clean classic to Show 'em No Mercy. Count the colours, stack the pain, hold the wild.",
    accent: "#e0574a",
    variants: [
      { id: "classic", name: "Classic", note: "Official rules. Draw one, play or pass." },
      { id: "attack", name: "Attack", note: "Stack +2 and +4 onto the next player." },
      { id: "nomercy", name: "No Mercy", note: "+6, +10, Discard All, Skip All and the 25-card mercy cut." },
      { id: "seven0", name: "Seven-O", note: "Play a 7 to swap hands, a 0 to rotate every hand." },
      { id: "jumpin", name: "Jump-In", note: "Slap down an exact match out of turn." },
      { id: "chaos", name: "Chaos", note: "Stacking, 7-0 swaps and jump-ins at once." },
    ],
  },
  {
    id: "teenpatti",
    name: "Teen Patti",
    players: "2–7 seats",
    tagline: "Three cards. No mercy.",
    blurb:
      "Blind or seen, chaal or raise, pack before the show. Bots price every bet with Monte Carlo equity and read your aggression.",
    accent: "#c8a96a",
    variants: [{ id: "classic", name: "Classic", note: "Boot ante, blind and seen stakes, showdown when two remain." }],
  },
  {
    id: "bluff",
    name: "Bluff",
    players: "2–7 seats",
    tagline: "Say it with a straight face.",
    blurb:
      "Claim the rank, drop the cards face down, dare the table to doubt you. Bots run hypergeometric bluff detection on every claim.",
    accent: "#7f9cf5",
    variants: [{ id: "classic", name: "Cheat", note: "Claims must climb. Challenge the last play and the pile moves." }],
  },
  {
    id: "trumps",
    name: "Trumps",
    players: "2–7 seats",
    tagline: "Count the suit, own the trick.",
    blurb:
      "Six tricks, one trump suit, perfect information after the cut. Expert bots run double-dummy rollouts on sampled hands.",
    accent: "#6fbf9b",
    variants: [{ id: "classic", name: "Trump Cut", note: "Follow suit if you can. Highest trump takes the trick." }],
  },
  {
    id: "sequence",
    name: "Sequence",
    players: "2–7 seats",
    tagline: "Five in a line, then another.",
    blurb:
      "The 10×10 board, wild jacks and dead cards. Bots score every window on the board and block your fourth chip.",
    accent: "#d9a7e0",
    variants: [{ id: "classic", name: "Tournament Board", note: "Two-eyed jacks open, one-eyed jacks strike, corners are free." }],
  },
];

export const GAME_IDS: GameId[] = CATALOG.map((g) => g.id);

export function gameMeta(id: GameId): GameMeta {
  return CATALOG.find((g) => g.id === id) ?? CATALOG[0];
}

export const DECK_THEMES = [
  { id: "ivory", name: "Ivory", note: "Warm paper, ink pips." },
  { id: "noir", name: "Noir", note: "Black card stock, silver edge." },
  { id: "crimson", name: "Crimson", note: "Oxblood backs, cream face." },
  { id: "neon", name: "Neon", note: "Lime line art on graphite." },
] as const;

export type DeckTheme = (typeof DECK_THEMES)[number]["id"];

export function isDeckTheme(value: string): value is DeckTheme {
  return DECK_THEMES.some((d) => d.id === value);
}
