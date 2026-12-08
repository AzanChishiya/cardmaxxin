import { clone, makeDeck, rankLabel, shuffle, rng, SUIT_GLYPH, type Card, type Suit } from "../../lib/cards.js";
import { renderLog } from "../../lib/format.js";
import type { Engine, GameAction, GameView } from "../types.js";

interface TrickPlay {
  seat: number;
  card: Card;
}

interface TrumpsState {
  seats: number;
  seed: number;
  hands: Card[][];
  trump: Suit;
  leader: number;
  turn: number;
  trick: TrickPlay[];
  tricks: number[];
  points: number[];
  played: Card[];
  handSize: number;
  trickNo: number;
  over: boolean;
  standings: number[];
  log: string[];
}

function nextSeat(seats: number, seat: number): number {
  return (seat + 1) % seats;
}

function pipValue(card: Card): number {
  return card.r === 1 ? 15 : card.r >= 10 ? 10 : card.r;
}

function trickWinner(plays: TrickPlay[], trump: Suit): number {
  if (plays.length === 0) return 0;
  const led = plays[0].card.s;
  let best = plays[0];
  for (const play of plays) {
    const card = play.card;
    const bestIsTrump = best.card.s === trump;
    const cardIsTrump = card.s === trump;
    if (cardIsTrump && !bestIsTrump) {
      best = play;
    } else if (cardIsTrump === bestIsTrump && card.s === (cardIsTrump ? trump : led) && best.card.s === (bestIsTrump ? trump : led)) {
      if (card.r > best.card.r) best = play;
    }
  }
  return best.seat;
}

function legalCards(hand: Card[], trick: TrickPlay[]): Card[] {
  if (trick.length === 0) return hand;
  const led = trick[0].card.s;
  const following = hand.filter((c) => c.s === led);
  return following.length > 0 ? following : hand;
}

function bestReply(hand: Card[], trick: TrickPlay[], trump: Suit, plays: Card[]): Card {
  const legal = legalCards(hand, trick);
  if (legal.length === 1) return legal[0];
  if (trick.length === 0) {
    const plain = legal.filter((c) => c.s !== trump).sort((a, b) => a.r - b.r);
    return plain[0] ?? [...legal].sort((a, b) => a.r - b.r)[0];
  }
  const currentWinner = trickWinner(trick, trump);
  const winning = legal.filter((card) => {
    const probe = [...trick, { seat: -1, card }];
    return trickWinner(probe, trump) === -1;
  });
  const pool = winning.length > 0 ? winning : legal;
  void currentWinner;
  void plays;
  if (winning.length > 0) {
    return winning.sort((a, b) => (a.s === trump ? 1 : 0) - (b.s === trump ? 1 : 0) || a.r - b.r)[0];
  }
  const nonTrump = pool.filter((c) => c.s !== trump).sort((a, b) => a.r - b.r);
  return nonTrump[0] ?? [...pool].sort((a, b) => a.r - b.r)[0];
}

function samplePool(state: TrumpsState, seat: number): Card[] {
  const known = new Set<string>(state.hands[seat].map((c) => c.id));
  for (const card of state.played) known.add(card.id);
  for (const play of state.trick) known.add(play.card.id);
  return makeDeck(1).filter((c) => !known.has(c.id));
}

/** Determinised playout with a greedy policy on every seat. */
function rollout(state: TrumpsState, seat: number, hands: Card[][], trick: TrickPlay[], leader: number, trump: Suit, rand: () => number): number {
  const table = hands.map((hand) => [...hand]);
  let staged = [...trick];
  let lead = leader;
  let taken = 0;
  let guard = 0;
  while (guard++ < 200 && table.some((hand) => hand.length > 0)) {
    if (staged.length === state.seats) {
      const winner = trickWinner(staged, trump);
      if (winner === seat) taken++;
      lead = winner;
      staged = [];
      continue;
    }
    const turn = staged.length === 0 ? lead : nextSeat(state.seats, staged[staged.length - 1].seat);
    const hand = table[turn];
    if (hand.length === 0) break;
    const card = bestReply(hand, staged, trump, staged.map((p) => p.card));
    table[turn] = hand.filter((c) => c.id !== card.id);
    staged.push({ seat: turn, card });
  }
  if (staged.length > 0) {
    const winner = trickWinner(staged, trump);
    if (winner === seat) taken++;
  }
  void rand;
  return taken;
}

function standingsOf(state: TrumpsState): number[] {
  return Array.from({ length: state.seats }, (_, i) => i).sort(
    (a, b) => state.tricks[b] - state.tricks[a] || state.points[b] - state.points[a] || a - b,
  );
}

function finish(state: TrumpsState): void {
  state.over = true;
  state.standings = standingsOf(state);
  state.log.push(`Hand complete. #${state.standings[0]} takes the round with ${state.tricks[state.standings[0]]} tricks.`);
}

