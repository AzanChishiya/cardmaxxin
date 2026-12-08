import { clone, rng, shuffle } from "../../lib/cards.js";
import { renderLog } from "../../lib/format.js";
import type { Engine, GameAction, GameView } from "../types.js";

export type UnoColor = "r" | "g" | "b" | "y" | "w";
export interface UnoCard {
  id: string;
  c: UnoColor;
  v: string;
}

interface UnoState {
  seats: number;
  seed: number;
  variant: string;
  deck: UnoCard[];
  discard: UnoCard[];
  hands: UnoCard[][];
  turn: number;
  dir: 1 | -1;
  color: UnoColor;
  pending: number;
  pendingKind: string | null;
  drewId: string | null;
  out: boolean[];
  eliminated: number[];
  shuffles: number;
  over: boolean;
  standings: number[];
  log: string[];
}

const DRAW_VALUES = new Set(["d2", "w4", "w6", "w10"]);

function rules(variant: string) {
  return {
    stacking: variant !== "classic",
    seven0: variant === "seven0" || variant === "nomercy" || variant === "chaos",
    jumpIn: variant === "jumpin" || variant === "chaos",
    noMercy: variant === "nomercy",
  };
}

function buildDeck(variant: string): UnoCard[] {
  const cards: UnoCard[] = [];
  let n = 0;
  const push = (c: UnoColor, v: string) => {
    cards.push({ id: `u${n++}`, c, v });
  };
  const noMercy = rules(variant).noMercy;
  for (const color of ["r", "g", "b", "y"] as UnoColor[]) {
    push(color, "0");
    for (const value of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "skip", "rev", "d2"]) {
      push(color, value);
      push(color, value);
    }
    if (noMercy) {
      push(color, "discard");
      push(color, "discard");
      push(color, "skipall");
      push(color, "skipall");
    }
  }
  for (let i = 0; i < 4; i++) {
    push("w", "wild");
    push("w", "w4");
  }
  if (noMercy) {
    for (let i = 0; i < 4; i++) push("w", "w6");
    for (let i = 0; i < 2; i++) push("w", "w10");
  }
  return cards;
}

function step(s: UnoState, from: number, count = 1): number {
  let seat = from;
  for (let i = 0; i < count; i++) {
    let guard = 0;
    do {
      seat = (seat + s.dir + s.seats) % s.seats;
      guard++;
    } while (s.out[seat] && guard < s.seats + 2);
  }
  return seat;
}

function top(s: UnoState): UnoCard | undefined {
  return s.discard[s.discard.length - 1];
}

function canPlayOn(s: UnoState, card: UnoCard): boolean {
  if (s.pending > 0) {
    if (!rules(s.variant).stacking) return false;
    return DRAW_VALUES.has(card.v);
  }
  const face = top(s);
  if (!face) return true;
  if (card.c === "w") return true;
  if (card.c === s.color) return true;
  return card.v === face.v;
}

function drawOne(s: UnoState): UnoCard | null {
  if (s.deck.length === 0) {
    if (s.discard.length <= 1) return null;
    const face = s.discard.pop() as UnoCard;
    s.shuffles += 1;
    s.deck = shuffle(
      s.discard.map((c) => ({ ...c })),
      rng((s.seed ^ (s.shuffles * 2654435761)) >>> 0),
    );
    s.discard = [face];
  }
  return s.deck.pop() ?? null;
}

function bestColor(hand: UnoCard[]): UnoColor {
  const counts: Record<string, number> = { r: 0, g: 0, b: 0, y: 0 };
  for (const card of hand) if (card.c !== "w") counts[card.c] += 1;
  let best: UnoColor = "r";
  for (const color of ["r", "g", "b", "y"] as UnoColor[]) if (counts[color] > counts[best]) best = color;
  return best;
}

