import { PlayingCard } from "../Card";
import { SeatStrip } from "../SeatStrip";
import { LogRail } from "../LogRail";
import { Button, Tag } from "../ui";
import type { SurfaceProps } from "./types";
import type { Card } from "../../lib/cards";
import { evaluateTeenPatti, TP_CATEGORY } from "../../games/teenpatti/eval";

interface TeenPattiTable {
  pot: number;
  boot: number;
  stake: number;
  maxStake: number;
  chips: number[];
  seen: boolean[];
  inHand: boolean[];
  revealed: Record<string, Card[]>;
  live: number[];
  seen_you: boolean;
  callCost: number;
  raiseTo: number;
  showCost: number;
  canShow: boolean;
  round: number;
}

export function TeenPattiSurface({ view, names, busy, onAction }: SurfaceProps) {
  const table = view.table as unknown as TeenPattiTable;
  const hand = view.hand as Card[];
  const mine = view.you === view.turn && !view.over;
  const has = (type: string) => view.actions.some((action) => action.type === type);
  const tags: Record<number, string> = {};
  for (let seat = 0; seat < view.seats.length; seat++) {
    if (!table.inHand[seat]) tags[seat] = "packed";
    else tags[seat] = table.seen[seat] ? "seen" : "blind";
  }
  const revealed = Object.entries(table.revealed);
  const category = hand.length === 3 ? TP_CATEGORY[evaluateTeenPatti(hand)[0]] : null;

  return (
    <section className="surface">
      <SeatStrip
        seats={view.seats}
        turn={view.turn}
        you={view.you}
        tags={tags}
        scoreLabel="Chips"
        scoreSuffix="ch"
      />

      <div className="felt">
        <div className="tp-center">
          <div className="potbox">
            <p className="eyebrow">Pot</p>
            <p className="pot">{table.pot}</p>
            <p className="muted small">Stake {table.stake} · Boot {table.boot}</p>
          </div>

          <div className="tp-tablecards">
            {revealed.length > 0 ? (
              revealed.map(([seat, cards]) => (
                <div key={seat} className="reveal">
                  <div className="reveal-cards">
                    {cards.map((card) => (
                      <PlayingCard key={card.id} card={card} small />
                    ))}
                  </div>
                  <span className="muted small">{names[Number(seat)] ?? `Seat ${Number(seat) + 1}`}</span>
                </div>
              ))
            ) : (
              <div className="tp-hint">
                <Tag tone="neutral">{table.live.length} still in</Tag>
                <Tag tone="gold">Round {table.round}</Tag>
              </div>
            )}
          </div>
        </div>

        {view.over ? (
          <div className="banner gold">
            {view.seats.find((seat) => seat.seat === view.standings[0])?.name ?? "Winner"} takes the pot.
          </div>
        ) : null}

        <LogRail log={view.log} />
      </div>

      <div className="handbar">
        <div className="hand">
          {table.seen_you && hand.length === 3 ? (
            hand.map((card) => <PlayingCard key={card.id} card={card} />)
          ) : (
            <>
              <PlayingCard faceDown />
              <PlayingCard faceDown />
              <PlayingCard faceDown />
            </>
          )}
          {category ? <span className="handtag">{category}</span> : null}
        </div>

        <div className="actions">
          {mine && has("see") ? (
            <Button variant="ghost" small disabled={busy} onClick={() => onAction({ type: "see" })}>
              See cards
            </Button>
          ) : null}
          {mine && has("chaal") ? (
            <Button variant="primary" small disabled={busy} onClick={() => onAction({ type: "chaal", cost: table.callCost })}>
              Chaal · {table.callCost}
            </Button>
          ) : null}
          {mine && has("raise") ? (
            <Button variant="gold" small disabled={busy} onClick={() => onAction({ type: "raise", amount: table.raiseTo })}>
              Raise to {table.raiseTo}
            </Button>
          ) : null}
          {mine && has("show") ? (
            <Button variant="ghost" small disabled={busy} onClick={() => onAction({ type: "show", cost: table.showCost })}>
              Show · {table.showCost}
            </Button>
          ) : null}
          {mine && has("pack") ? (
            <Button variant="quiet" small disabled={busy} onClick={() => onAction({ type: "pack" })}>
              Pack
            </Button>
          ) : null}
          {!mine && !view.over ? <p className="muted waiting">Waiting for the table…</p> : null}
        </div>
      </div>
    </section>
  );
}
