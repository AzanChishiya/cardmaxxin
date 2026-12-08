import { clone, makeDeck, rankLabel, rng, shuffle, SUIT_GLYPH, type Card } from "../../lib/cards.js";
import { renderLog } from "../../lib/format.js";
import type { Engine, GameAction, GameView } from "../types.js";
import { BOARD, BOARD_CELLS, boardCode, isWildCell, windowsThrough } from "./board.js";

interface SequenceState {
  seats: number;
  seed: number;
  variant: string;
  board: string[];
  chips: (number | null)[];
  locked: boolean[];
  hands: Card[][];
  deck: Card[];
  discard: Card[];
  turn: number;
  sequences: number[];
  sequencesToWin: number;
  over: boolean;
  standings: number[];
  log: string[];
  lastPlaced: { seat: number; cell: number } | null;
  /** Turns in a row with no chip placed or struck; bounds a dead board. */
  idle: number;
}

function isOneEyed(card: Card): boolean {
  return card.r === 11 && (card.s === "S" || card.s === "H");
}

function isTwoEyed(card: Card): boolean {
  return card.r === 11 && (card.s === "D" || card.s === "C");
}

function nextSeat(seats: number, seat: number): number {
  return (seat + 1) % seats;
}

function usable(state: SequenceState, seat: number, cell: number): boolean {
  if (isWildCell(cell)) return true;
  return state.chips[cell] === seat;
}

function findSequences(state: SequenceState, seat: number, cell: number): number[][] {
  const found: number[][] = [];
  const seen = new Set<string>();
  for (const window of windowsThrough(cell)) {
    if (!window.includes(cell)) continue;
    let ok = true;
    let reused = 0;
    for (const index of window) {
      if (!usable(state, seat, index)) {
        ok = false;
        break;
      }
      if (state.locked[index] && state.chips[index] === seat) reused += 1;
    }
    if (!ok || reused > 1) continue;
    const key = window.slice().sort((a, b) => a - b).join(",");
    if (seen.has(key)) continue;
    seen.add(key);
    found.push(window);
  }
  return found;
}

function finish(state: SequenceState, winner: number): void {
  const rest = Array.from({ length: state.seats }, (_, i) => i)
    .filter((i) => i !== winner)
    .sort((a, b) => state.sequences[b] - state.sequences[a] || chipCount(state, b) - chipCount(state, a) || a - b);
  state.over = true;
  state.standings = [winner, ...rest];
  state.log.push(`#${winner} completes the winning sequence.`);
}

function chipCount(state: SequenceState, seat: number): number {
  return state.chips.filter((chip) => chip === seat).length;
}

/** When nobody can place any more chips, score the board instead of looping. */
function finishByScore(state: SequenceState): void {
  state.standings = Array.from({ length: state.seats }, (_, seat) => seat).sort(
    (a, b) => state.sequences[b] - state.sequences[a] || chipCount(state, b) - chipCount(state, a) || a - b,
  );
  state.over = true;
  state.log.push("The board has no legal moves left — the hand is scored on sequences and chips.");
}

function noteIdle(state: SequenceState): boolean {
  state.idle = (state.idle ?? 0) + 1;
  if (state.idle >= state.seats * 6) {
    finishByScore(state);
    return true;
  }
  return false;
}

function drawCard(state: SequenceState, rand: () => number): void {
  if (state.deck.length === 0 && state.discard.length > 0) {
    state.deck = shuffle(state.discard, rand);
    state.discard = [];
  }
  const card = state.deck.pop();
  if (card) state.hands[state.turn].push(card);
}

function emptyCells(): number[] {
  const cells: number[] = [];
  for (let i = 0; i < BOARD_CELLS; i++) if (!isWildCell(i)) cells.push(i);
  return cells;
}

function placementValue(state: SequenceState, seat: number, cell: number): number {
  let score = 0;
  for (const window of windowsThrough(cell)) {
    let mine = 0;
    let empty = 0;
    let opponent = 0;
    for (const index of window) {
      if (isWildCell(index)) mine += 1;
      else if (index === cell || state.chips[index] === seat) mine += 1;
      else if (state.chips[index] === null) empty += 1;
      else opponent += 1;
    }
    if (mine === 5) score += 5000;
    else score += mine * mine * 3 + (mine === 4 ? 55 : 0) + empty * 0.6;
    if (opponent === 4) score += 220;
    else if (opponent === 3) score += 18;
  }
  const row = Math.floor(cell / 10);
  const col = cell % 10;
  score += 2 - Math.abs(4.5 - row) * 0.25 - Math.abs(4.5 - col) * 0.25;
  return score;
}