export const trumpsEngine: Engine<TrumpsState> = {
  create({ seats, seed }) {
    const rand = rng(seed);
    const deck = shuffle(makeDeck(1), rand);
    const handSize = Math.min(10, Math.floor(52 / seats));
    const hands: Card[][] = Array.from({ length: seats }, () => []);
    let index = 0;
    for (let round = 0; round < handSize; round++) {
      for (let seat = 0; seat < seats; seat++) hands[seat].push(deck[index++]);
    }
    for (const hand of hands) hand.sort((a, b) => (a.s === b.s ? a.r - b.r : a.s.localeCompare(b.s)));
    const trump = deck[index].s;
    const leader = Math.floor(rand() * seats);
    return {
      seats,
      seed,
      hands,
      trump,
      leader,
      turn: leader,
      trick: [],
      tricks: Array.from({ length: seats }, () => 0),
      points: Array.from({ length: seats }, () => 0),
      played: [],
      handSize,
      trickNo: 0,
      over: false,
      standings: [],
      log: [
        `Trumps: ${handSize} tricks, ${SUIT_GLYPH[trump]} is trump.`,
        `#${leader} leads the first trick.`,
      ],
    };
  },

  view(state, you, names): GameView {
    const hand = state.hands[you];
    const legal = state.over ? [] : legalCards(hand, state.trick);
    const actions: GameAction[] = legal.map((card) => ({ type: "play", cardId: card.id }));
    return {
      gameId: "trumps",
      you,
      turn: state.over ? null : state.turn,
      over: state.over,
      standings: state.standings,
      log: renderLog(state.log, names),
      seats: Array.from({ length: state.seats }, (_, seat) => ({
        seat,
        name: names?.[seat] ?? `Seat ${seat + 1}`,
        cards: state.hands[seat].length,
        active: true,
        score: state.tricks[seat],
      })),
      hand: hand.slice().sort((a, b) => a.r - b.r || a.s.localeCompare(b.s)),
      table: {
        trump: state.trump,
        trick: state.trick.map((play) => ({ seat: play.seat, card: play.card })),
        tricks: state.tricks,
        points: state.points,
        trickNo: state.trickNo,
        handSize: state.handSize,
        legalIds: legal.map((c) => c.id),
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
    if (action.type !== "play") return { state: s, error: "Play a card." };
    const cardId = String(action.cardId ?? "");
    const hand = s.hands[seat];
    const card = hand.find((c) => c.id === cardId);
    if (!card) return { state: s, error: "That card is not in your hand." };
    if (!legalCards(hand, s.trick).some((c) => c.id === cardId)) {
      return { state: s, error: `You must follow ${SUIT_GLYPH[s.trick[0]?.card.s ?? card.s]}.` };
    }
    s.hands[seat] = hand.filter((c) => c.id !== cardId);
    s.trick.push({ seat, card });
    s.played.push(card);
    if (s.trick.length === s.seats) {
      const winner = trickWinner(s.trick, s.trump);
      s.tricks[winner] += 1;
      s.points[winner] += s.trick.reduce((sum, play) => sum + pipValue(play.card), 0);
      s.log.push(`Trick ${s.trickNo + 1}: #${winner} takes it with ${rankLabel(s.trick.find((p) => p.seat === winner)!.card.r)}${SUIT_GLYPH[s.trick.find((p) => p.seat === winner)!.card.s]}.`);
      s.trickNo += 1;
      s.trick = [];
      s.leader = winner;
      s.turn = winner;
      if (s.trickNo >= s.handSize) finish(s);
    } else {
      s.turn = nextSeat(s.seats, seat);
    }
    return { state: s };
  },

  bot(state, seat, difficulty): GameAction {
    const s = state;
    const legal = legalCards(s.hands[seat], s.trick);
    if (legal.length === 1) return { type: "play", cardId: legal[0].id };
    const rand = rng((s.seed ^ (s.trickNo * 2246822519) ^ (seat * 3266489917) ^ s.trick.length) >>> 0);
    if (difficulty === "easy" && rand() < 0.32) {
      return { type: "play", cardId: legal[Math.floor(rand() * legal.length)].id };
    }

    const samples = difficulty === "easy" ? 24 : difficulty === "normal" ? 70 : difficulty === "hard" ? 140 : 240;
    const pool = samplePool(s, seat);
    const opponents = Array.from({ length: s.seats }, (_, i) => i).filter((i) => i !== seat);
    const scores = new Map<string, number>();
    for (const card of legal) scores.set(card.id, 0);

    for (let sample = 0; sample < samples; sample++) {
      const shuffled = shuffle([...pool], rand);
      const hands = s.hands.map((hand, i) => (i === seat ? [...hand] : []));
      let cursor = 0;
      for (const opponent of opponents) {
        const count = s.hands[opponent].length;
        hands[opponent] = shuffled.slice(cursor, cursor + count);
        cursor += count;
      }
      for (const card of legal) {
        const handsCopy = hands.map((hand) => [...hand]);
        handsCopy[seat] = handsCopy[seat].filter((c) => c.id !== card.id);
        const staged = [...s.trick, { seat, card }];
        let lead = s.leader;
        if (staged.length === s.seats) {
          lead = trickWinner(staged, s.trump);
          const won = lead === seat ? 1 : 0;
          scores.set(card.id, (scores.get(card.id) ?? 0) + won + rollout(s, seat, handsCopy, [], lead, s.trump, rand));
        } else {
          scores.set(card.id, (scores.get(card.id) ?? 0) + rollout(s, seat, handsCopy, staged, lead, s.trump, rand));
        }
      }
    }

    const ranked = legal
      .map((card) => ({ card, score: scores.get(card.id) ?? 0 }))
      .sort((a, b) => b.score - a.score || a.card.r - b.card.r);
    const noise = difficulty === "easy" ? 0.45 : difficulty === "normal" ? 0.14 : difficulty === "hard" ? 0.05 : 0;
    if (rand() < noise) {
      const window = ranked.slice(0, Math.min(3, ranked.length));
      return { type: "play", cardId: window[Math.floor(rand() * window.length)].card.id };
    }
    return { type: "play", cardId: ranked[0].card.id };
  },
};

export type { TrumpsState };