function cardPoints(card: UnoCard): number {
  if (card.v === "wild") return 50;
  if (card.v === "w10") return 50;
  if (card.v === "w6") return 40;
  if (card.v === "w4") return 30;
  if (card.v === "d2" || card.v === "skip" || card.v === "rev" || card.v === "discard" || card.v === "skipall") return 20;
  return Number(card.v) || 0;
}

function finish(s: UnoState, winner: number, note: string): void {
  const rest = Array.from({ length: s.seats }, (_, i) => i)
    .filter((i) => i !== winner && !s.out[i])
    .sort((a, b) => s.hands[a].length - s.hands[b].length || a - b);
  const dead = s.out
    .map((isOut, seat) => (isOut ? seat : -1))
    .filter((seat) => seat >= 0)
    .sort((a, b) => s.eliminated.indexOf(b) - s.eliminated.indexOf(a));
  s.standings = [winner, ...rest, ...dead.filter((seat) => !rest.includes(seat) && seat !== winner)];
  s.over = true;
  s.turn = winner;
  s.log.push(note);
}

function checkMercy(s: UnoState, seat: number): void {
  if (!rules(s.variant).noMercy || s.over) return;
  if (s.hands[seat].length < 25 || s.out[seat]) return;
  s.out[seat] = true;
  s.eliminated.push(seat);
  s.log.push(`Mercy rule: #${seat} hits 25 cards and is out.`);
  s.hands[seat] = [];
  const live = Array.from({ length: s.seats }, (_, i) => i).filter((i) => !s.out[i]);
  if (live.length <= 1 && live[0] !== undefined) {
    finish(s, live[0], `#${live[0]} is the last player standing.`);
  }
}

function drawMany(s: UnoState, seat: number, count: number): void {
  for (let i = 0; i < count; i++) {
    const card = drawOne(s);
    if (!card) break;
    s.hands[seat].push(card);
  }
  checkMercy(s, seat);
}

function rotateHands(s: UnoState): void {
  const live = Array.from({ length: s.seats }, (_, i) => i).filter((i) => !s.out[i]);
  const snapshot = live.map((seat) => s.hands[seat]);
  live.forEach((seat, index) => {
    const from = live[(index - s.dir + live.length) % live.length];
    s.hands[seat] = snapshot[live.indexOf(from)];
  });
  s.log.push("Zero played — every hand rotates.");
}

function swapHands(s: UnoState, seat: number, target: number): void {
  if (target === seat || target < 0 || target >= s.seats || s.out[target]) return;
  const a = s.hands[seat];
  s.hands[seat] = s.hands[target];
  s.hands[target] = a;
  s.log.push(`Seven played — #${seat} swaps hands with #${target}.`);
}

function applyEffect(s: UnoState, seat: number, card: UnoCard, action: GameAction): void {
  const set = rules(s.variant);
  switch (card.v) {
    case "skip":
      s.turn = step(s, seat, 2);
      return;
    case "rev":
      s.dir = s.dir === 1 ? -1 : 1;
      s.turn = s.seats === 2 ? seat : step(s, seat, 1);
      return;
    case "d2":
      s.pending += 2;
      s.pendingKind = "d2";
      s.turn = step(s, seat, 1);
      return;
    case "w4":
      s.pending += 4;
      s.pendingKind = "w4";
      s.turn = step(s, seat, 1);
      return;
    case "w6":
      s.pending += 6;
      s.pendingKind = "w6";
      s.turn = step(s, seat, 1);
      return;
    case "w10":
      s.pending += 10;
      s.pendingKind = "w10";
      s.turn = step(s, seat, 1);
      return;
    case "discard": {
      const before = s.hands[seat].length;
      s.hands[seat] = s.hands[seat].filter((c) => c.c !== s.color);
      s.log.push(`Discard All — #${seat} sheds ${before - s.hands[seat].length} cards.`);
      if (s.hands[seat].length === 0) {
        finish(s, seat, `#${seat} empties their hand.`);
        return;
      }
      s.turn = step(s, seat, 1);
      return;
    }
    case "skipall":
      s.log.push("Skip All — the table is skipped.");
      s.turn = seat;
      return;
    case "0":
      if (set.seven0) {
        rotateHands(s);
        s.turn = step(s, seat, 1);
        return;
      }
      break;
    case "7":
      if (set.seven0) {
        const target = Number(action.target);
        if (Number.isInteger(target)) swapHands(s, seat, target);
        s.turn = step(s, seat, 1);
        return;
      }
      break;
    default:
      break;
  }
  s.turn = step(s, seat, 1);
}