function threatValue(state: SequenceState, seat: number, cell: number): number {
  let score = 0;
  for (const window of windowsThrough(cell)) {
    let opp = 0;
    let empty = 0;
    for (const index of window) {
      if (isWildCell(index)) opp += 1;
      else if (state.chips[index] === seat) opp += 1;
      else if (state.chips[index] === null) empty += 1;
    }
    if (opp >= 4) score += 100;
    else score += opp * opp;
    score += empty * 0.1;
  }
  return score;
}

function movesFor(state: SequenceState, seat: number) {
  const hand = state.hands[seat];
  const empties = emptyCells().filter((cell) => state.chips[cell] === null);
  const moves: { cardId: string; kind: "place" | "strike" | "dead"; cells: number[] }[] = [];
  for (const card of hand) {
    if (isTwoEyed(card)) {
      moves.push({ cardId: card.id, kind: "place", cells: empties });
      continue;
    }
    if (isOneEyed(card)) {
      const targets = Array.from({ length: BOARD_CELLS }, (_, i) => i).filter(
        (cell) => state.chips[cell] !== null && state.chips[cell] !== seat && !state.locked[cell],
      );
      moves.push({ cardId: card.id, kind: "strike", cells: targets });
      continue;
    }
    const code = boardCode(card);
    const cells = Array.from({ length: BOARD_CELLS }, (_, i) => i).filter((i) => state.board[i] === code && state.chips[i] === null);
    if (cells.length === 0) moves.push({ cardId: card.id, kind: "dead", cells: [] });
    else moves.push({ cardId: card.id, kind: "place", cells });
  }
  return moves;
}

