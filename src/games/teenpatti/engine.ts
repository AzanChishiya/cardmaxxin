import { clone, makeDeck, rankLabel, rng, shuffle, SUIT_GLYPH, type Card } from "../../lib/cards.js";
import { renderLog } from "../../lib/format.js";
import type { Engine, GameAction, GameView } from "../types.js";
import { compareHands, TP_CATEGORY, evaluateTeenPatti } from "./eval.js";

interface TeenPattiState {
  seats: number;
  seed: number;
  hands: Card[][];
  seen: boolean[];
  inHand: boolean[];
  chips: number[];
  revealed: Record<number, Card[]>;
  pot: number;
  boot: number;
  stake: number;
  maxStake: number;
  turn: number;
  dealer: number;
  round: number;
  over: boolean;
  standings: number[];
  log: string[];
}

function nextActive(s: TeenPattiState, from: number): number {
  for (let step = 1; step <= s.seats; step++) {
    const seat = (from + step) % s.seats;
    if (s.inHand[seat]) return seat;
  }
  return from;
}

function activeSeats(s: TeenPattiState): number[] {
  return Array.from({ length: s.seats }, (_, i) => i).filter((i) => s.inHand[i]);
}

function callCostFor(s: TeenPattiState, seat: number): number {
  return s.seen[seat] ? s.stake * 2 : s.stake;
}

function finish(s: TeenPattiState, winner: number, reason: string): void {
  s.chips[winner] += s.pot;
  s.pot = 0;
  s.over = true;
  s.turn = winner;
  s.standings = [winner, ...activeSeats(s).filter((i) => i !== winner), ...Array.from({ length: s.seats }, (_, i) => i).filter((i) => !s.inHand[i])];
  s.standings = [...new Set(s.standings)];
  for (let i = s.standings.length; i < s.seats; i++) {
    const missing = Array.from({ length: s.seats }, (_, k) => k).find((k) => !s.standings.includes(k));
    if (missing === undefined) break;
    s.standings.push(missing);
  }
  s.log.push(`${reason} #${winner} takes the pot.`);
}

function showdown(s: TeenPattiState, caller: number): void {
  const live = activeSeats(s);
  for (const seat of live) s.revealed[seat] = s.hands[seat];
  let best = live[0];
  let tie = false;
  for (const seat of live.slice(1)) {
    const cmp = compareHands(s.hands[seat], s.hands[best]);
    if (cmp > 0) {
      best = seat;
      tie = false;
    } else if (cmp === 0) {
      tie = true;
    }
  }
  if (tie) {
    // A tie is decided against the player who called the show.
    const winners = live.filter((seat) => compareHands(s.hands[seat], s.hands[best]) === 0);
    const fallback = winners.find((seat) => seat !== caller) ?? winners[0];
    s.log.push("Showdown tie — the call goes against the caller.");
    finish(s, fallback, "Showdown.");
    return;
  }
  const cat = TP_CATEGORY[evaluateTeenPatti(s.hands[best])[0]] ?? "hand";
  s.log.push(`Showdown: #${best} wins with ${cat} (${s.hands[best].map((c) => `${rankLabel(c.r)}${SUIT_GLYPH[c.s]}`).join(" ")}).`);
  finish(s, best, "Showdown.");
}

function pay(s: TeenPattiState, seat: number, amount: number): boolean {
  if (s.chips[seat] < amount) return false;
  s.chips[seat] -= amount;
  s.pot += amount;
  return true;
}

/** Equity of `hero` against `opponents` random hands, sampled from the unseen deck. */
export function tpEquity(hero: Card[], known: Card[], opponents: number, samples: number, rand: () => number): number {
  const pool = makeDeck(1).filter((c) => !hero.some((h) => h.id === c.id) && !known.some((k) => k.id === c.id));
  let score = 0;
  for (let i = 0; i < samples; i++) {
    const shuffled = shuffle([...pool], rand);
    let cursor = 0;
    let bestCmp = 0;
    let beaten = false;
    for (let o = 0; o < opponents; o++) {
      const hand = shuffled.slice(cursor, cursor + 3);
      cursor += 3;
      const cmp = compareHands(hero, hand);
      if (cmp < 0) {
        beaten = true;
        break;
      }
      if (cmp === 0) bestCmp = 0;
    }
    if (!beaten) score += bestCmp === 0 ? 1 : 0;
  }
  return score / samples;
}