function playCard(s: UnoState, seat: number, card: UnoCard, action: GameAction): { state: UnoState; error?: string } {
  if (!canPlayOn(s, card)) return { state: s, error: "That card does not match the table." };
  if (s.pending > 0 && !DRAW_VALUES.has(card.v)) return { state: s, error: "Stack a draw card or take the cards." };
  s.hands[seat] = s.hands[seat].filter((c) => c.id !== card.id);
  s.discard.push(card);
  s.drewId = null;
  if (card.c === "w") {
    const chosen = String(action.color ?? "");
    if (chosen === "r" || chosen === "g" || chosen === "b" || chosen === "y") s.color = chosen;
    else s.color = bestColor(s.hands[seat]);
    s.log.push(`#${seat} plays a wild and calls ${s.color.toUpperCase()}.`);
  } else {
    s.color = card.c;
    s.log.push(`#${seat} plays ${label(card)}.`);
  }
  if (s.hands[seat].length === 0) {
    finish(s, seat, `#${seat} goes out.`);
    return { state: s };
  }
  applyEffect(s, seat, card, action);
  return { state: s };
}

function label(card: UnoCard): string {
  const names: Record<string, string> = {
    skip: "Skip",
    rev: "Reverse",
    d2: "+2",
    w4: "Wild +4",
    w6: "Wild +6",
    w10: "Wild +10",
    wild: "Wild",
    discard: "Discard All",
    skipall: "Skip All",
  };
  return `${card.c === "w" ? "" : card.c.toUpperCase()}${names[card.v] ?? card.v}`;
}

