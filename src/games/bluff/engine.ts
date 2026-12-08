import { clone, makeDeck, rankLabel, shuffle, rng, type Card } from "../../lib/cards.js";
import { renderLog } from "../../lib/format.js";
import type { Engine, GameAction, GameView } from "../types.js";

interface BluffState {
  seats: number;
  seed: number;
  hands: Card[][];
  pile: Card[];
  claim: { rank: number; count: number; seat: number } | null;
  lastPlay: { seat: number; cards: Card[]; rank: number } | null;
  turn: number;
  pendingWin: number | null;
  over: boolean;
  standings: number[];
  log: string[];
  history: { seat: number; rank: number; count: number }[];
}

const MAX_CLAIM = 4;

function nextSeat(seats: number, seat: number): number {
  return (seat + 1) % seats;
}

function finish(s: BluffState, winner: number): void {
  const rest = Array.from({ length: s.seats }, (_, i) => i)
    .filter((i) => i !== winner)
    .sort((a, b) => s.hands[a].length - s.hands[b].length || a - b);
  s.standings = [winner, ...rest];
  s.over = true;
  s.pendingWin = null;
  s.log.push(`#${winner} is out of cards and takes the hand.`);
}

function takePile(s: BluffState, seat: number, reason: string): void {
  const pile = s.pile;
  s.hands[seat] = [...s.hands[seat], ...pile].sort((a, b) => a.r - b.r || a.s.localeCompare(b.s));
  s.log.push(`${reason} #${seat} picks up ${pile.length} card${pile.length === 1 ? "" : "s"}.`);
  s.pile = [];
  s.claim = null;
  s.lastPlay = null;
  s.pendingWin = null;
  s.turn = seat;
}

/** Hypergeometric chance that every claimed card really is the claimed rank, from one observer's view. */
function honestyChance(s: BluffState, observer: number, rank: number, count: number): number {
  const mine = s.hands[observer].filter((c) => c.r === rank).length;
  const unknown = 52 - s.hands[observer].length;
  const remaining = 4 - mine;
  let p = 1;
  for (let i = 0; i < count; i++) {
    p *= Math.max(0, remaining - i) / Math.max(1, unknown - i);
  }
  return p;
}

function activeHands(state: BluffState): number {
  return state.hands.filter((h) => h.length > 0).length;
}

function playableRanks(s: BluffState, seat: number): number[] {
  const min = s.claim ? s.claim.rank : 1;
  const own = new Set(s.hands[seat].map((c) => c.r));
  const ranks: number[] = [];
  for (let r = min; r <= 13; r++) if (own.has(r)) ranks.push(r);
  return ranks;
}

