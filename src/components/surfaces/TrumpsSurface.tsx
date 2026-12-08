import { PlayingCard } from "../Card";
import { SeatStrip } from "../SeatStrip";
import { LogRail } from "../LogRail";
import { Tag } from "../ui";
import type { SurfaceProps } from "./types";
import { SUIT_GLYPH, type Card, type Suit } from "../../lib/cards";

interface TrumpsTable {
  trump: Suit;
  trick: { seat: number; card: Card }[];
  tricks: number[];
  points: number[];
  trickNo: number;
  handSize: number;
  legalIds: string[];
}

export function TrumpsSurface({ view, names, busy, onAction }: SurfaceProps) {
  const table = view.table as unknown as TrumpsTable;
  const hand = view.hand as Card[];
  const mine = view.you === view.turn && !view.over;
  const legal = new Set(table.legalIds);

  return (
    <section className="surface">
      <SeatStrip
        seats={view.seats}
        turn={view.turn}
        you={view.you}
        scoreLabel="Tricks won"
        scoreSuffix="t"
      />

      <div className="felt">
        <div className="trumps-center">
          <div className="trumpbadge">
            <span className="eyebrow">Trump</span>
            <span className={`trump-suit ${table.trump === "H" || table.trump === "D" ? "red" : ""}`}>
              {SUIT_GLYPH[table.trump]}
            </span>
            <span className="muted small">
              Trick {Math.min(table.trickNo + 1, table.handSize)} / {table.handSize}
            </span>
          </div>

          <div className="trick-area" aria-label="Current trick">
            {table.trick.length === 0 ? <p className="muted">Fresh trick — lead any card.</p> : null}
            {table.trick.map((play) => (
              <div key={play.seat} className="trick-play">
                <PlayingCard card={play.card} small />
                <span className="muted small">{names[play.seat] ?? `Seat ${play.seat + 1}`}</span>
              </div>
            ))}
          </div>

          <Tag tone="neutral">
            {table.trick.length}/{view.seats.length} played
          </Tag>
        </div>

        <LogRail log={view.log} />
      </div>

      <div className="handbar">
        <div className="hand">
          {hand.map((card) => (
            <PlayingCard
              key={card.id}
              card={card}
              dim={mine && !legal.has(card.id)}
              onClick={mine && legal.has(card.id) ? () => onAction({ type: "play", cardId: card.id }) : undefined}
              disabled={!mine || busy}
            />
          ))}
        </div>
        <div className="actions">
          {!mine && !view.over ? <p className="muted waiting">Waiting for the table…</p> : null}
          {mine ? <p className="muted">Follow {SUIT_GLYPH[table.trick[0]?.card.s ?? table.trump]} if you can.</p> : null}
        </div>
      </div>
    </section>
  );
}