export const unoEngine: Engine<UnoState> = {
  create({ seats, seed, variant }) {
    const rand = rng(seed);
    const deck = shuffle(buildDeck(variant), rand);
    const hands: UnoCard[][] = Array.from({ length: seats }, () => []);
    for (let round = 0; round < 7; round++) {
      for (let seat = 0; seat < seats; seat++) hands[seat].push(deck.pop() as UnoCard);
    }
    let face = deck.pop() as UnoCard;
    while (face.c === "w") {
      deck.unshift(face);
      face = deck.pop() as UnoCard;
    }
    return {
      seats,
      seed,
      variant,
      deck,
      discard: [face],
      hands,
      turn: 0,
      dir: 1,
      color: face.c as UnoColor,
      pending: 0,
      pendingKind: null,
      drewId: null,
      out: Array.from({ length: seats }, () => false),
      eliminated: [],
      shuffles: 0,
      over: false,
      standings: [],
      log: [`UNO ${variant === "nomercy" ? "No Mercy" : variant} dealt. ${seats} seats, 7 cards each.`, `Top card ${label(face)}.`],
    };
  },

  view(state, you, names): GameView {
    const set = rules(state.variant);
    const face = top(state);
    const actions: GameAction[] = [];
    if (!state.over) {
      if (you === state.turn) {
        if (state.pending > 0) {
          // Only variants with stacking may answer a draw stack with a card.
          if (set.stacking) {
            for (const card of state.hands[you]) if (DRAW_VALUES.has(card.v)) actions.push({ type: "play", cardId: card.id });
          }
          actions.push({ type: "draw" });
        } else if (state.drewId) {
          const drawn = state.hands[you].find((c) => c.id === state.drewId);
          if (drawn && canPlayOn(state, drawn)) actions.push({ type: "play", cardId: drawn.id });
          actions.push({ type: "pass" });
        } else {
          for (const card of state.hands[you]) if (canPlayOn(state, card)) actions.push({ type: "play", cardId: card.id });
          actions.push({ type: "draw" });
        }
      } else if (set.jumpIn && state.pending === 0 && face) {
        for (const card of state.hands[you]) {
          if (card.c !== "w" && card.c === face.c && card.v === face.v) actions.push({ type: "jump", cardId: card.id });
        }
      }
    }
    return {
      gameId: "uno",
      you,
      turn: state.over ? null : state.turn,
      over: state.over,
      standings: state.standings,
      log: renderLog(state.log, names),
      seats: Array.from({ length: state.seats }, (_, seat) => ({
        seat,
        name: names?.[seat] ?? `Seat ${seat + 1}`,
        cards: state.hands[seat].length,
        active: !state.out[seat],
        score: -state.hands[seat].length,
      })),
      hand: [...state.hands[you]].sort((a, b) => a.c.localeCompare(b.c) || cardPoints(b) - cardPoints(a)),
      table: {
        top: face,
        color: state.color,
        dir: state.dir,
        pending: state.pending,
        pendingKind: state.pendingKind,
        deckCount: state.deck.length,
        discardCount: state.discard.length,
        variant: state.variant,
        sevenZero: set.seven0,
        jumpIn: set.jumpIn,
        stacking: set.stacking,
        drewId: state.drewId,
        out: state.out,
        canPlay: you === state.turn && !state.over,
        wildColorHint: bestColor(state.hands[you] ?? []),
      },
      actions,
      rules: { seats: state.seats, variant: state.variant },
    };
  },

  actor(state) {
    return state.over ? null : state.turn;
  },

  over(state) {
    return state.over;
  },

  standings(state) {
    return state.standings;
  },

  act(state, seat, action) {
    const s = clone(state);
    if (s.over) return { state: s, error: "Game is over." };

    if (action.type === "jump") {
      if (!rules(s.variant).jumpIn) return { state: s, error: "Jump-in is off in this variant." };
      if (s.pending > 0) return { state: s, error: "Finish the draw stack first." };
      const face = top(s);
      const card = s.hands[seat].find((c) => c.id === action.cardId);
      if (!face || !card) return { state: s, error: "Card not found." };
      if (card.c === "w" || card.c !== face.c || card.v !== face.v) return { state: s, error: "Jump-in needs an exact match." };
      if (card.v === "7" && rules(s.variant).seven0) {
        const target = Number(action.target);
        if (Number.isInteger(target)) swapHands(s, seat, target);
      }
      const result = playCard(s, seat, card, action);
      if (result.error) return result;
      if (!s.over) s.turn = step(s, seat, 1);
      return { state: s };
    }

    if (seat !== s.turn) return { state: s, error: "Not your turn." };

    if (action.type === "play") {
      const card = s.hands[seat].find((c) => c.id === action.cardId);
      if (!card) return { state: s, error: "Card not in hand." };
      if (s.drewId && card.id !== s.drewId) return { state: s, error: "Once you draw, play that card or pass." };
      if (card.v === "7" && rules(s.variant).seven0) {
        const target = Number(action.target);
        if (!Number.isInteger(target) || target === seat) return { state: s, error: "Choose another seat to swap hands with." };
      }
      return playCard(s, seat, card, action);
    }

    if (action.type === "draw") {
      if (s.pending > 0) {
        const amount = s.pending;
        s.pending = 0;
        s.pendingKind = null;
        s.drewId = null;
        drawMany(s, seat, amount);
        if (s.over) return { state: s };
        s.log.push(`#${seat} takes ${amount} and is skipped.`);
        s.turn = step(s, seat, 1);
        return { state: s };
      }
      if (s.drewId) return { state: s, error: "You already drew this turn." };
      const card = drawOne(s);
      if (!card) {
        s.turn = step(s, seat, 1);
        return { state: s };
      }
      s.hands[seat].push(card);
      if (canPlayOn(s, card)) {
        s.drewId = card.id;
        s.log.push(`#${seat} draws a card.`);
      } else {
        s.log.push(`#${seat} draws and passes.`);
        s.turn = step(s, seat, 1);
      }
      return { state: s };
    }

    if (action.type === "pass") {
      if (!s.drewId) return { state: s, error: "Nothing to pass." };
      s.drewId = null;
      s.log.push(`#${seat} passes.`);
      s.turn = step(s, seat, 1);
      return { state: s };
    }

    return { state: s, error: "Unknown action." };
  },

  bot(state, seat, difficulty): GameAction {
    const s = state;
    const set = rules(s.variant);
    const rand = rng((s.seed ^ (s.log.length * 2654435761) ^ (seat * 40503)) >>> 0);
    const hand = s.hands[seat];

    if (s.pending > 0) {
      const stackable = set.stacking ? hand.filter((c) => DRAW_VALUES.has(c.v)) : [];
      if (stackable.length > 0) {
        const ranked = stackable.sort((a, b) => {
          const order: Record<string, number> = { d2: 2, w4: 4, w6: 6, w10: 10 };
          return (order[b.v] ?? 0) - (order[a.v] ?? 0);
        });
        return { type: "play", cardId: ranked[0].id, color: bestColor(hand) };
      }
      return { type: "draw" };
    }

    const face = top(s);
    if (!face) return { type: "draw" };

    const playable = hand.filter((c) => canPlayOn(s, c));
    if (playable.length === 0) {
      if (s.drewId) return { type: "pass" };
      return { type: "draw" };
    }

    if (s.drewId) {
      const drawn = playable.find((c) => c.id === s.drewId);
      if (!drawn) return { type: "pass" };
      return { type: "play", cardId: drawn.id, color: bestColor(hand.filter((c) => c.id !== drawn.id)) };
    }

    const nextSeat = step(s, seat, 1);
    const pressure = s.hands[nextSeat].length <= 2;
    const colors: Record<string, number> = { r: 0, g: 0, b: 0, y: 0 };
    for (const card of hand) if (card.c !== "w") colors[card.c] += 1;

    const scored = playable.map((card) => {
      let score = -cardPoints(card) * 0.12;
      if (card.c !== "w") {
        score += colors[card.c] * 0.7;
        if (colors[card.c] === 1) score -= 1.4;
      }
      if (card.c === "w" && hand.length > 2) score -= 3.5;
      if (pressure) {
        if (card.v === "skip" || card.v === "rev") score += 6;
        if (card.v === "d2") score += 8;
        if (card.v === "w4") score += 10;
        if (card.v === "w6") score += 12;
        if (card.v === "w10") score += 14;
        if (card.v === "skipall") score += 7;
        if (card.v === "discard") score += 5;
      }
      if (hand.length === 1) score += 200;
      if (set.seven0 && card.v === "7" && hand.length > 3) score += 2.5;
      if (set.seven0 && card.v === "0" && hand.length > 4) score += 1.2;
      return { card, score };
    });

    scored.sort((a, b) => b.score - a.score);
    const noise = difficulty === "easy" ? 0.45 : difficulty === "normal" ? 0.16 : difficulty === "hard" ? 0.05 : 0;
    let chosen = scored[0].card;
    if (rand() < noise) {
      const pool = scored.slice(0, Math.min(3, scored.length));
      chosen = pool[Math.floor(rand() * pool.length)].card;
    }

    const rest = hand.filter((c) => c.id !== chosen.id);
    const action: GameAction = { type: "play", cardId: chosen.id, color: bestColor(rest.length > 0 ? rest : hand) };
    if (set.seven0 && chosen.v === "7") {
      const options = Array.from({ length: s.seats }, (_, i) => i)
        .filter((i) => i !== seat && !s.out[i])
        .sort((a, b) => s.hands[a].length - s.hands[b].length);
      action.target = options[0] ?? (seat + 1) % s.seats;
    }
    return action;
  },
};

export type { UnoState };