export const bluffEngine: Engine<BluffState> = {
  create({ seats, seed }) {
    const rand = rng(seed);
    const deck = shuffle(makeDeck(1), rand);
    const handSize = Math.floor(52 / seats);
    const hands: Card[][] = Array.from({ length: seats }, () => []);
    let index = 0;
    for (let round = 0; round < handSize; round++) {
      for (let seat = 0; seat < seats; seat++) {
        hands[seat].push(deck[index++]);
      }
    }
    for (const hand of hands) hand.sort((a, b) => a.r - b.r || a.s.localeCompare(b.s));
    const first = Math.floor(rand() * seats);
    return {
      seats,
      seed,
      hands,
      pile: [],
      claim: null,
      lastPlay: null,
      turn: first,
      pendingWin: null,
      over: false,
      standings: [],
      history: [],
      log: [
        `Bluff dealt: ${handSize} cards each, ${seats} players. Claims must stay level or climb.`,
        `#${first} opens the table.`,
      ],
    };
  },

  view(state, you, names): GameView {
    const pending = state.pendingWin !== null;
    const canChallenge = Boolean(state.lastPlay && state.lastPlay.seat !== you && !state.over);
    const actions: GameAction[] = [];
    if (!state.over && you === state.turn) {
      if (pending) {
        if (canChallenge) actions.push({ type: "challenge" });
        actions.push({ type: "pass" });
      } else {
        actions.push({ type: "play" });
        if (canChallenge) actions.push({ type: "challenge" });
      }
    }
    return {
      gameId: "bluff",
      you,
      turn: state.over ? null : state.turn,
      over: state.over,
      standings: state.standings,
      log: renderLog(state.log, names),
      seats: Array.from({ length: state.seats }, (_, seat) => ({
        seat,
        name: names?.[seat] ?? `Seat ${seat + 1}`,
        cards: state.hands[seat].length,
        active: state.hands[seat].length > 0,
        score: -state.hands[seat].length,
      })),
      hand: state.hands[you],
      table: {
        pileCount: state.pile.length,
        claim: state.claim,
        lastPlay: state.lastPlay ? { seat: state.lastPlay.seat, count: state.lastPlay.cards.length } : null,
        pendingWin: state.pendingWin,
        minRank: state.claim ? state.claim.rank : 1,
        playableRanks: state.over ? [] : playableRanks(state, you),
        history: state.history.slice(-6),
        handSize: state.hands[you].length,
        activeHands: activeHands(state),
      },
      actions,
      rules: { seats: state.seats, variant: "classic" },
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
    if (s.over) return { state: s, error: "Hand is finished." };
    if (seat !== s.turn) return { state: s, error: "Not your turn." };

    if (action.type === "play") {
      if (s.pendingWin !== null) return { state: s, error: "Someone is out — call the bluff or let it stand." };
      const rank = Number(action.rank);
      const ids = Array.isArray(action.cards) ? (action.cards as string[]) : [];
      if (!Number.isInteger(rank) || rank < 1 || rank > 13) return { state: s, error: "Choose a rank." };
      if (ids.length < 1 || ids.length > MAX_CLAIM) return { state: s, error: "Play 1 to 4 cards." };
      if (new Set(ids).size !== ids.length) return { state: s, error: "Duplicate cards." };
      const cards = s.hands[seat].filter((c) => ids.includes(c.id));
      if (cards.length !== ids.length) return { state: s, error: "Those cards are not in your hand." };
      if (s.claim && rank < s.claim.rank) {
        return { state: s, error: `Claims must be ${rankLabel(s.claim.rank)} or higher.` };
      }
      s.hands[seat] = s.hands[seat].filter((c) => !ids.includes(c.id));
      s.pile.push(...cards);
      s.claim = { rank, count: cards.length, seat };
      s.lastPlay = { seat, cards, rank };
      s.history.push({ seat, rank, count: cards.length });
      s.log.push(`#${seat} lays ${cards.length} card${cards.length === 1 ? "" : "s"} and claims ${cards.length} × ${rankLabel(rank)}.`);
      if (s.hands[seat].length === 0) {
        s.pendingWin = seat;
        s.turn = nextSeat(s.seats, seat);
        s.log.push(`#${seat} is out of cards. The table must challenge or concede.`);
      } else {
        s.turn = nextSeat(s.seats, seat);
      }
      return { state: s };
    }

    if (action.type === "challenge") {
      if (!s.lastPlay) return { state: s, error: "There is nothing to challenge." };
      if (s.lastPlay.seat === seat) return { state: s, error: "You cannot challenge your own claim." };
      const last = s.lastPlay;
      const honest = last.cards.every((c) => c.r === last.rank);
      const previousWin = s.pendingWin;
      if (honest) {
        s.log.push(`#${seat} calls the bluff ... #${last.seat} was honest (${last.cards.map((c) => `${rankLabel(c.r)}${c.s}`).join(" ")}).`);
        if (previousWin === last.seat) {
          takePile(s, seat, "False call.");
          finish(s, last.seat);
        } else {
          takePile(s, seat, "False call.");
        }
      } else {
        s.log.push(`#${seat} catches #${last.seat} bluffing (${last.cards.map((c) => `${rankLabel(c.r)}${c.s}`).join(" ")}).`);
        takePile(s, last.seat, "Caught in the lie.");
      }
      return { state: s };
    }

    if (action.type === "pass") {
      if (s.pendingWin === null) return { state: s, error: "Nothing to pass." };
      finish(s, s.pendingWin);
      return { state: s };
    }

    return { state: s, error: "Unknown action." };
  },

  bot(state, seat, difficulty): GameAction {
    const s = state;
    const rand = rng((s.seed ^ (s.log.length * 2654435761) ^ (seat * 97)) >>> 0);

    if (s.pendingWin !== null) {
      if (s.lastPlay && s.lastPlay.seat !== seat && s.pendingWin !== seat) {
        const chance = honestyChance(s, seat, s.lastPlay.rank, s.lastPlay.cards.length);
        const bluffChance = 1 - chance;
        const threshold = difficulty === "easy" ? 0.8 : difficulty === "normal" ? 0.58 : difficulty === "hard" ? 0.42 : 0.32;
        if (bluffChance > threshold) return { type: "challenge" };
      }
      return { type: "pass" };
    }

    const hand = s.hands[seat];
    const minRank = s.claim ? s.claim.rank : 1;

    // Endgame: dump the entire hand under one plausible claim.
    if (hand.length <= 3 && difficulty !== "easy") {
      const groups = new Map<number, Card[]>();
      for (const card of hand) {
        if (card.r < minRank) continue;
        const list = groups.get(card.r) ?? [];
        list.push(card);
        groups.set(card.r, list);
      }
      const options = [...groups.entries()].sort((a, b) => b[1].length - a[1].length || b[0] - a[0]);
      const sized = options.filter(([, cards]) => cards.length === hand.length);
      const pick = sized[0] ?? options[0];
      if (pick) {
        const claimRank = Math.max(minRank, pick[0]);
        return { type: "play", rank: claimRank, cards: hand.map((c) => c.id) };
      }
    }

    // Ranked honest options, weighted by cards dumped and how constrained the next seat becomes.
    const rankScores: { rank: number; cards: Card[]; score: number }[] = [];
    for (let rank = minRank; rank <= 13; rank++) {
      const own = hand.filter((c) => c.r === rank);
      if (own.length === 0) continue;
      const remaining = 4 - own.length;
      const suspicion = 4 - remaining; // how many of this rank the table knows you might hold
      rankScores.push({
        rank,
        cards: own.slice(0, MAX_CLAIM),
        score: own.length * 26 + rank * 1.4 - suspicion * 3,
      });
    }

    const bluffBias = difficulty === "easy" ? 0.06 : difficulty === "normal" ? 0.14 : difficulty === "hard" ? 0.22 : 0.3;
    const wantBluff = rand() < bluffBias && hand.length > 3;

    if (rankScores.length === 0) {
      // Nothing legal to claim honestly: dump the lowest cards under a high, plausible claim.
      const cards = [...hand].sort((a, b) => a.r - b.r).slice(0, Math.min(2, hand.length));
      let bestRank = minRank;
      let bestScore = -Infinity;
      for (let rank = minRank; rank <= 13; rank++) {
        const remaining = 4 - hand.filter((c) => c.r === rank).length;
        const score = remaining * 4 + rank * 0.6;
        if (score > bestScore) {
          bestScore = score;
          bestRank = rank;
        }
      }
      return { type: "play", rank: bestRank, cards: cards.map((c) => c.id) };
    }

    rankScores.sort((a, b) => b.score - a.score);
    const chosen = rankScores[0].cards.map((c) => c.id);

    if (wantBluff) {
      const spare = hand
        .filter((c) => !chosen.includes(c.id) && c.r !== rankScores[0].rank)
        .sort((a, b) => a.r - b.r)[0];
      if (spare) chosen.push(spare.id);
    }

    // Challenge the previous claim if the table has been lying too often.
    if (s.lastPlay && s.lastPlay.seat !== seat && s.claim && s.claim.seat !== seat) {
      const chance = honestyChance(s, seat, s.claim.rank, s.claim.count);
      const watched = s.history.filter((h) => h.seat === s.claim!.seat).length;
      const historyPenalty = watched > 3 ? 0.06 : 0;
      const threshold = difficulty === "easy" ? 0.16 : difficulty === "normal" ? 0.22 : difficulty === "hard" ? 0.27 : 0.33;
      if (1 - chance > threshold + historyPenalty && rand() < (difficulty === "easy" ? 0.4 : 0.85)) {
        return { type: "challenge" };
      }
    }

    return { type: "play", rank: rankScores[0].rank, cards: chosen.slice(0, MAX_CLAIM) };
  },
};

export type { BluffState };