export const sequenceEngine: Engine<SequenceState> = {
  create({ seats, seed }) {
    const rand = rng(seed);
    const deck = shuffle(makeDeck(2), rand);
    const handSize = seats <= 4 ? 6 : 5;
    const hands: Card[][] = Array.from({ length: seats }, () => []);
    for (let round = 0; round < handSize; round++) {
      for (let seat = 0; seat < seats; seat++) hands[seat].push(deck.pop() as Card);
    }
    return {
      seats,
      seed,
      variant: "classic",
      board: BOARD,
      chips: Array.from({ length: BOARD_CELLS }, () => null),
      locked: Array.from({ length: BOARD_CELLS }, () => false),
      hands,
      deck,
      discard: [],
      turn: 0,
      sequences: Array.from({ length: seats }, () => 0),
      sequencesToWin: seats <= 4 ? 2 : 1,
      over: false,
      standings: [],
      log: [`Sequence: ${seats} seats, ${handSize} cards each.`, `${seats <= 4 ? 2 : 1} sequence${seats <= 4 ? "s" : ""} to win.`],
      lastPlaced: null,
      idle: 0,
    };
  },

  view(state, you, names): GameView {
    const hand = state.hands[you];
    const moves = state.over ? [] : movesFor(state, you);
    let placeCard = "";
    let placeCells: number[] = [];
    const actions: GameAction[] = [];
    if (!state.over && state.turn === you) {
      for (const move of moves) {
        if (move.kind === "place" && move.cells.length > 0) {
          if (!placeCard) {
            placeCard = move.cardId;
            placeCells = move.cells;
          }
          actions.push({ type: "play", cardId: move.cardId });
        }
        if (move.kind === "strike" && move.cells.length > 0) actions.push({ type: "strike", cardId: move.cardId });
        if (move.kind === "dead") actions.push({ type: "dead", cardId: move.cardId });
      }
      if (actions.length === 0) actions.push({ type: "pass" });
    }
    return {
      gameId: "sequence",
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
        score: state.sequences[seat],
      })),
      hand,
      table: {
        board: state.board,
        chips: state.chips,
        locked: state.locked,
        moves,
        sequences: state.sequences,
        sequencesToWin: state.sequencesToWin,
        deckCount: state.deck.length,
        discardCount: state.discard.length,
        lastPlaced: state.lastPlaced,
        placeCard,
        placeCells,
      },
      actions,
      rules: { seats: state.seats, variant: "classic", sequencesToWin: state.sequencesToWin },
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
    if (seat !== s.turn) return { state: s, error: "Not your turn." };
    const hand = s.hands[seat];
    const card = hand.find((c) => c.id === action.cardId);
    if (!card) return { state: s, error: "Card not in hand." };
    const rand = rng((s.seed ^ (s.hands.reduce((n, h) => n + h.length, 0) * 2654435761)) >>> 0);

    if (action.type === "dead") {
      if (card.r === 11) return { state: s, error: "Jacks are never dead." };
      const code = boardCode(card);
      const open = Array.from({ length: BOARD_CELLS }, (_, i) => i).some((i) => s.board[i] === code && s.chips[i] === null);
      if (open) return { state: s, error: "That card still has an open space." };
      s.hands[seat] = hand.filter((c) => c.id !== card.id);
      s.discard.push(card);
      s.log.push(`#${seat} swaps a dead ${rankLabel(card.r)}${SUIT_GLYPH[card.s]}.`);
      drawCard(s, rand);
      if (noteIdle(s)) return { state: s };
      return { state: s };
    }

    if (action.type === "strike") {
      if (!isOneEyed(card)) return { state: s, error: "Only a one-eyed jack can strike." };
      const cell = Number(action.cell);
      if (!Number.isInteger(cell) || cell < 0 || cell >= BOARD_CELLS) return { state: s, error: "Choose a chip." };
      const owner = s.chips[cell];
      if (owner === null || owner === seat) return { state: s, error: "Strike an opponent chip." };
      if (s.locked[cell]) return { state: s, error: "That chip is part of a completed sequence." };
      s.chips[cell] = null;
      s.hands[seat] = hand.filter((c) => c.id !== card.id);
      s.discard.push(card);
      s.log.push(`#${seat} strikes #${owner} off the board with a one-eyed jack.`);
      s.idle = 0;
      drawCard(s, rand);
      s.turn = nextSeat(s.seats, seat);
      return { state: s };
    }

    if (action.type === "play") {
      const cell = Number(action.cell);
      if (!Number.isInteger(cell) || cell < 0 || cell >= BOARD_CELLS) return { state: s, error: "Choose a space." };
      if (isWildCell(cell)) return { state: s, error: "Corners are already free spaces." };
      if (s.chips[cell] !== null) return { state: s, error: "That space is taken." };
      if (isOneEyed(card)) return { state: s, error: "A one-eyed jack strikes a chip — use the strike action." };
      if (!isTwoEyed(card) && s.board[cell] !== boardCode(card)) return { state: s, error: "That card does not match this space." };

      s.chips[cell] = seat;
      s.idle = 0;
      s.hands[seat] = hand.filter((c) => c.id !== card.id);
      s.discard.push(card);
      s.lastPlaced = { seat, cell };
      const sequences = findSequences(s, seat, cell);
      if (sequences.length > 0) {
        for (const window of sequences) {
          s.sequences[seat] += 1;
          for (const index of window) if (s.chips[index] === seat) s.locked[index] = true;
        }
        s.log.push(`Sequence! #${seat} links five and is on ${s.sequences[seat]}/${s.sequencesToWin}.`);
      }
      if (s.sequences[seat] >= s.sequencesToWin) {
        finish(s, seat);
        return { state: s };
      }
      drawCard(s, rand);
      s.turn = nextSeat(s.seats, seat);
      return { state: s };
    }

    if (action.type === "pass") {
      s.log.push(`#${seat} has no play and draws.`);
      drawCard(s, rand);
      s.turn = nextSeat(s.seats, seat);
      noteIdle(s);
      return { state: s };
    }

    return { state: s, error: "Unknown action." };
  },

  bot(state, seat, difficulty): GameAction {
    const s = state;
    const rand = rng((s.seed ^ (s.discard.length * 2246822519) ^ (seat * 3266489917)) >>> 0);
    const moves = movesFor(s, seat);
    const places = moves.filter((m) => m.kind === "place" && m.cells.length > 0);

    if (places.length === 0) {
      const strike = moves.find((m) => m.kind === "strike" && m.cells.length > 0);
      if (strike) {
        const scored = strike.cells
          .map((cell) => ({ cell, value: threatValue(s, seat, cell) + (s.locked[cell] ? 0 : 0) }))
          .sort((a, b) => b.value - a.value);
        return { type: "strike", cardId: strike.cardId, cell: scored[0].cell };
      }
      const dead = moves.find((m) => m.kind === "dead");
      if (dead) return { type: "dead", cardId: dead.cardId };
      return { type: "pass" };
    }

    const noise = difficulty === "easy" ? 0.5 : difficulty === "normal" ? 0.18 : difficulty === "hard" ? 0.06 : 0;
    if (rand() < noise) {
      const move = places[Math.floor(rand() * places.length)];
      return { type: "play", cardId: move.cardId, cell: move.cells[Math.floor(rand() * move.cells.length)] };
    }

    const scored: { cardId: string; cell: number; value: number }[] = [];
    for (const move of places) {
      const twoEyed = s.hands[seat].find((c) => c.id === move.cardId);
      const isJack = twoEyed ? isTwoEyed(twoEyed) : false;
      for (const cell of move.cells) {
        let value = placementValue(s, seat, cell);
        if (isJack) value = value * 0.9 + 12;
        scored.push({ cardId: move.cardId, cell, value });
      }
    }
    scored.sort((a, b) => b.value - a.value);
    const window = scored.slice(0, difficulty === "expert" ? 1 : 2);
    const pick = window[Math.floor(rand() * window.length)];
    return { type: "play", cardId: pick.cardId, cell: pick.cell };
  },
};

export type { SequenceState };
