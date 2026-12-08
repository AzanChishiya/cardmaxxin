import type { GameId, Engine } from "./types";
import { unoEngine } from "./uno/engine";
import { bluffEngine } from "./bluff/engine";
import { teenPattiEngine } from "./teenpatti/engine";
import { trumpsEngine } from "./trumps/engine";
import { sequenceEngine } from "./sequence/engine";

export const ENGINES: Record<GameId, Engine> = {
  uno: unoEngine,
  bluff: bluffEngine,
  teenpatti: teenPattiEngine,
  trumps: trumpsEngine,
  sequence: sequenceEngine,
};

export function engineFor(id: string): Engine | null {
  return (ENGINES as Record<string, Engine>)[id] ?? null;
}

export function isGameId(id: string): id is GameId {
  return Object.prototype.hasOwnProperty.call(ENGINES, id);
}