function equityOf(s: TeenPattiState, seat: number, samples: number, rand: () => number): number {
  const opponents = activeSeats(s).length - 1;
  if (opponents <= 0) return 1;
  return tpEquity(s.hands[seat], s.hands[seat], opponents, samples, rand);
}

export const teenPattiEngine: Engine<TeenPattiState> = {
  create({ seats, seed }) {
    const rand = rng(seed);
    const deck = shuffle(makeDeck(1), rand);
    const hands: Card[][] = Array.from({ length: seats }, (_, seat) =>
      deck.slice(seat * 3, seat * 3 + 3).sort((a, b) => b.r - a.r),
    );
    const boot = 10;
    return {
      seats,
      seed,
      hands,
      seen: Array.from({ length: seats }, () => false),
      inHand: Array.from({ length: seats }, () => true),
      chips: Array.from({ length: seats }, () => 1000 - boot),
      revealed: {},
      pot: boot * seats,
      boot,
      stake: boot,
      maxStake: 200,
      turn: 0,
      dealer: seats - 1,
      round: 1,
      over: false,
      standings: [],
      log: [`Teen Patti dealt. ${boot} boot from each seat, ${boot * seats} in the pot.`, "#0 opens on a blind stake."],
    };
  },

  view(state, you, names): GameView {
    const live = activeSeats(state);
    const seen = state.seen[you];
    const costs = {
      call: callCostFor(state, you),
      raise: Math.min(state.maxStake, Math.max(state.stake + state.boot, Math.ceil(state.stake * 1.5))),
      show: callCostFor(state, you),
    };
    const actions: GameAction[] = [];
    if (!state.over && you === state.turn) {
      if (!seen) actions.push({ type: "see" });
      const cost = callCostFor(state, you);
      // Never offer a bet the seat cannot cover — the table would reject it.
      const chips = state.chips[you];
      if (chips >= cost) actions.push({ type: "chaal", cost });
      const raiseTo = Math.min(state.maxStake, Math.max(state.stake + state.boot, Math.ceil(state.stake * 1.5)));
      const raiseCost = state.seen[you] ? raiseTo * 2 : raiseTo;
      if (raiseTo > state.stake && chips >= raiseCost) {
        actions.push({ type: "raise", amount: raiseTo, cost: raiseCost });
      }
      actions.push({ type: "pack" });
      if (live.length === 2 && state.pot >= state.boot * state.seats * 2 && chips >= cost) {
        actions.push({ type: "show", cost });
      }
    }
    return {
      gameId: "teenpatti",
      you,
      turn: state.over ? null : state.turn,
      over: state.over,
      standings: state.standings,
      log: renderLog(state.log, names),
      seats: Array.from({ length: state.seats }, (_, seat) => ({
        seat,
        name: names?.[seat] ?? `Seat ${seat + 1}`,
        cards: state.inHand[seat] ? 3 : 0,
        active: state.inHand[seat],
        score: state.chips[seat],
      })),
      hand: seen ? state.hands[you] : [],
      table: {
        pot: state.pot,
        boot: state.boot,
        stake: state.stake,
        maxStake: state.maxStake,
        chips: state.chips,
        seen: state.seen,
        inHand: state.inHand,
        revealed: state.revealed,
        live,
        seen_you: seen,
        callCost: costs.call,
        raiseTo: costs.raise,
        showCost: costs.show,
        canShow: live.length === 2 && state.pot >= state.boot * state.seats * 2,
        round: state.round,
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
    if (!s.inHand[seat]) return { state: s, error: "You have packed." };

    if (action.type === "see") {
      if (!s.seen[seat]) {
        s.seen[seat] = true;
        s.log.push(`#${seat} looks at their cards.`);
      }
      return { state: s };
    }

    if (action.type === "chaal") {
      const cost = callCostFor(s, seat);
      if (!pay(s, seat, cost)) return { state: s, error: "Not enough chips to call." };
      s.round += 1;
      s.log.push(`#${seat} calls ${cost}${s.seen[seat] ? " (seen)" : " (blind)"}. Pot ${s.pot}.`);
      s.turn = nextActive(s, seat);
      return { state: s };
    }

    if (action.type === "raise") {
      const amount = Number(action.amount);
      if (!Number.isFinite(amount) || amount <= s.stake) return { state: s, error: "A raise must lift the stake." };
      if (amount > s.maxStake) return { state: s, error: "Above the table cap." };
      const nextStake = Math.min(s.maxStake, Math.round(amount));
      const cost = s.seen[seat] ? nextStake * 2 : nextStake;
      if (!pay(s, seat, cost)) return { state: s, error: "Not enough chips to raise." };
      s.stake = nextStake;
      s.round += 1;
      s.log.push(`#${seat} raises the stake to ${nextStake} and puts in ${cost}.`);
      s.turn = nextActive(s, seat);
      return { state: s };
    }

    if (action.type === "pack") {
      s.inHand[seat] = false;
      s.log.push(`#${seat} packs.`);
      const live = activeSeats(s);
      if (live.length === 1) {
        finish(s, live[0], "Everyone else packed.");
        return { state: s };
      }
      s.turn = nextActive(s, seat);
      return { state: s };
    }

    if (action.type === "show") {
      if (activeSeats(s).length !== 2) return { state: s, error: "Show is only available heads-up." };
      if (s.pot < s.boot * s.seats * 2) return { state: s, error: "The pot is too small for a show." };
      const cost = callCostFor(s, seat);
      if (!pay(s, seat, cost)) return { state: s, error: "Not enough chips to call the show." };
      showdown(s, seat);
      return { state: s };
    }

    return { state: s, error: "Unknown action." };
  },

  bot(state, seat, difficulty): GameAction {
    const s = state;
    const rand = rng((s.seed ^ (s.round * 2246822519) ^ (seat * 3266489917) ^ s.pot) >>> 0);
    const live = activeSeats(s);
    if (live.length === 1) return { type: "pack" };

    // First look: blind play is cheaper, so some bots stay dark for a round.
    if (!s.seen[seat] && s.round <= 2 && difficulty !== "expert" && rand() < 0.3) {
      const cost = callCostFor(s, seat);
      if (s.chips[seat] >= cost) return { type: "chaal", cost };
      return { type: "pack" };
    }

    const samples = difficulty === "easy" ? 70 : difficulty === "normal" ? 160 : difficulty === "hard" ? 260 : 380;
    const equity = equityOf(s, seat, samples, rand);
    const callCost = callCostFor(s, seat);
    const potOdds = callCost / (s.pot + callCost);
    const opponents = live.length - 1;
    const aggression = difficulty === "easy" ? 0.04 : difficulty === "normal" ? 0.09 : difficulty === "hard" ? 0.13 : 0.17;
    const caution = difficulty === "easy" ? 0.72 : difficulty === "normal" ? 0.86 : difficulty === "hard" ? 0.94 : 1.0;

    const raiseTo = Math.min(s.maxStake, Math.max(s.stake + s.boot, Math.ceil(s.stake * 1.5)));
    const raiseCost = s.seen[seat] ? raiseTo * 2 : raiseTo;

    if (live.length === 2 && s.pot >= s.boot * s.seats * 2) {
      const showCost = callCostFor(s, seat);
      if (equity > Math.max(0.42, potOdds * 0.85) && s.chips[seat] >= showCost) {
        return { type: "show", cost: showCost };
      }
    }

    if (equity > potOdds + aggression && raiseTo > s.stake && s.chips[seat] >= raiseCost && rand() < 0.72) {
      return { type: "raise", amount: raiseTo, cost: raiseCost };
    }
    if (equity > potOdds * caution && s.chips[seat] >= callCost) {
      return { type: "chaal", cost: callCost };
    }
    // Expert bots throw in a rare pressure bluff when the table is tight.
    if (difficulty === "expert" && opponents >= 2 && rand() < 0.05 && s.chips[seat] >= raiseCost) {
      return { type: "raise", amount: raiseTo, cost: raiseCost };
    }
    if (equity > potOdds * 0.55 && rand() < 0.25 && s.chips[seat] >= callCost) {
      return { type: "chaal", cost: callCost };
    }
    return { type: "pack" };
  },
};

export type { TeenPattiState };
