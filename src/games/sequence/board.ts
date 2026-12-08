import { rng, shuffle, SUITS, type Card } from "../../lib/cards.js";

export const BOARD_SIZE = 10;
export const BOARD_CELLS = BOARD_SIZE * BOARD_SIZE;

function isCorner(index: number): boolean {
  const row = Math.floor(index / BOARD_SIZE);
  const col = index % BOARD_SIZE;
  return (row === 0 || row === BOARD_SIZE - 1) && (col === 0 || col === BOARD_SIZE - 1);
}

function buildBoard(): string[] {
  const codes: string[] = [];
  for (const suit of SUITS) {
    for (let rank = 1; rank <= 13; rank++) {
      if (rank === 11) continue; // jacks never appear on the board
      codes.push(`${rank}${suit}`);
    }
  }
  const pool = shuffle([...codes, ...codes], rng(0x5eed5eed));
  const board = new Array<string>(BOARD_CELLS).fill("W");
  let cursor = 0;
  for (let i = 0; i < BOARD_CELLS; i++) {
    if (isCorner(i)) continue;
    board[i] = pool[cursor++];
  }
  return board;
}

export const BOARD: string[] = buildBoard();

export function boardCode(card: Card): string {
  return `${card.r}${card.s}`;
}

export function isWildCell(index: number): boolean {
  return BOARD[index] === "W";
}

export const DIRECTIONS: [number, number][] = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

/** Every valid 5-cell window that runs through a cell. */
export function windowsThrough(cell: number): number[][] {
  const row = Math.floor(cell / BOARD_SIZE);
  const col = cell % BOARD_SIZE;
  const windows: number[][] = [];
  for (const [dr, dc] of DIRECTIONS) {
    for (let offset = -4; offset <= 0; offset++) {
      const cells: number[] = [];
      let ok = true;
      for (let k = 0; k < 5; k++) {
        const r = row + dr * (offset + k);
        const c = col + dc * (offset + k);
        if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) {
          ok = false;
          break;
        }
        cells.push(r * BOARD_SIZE + c);
      }
      if (ok) windows.push(cells);
    }
  }
  return windows;
}

export function cellLabel(index: number): string {
  const code = BOARD[index];
  if (code === "W") return "★";
  const suit = code.slice(-1);
  return `${code.slice(0, -1)}${suit}`;
}
