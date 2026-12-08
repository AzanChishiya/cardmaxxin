import type { GameId, Engine } from "./types.js";
import { unoEngine } from "./uno/engine.js";
import { bluffEngine } from "./bluff/engine.js";
import { teenPattiEngine } from "./teenpatti/engine.js";
import { trumpsEngine } from "./trumps/engine.js";
import { sequenceEngine } from "./sequence/engine.js";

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
