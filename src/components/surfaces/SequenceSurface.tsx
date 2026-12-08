import { useEffect, useState } from "react";
import { PlayingCard } from "../Card";
import { SeatStrip } from "../SeatStrip";
import { LogRail } from "../LogRail";
import { Button, Tag } from "../ui";
import type { SurfaceProps } from "./types";
import { rankLabel, SUIT_GLYPH, type Card } from "../../lib/cards";
import type { Suit } from "../../lib/cards";
import { initials } from "../../lib/format";

interface SequenceTable {
  board: string[];
  chips: (number | null)[];
  locked: boolean[];
  moves: { cardId: string; kind: "place" | "strike" | "dead"; cells: number[] }[];
  sequences: number[];
  sequencesToWin: number;
  deckCount: number;
  discardCount: number;
  placeCard: string;
  placeCells: number[];
}

function cellLabel(code: string): string {
  if (code === "W") return "★";
  const suit = code.slice(-1) as Suit;
  return `${rankLabel(Number(code.slice(0, -1)))}${SUIT_GLYPH[suit] ?? ""}`;
}

function cellRed(code: string): boolean {
  return code.endsWith("H") || code.endsWith("D");
}

export function SequenceSurface({ view, names, busy, onAction }: SurfaceProps) {
  const table = view.table as unknown as SequenceTable;
  const hand = view.hand as Card[];
  const mine = view.you === view.turn && !view.over;
  const [picked, setPicked] = useState<string | null>(table.placeCard || null);
  const [strikeMode, setStrikeMode] = useState(false);

  useEffect(() => {
    if (!hand.some((card) => card.id === picked)) setPicked(table.placeCard || null);
  }, [hand, picked, table.placeCard]);

  const move = table.moves.find((entry) => entry.cardId === picked) ?? null;
  const legal = new Set(mine && move ? move.cells : []);
  const selectedCard = hand.find((card) => card.id === picked) ?? null;
  const canPass = view.actions.some((action) => action.type === "pass");

  const choose = (card: Card, kind: "place" | "strike") => {
    if (!mine) return;
    setPicked(card.id);
    setStrikeMode(kind === "strike");
  };

  const cellClick = (cell: number) => {
    if (!mine || !picked || !move) return;
    if (!move.cells.includes(cell)) return;
    if (move.kind === "strike") onAction({ type: "strike", cardId: picked, cell });
    else if (move.kind === "place") onAction({ type: "play", cardId: picked, cell });
    setPicked(null);
  };

  return (
    <section className="surface">
      <SeatStrip
        seats={view.seats}
        turn={view.turn}
        you={view.you}
        scoreLabel={`Sequences of ${table.sequencesToWin}`}
      />

      <div className="felt felt-board">
        <div className="board-wrap">
          <div className="board" role="grid" aria-label="Sequence board">
            {table.board.map((code, index) => {
              const owner = table.chips[index];
              const isLegal = legal.has(index);
              return (
                <button
                  type="button"
                  key={index}
                  role="gridcell"
                  className={`cell ${code === "W" ? "wild" : ""} ${cellRed(code) ? "red" : ""} ${
                    isLegal ? "legal" : ""
                  } ${move?.kind === "strike" && isLegal ? "strike" : ""}`.trim()}
                  onClick={() => cellClick(index)}
                  disabled={!isLegal}
                  aria-label={`Row ${Math.floor(index / 10) + 1} column ${(index % 10) + 1}: ${cellLabel(code)}${
                    owner !== null ? `, ${names[owner] ?? "seat"} chip` : ""
                  }`}
                >
                  <span className="cellcode">{cellLabel(code)}</span>
                  {owner !== null && owner !== undefined ? (
                    <span
                      className={`chip chip-${owner} ${table.locked[index] ? "locked" : ""}`}
                      title={names[owner] ?? `Seat ${owner + 1}`}
                    >
                      {initials(names[owner] ?? "S")}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        <div className="board-side">
          <div className="board-facts">
            <Tag tone="neutral">Deck {table.deckCount}</Tag>
            <Tag tone="gold">
              {Object.entries(table.sequences).find(([seat]) => Number(seat) === view.you)?.[1] ?? 0}/
              {table.sequencesToWin}
            </Tag>
          </div>
          <p className="muted small">
            Two-eyed jacks place anywhere. One-eyed jacks strike an opponent chip. Corners are free.
          </p>
          <LogRail log={view.log} />
        </div>
      </div>

      <div className="handbar">
        <div className="hand">
          {hand.map((card) => {
            const entry = table.moves.find((item) => item.cardId === card.id);
            const dead = entry?.kind === "dead";
            const jack = card.r === 11;
            const oneEyed = jack && (card.s === "S" || card.s === "H");
            return (
              <div key={card.id} className="handcard">
                <PlayingCard
                  card={card}
                  selected={picked === card.id}
                  dim={mine && entry?.kind === "dead"}
                  onClick={
                    mine
                      ? () => choose(card, entry?.kind === "strike" ? "strike" : "place")
                      : undefined
                  }
                  disabled={!mine || busy}
                />
                {jack ? <span className="cardbadge">{oneEyed ? "strike" : "wild"}</span> : null}
                {dead ? <span className="cardbadge dead">dead</span> : null}
              </div>
            );
          })}
        </div>

        <div className="actions">
          {selectedCard ? (
            <p className="muted">
              {strikeMode || (selectedCard.r === 11 && (selectedCard.s === "S" || selectedCard.s === "H"))
                ? "Pick an opponent chip to remove."
                : "Pick a highlighted space."}
            </p>
          ) : null}
          {mine && move?.kind === "dead" ? (
            <Button variant="ghost" small disabled={busy} onClick={() => onAction({ type: "dead", cardId: picked })}>
              Swap dead card
            </Button>
          ) : null}
          {mine && canPass ? (
            <Button variant="quiet" small disabled={busy} onClick={() => onAction({ type: "pass" })}>
              No play · draw
            </Button>
          ) : null}
          {!mine && !view.over ? <p className="muted waiting">Waiting for the table…</p> : null}
        </div>
      </div>
    </section>
  );
}
