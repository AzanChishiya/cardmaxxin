import { useState } from "react";
import { UnoFace, unoLabel } from "../Card";
import { SeatStrip } from "../SeatStrip";
import { LogRail } from "../LogRail";
import { Button, Tag } from "../ui";
import type { SurfaceProps } from "./types";
import type { UnoCard, UnoColor } from "../../games/uno/engine";
import type { GameAction } from "../../games/types";

interface UnoTable {
  top: UnoCard | null;
  color: UnoColor;
  dir: 1 | -1;
  pending: number;
  pendingKind: string | null;
  deckCount: number;
  discardCount: number;
  variant: string;
  sevenZero: boolean;
  jumpIn: boolean;
  stacking: boolean;
  drewId: string | null;
  out: boolean[];
  wildColorHint: UnoColor;
}

const COLOR_LABEL: Record<string, string> = { r: "Red", g: "Green", b: "Blue", y: "Yellow" };

export function UnoSurface({ view, busy, onAction }: SurfaceProps) {
  const table = view.table as unknown as UnoTable;
  const hand = view.hand as UnoCard[];
  const [picked, setPicked] = useState<string | null>(null);
  const [color, setColor] = useState<UnoColor | null>(null);
  const [target, setTarget] = useState<number | null>(null);

  const mine = view.you === view.turn && !view.over;
  const playable = new Set(view.actions.filter((a) => a.type === "play").map((a) => String(a.cardId)));
  const jumps = view.actions.filter((a) => a.type === "jump");
  const pickedCard = hand.find((card) => card.id === picked);
  const has = (type: string) => view.actions.some((action) => action.type === type);

  const chooseCard = (card: UnoCard) => {
    if (!playable.has(card.id)) return;
    setPicked(card.id);
    setColor(card.c === "w" ? table.wildColorHint : null);
    setTarget(null);
  };

  const play = () => {
    if (!pickedCard) return;
    const action: GameAction = { type: "play", cardId: pickedCard.id };
    if (pickedCard.c === "w") action.color = color ?? table.wildColorHint;
    if (table.sevenZero && pickedCard.v === "7") action.target = target ?? undefined;
    onAction(action);
    setPicked(null);
    setColor(null);
    setTarget(null);
  };

  const targets = view.seats.filter((seat) => seat.seat !== view.you && seat.active);

  return (
    <section className="surface">
      <SeatStrip seats={view.seats} turn={view.turn} you={view.you} scoreLabel="Cards in hand" />

      <div className="felt">
        <div className="uno-center">
          <div className="pile" aria-label={`Draw pile, ${table.deckCount} cards`}>
            <div className="pcard back">
              <span className="pc-backmark">✦</span>
            </div>
            <span className="pilecount">{table.deckCount}</span>
          </div>

          <div className="discard">
            {table.top ? <UnoFace card={table.top} /> : null}
            <span className={`color-ring c-${table.color}`} aria-label={`Active colour ${COLOR_LABEL[table.color]}`} />
          </div>

          <div className="uno-facts">
            <Tag tone="neutral">{table.dir === 1 ? "Clockwise ↻" : "Counter ↺"}</Tag>
            {table.pending > 0 ? <Tag tone="red">Stack +{table.pending}</Tag> : null}
            {table.sevenZero ? <Tag tone="gold">7-0 live</Tag> : null}
            {table.jumpIn ? <Tag tone="green">Jump-in live</Tag> : null}
          </div>
        </div>

        {view.over ? (
          <div className="banner gold">
            {view.seats.find((seat) => seat.seat === view.standings[0])?.name ?? "Winner"} takes the hand.
          </div>
        ) : null}

        {!view.over && table.pending > 0 && mine ? (
          <div className="banner danger">
            Take {table.pending} or stack a draw card.
          </div>
        ) : null}

        <LogRail log={view.log} />
      </div>

      <div className="handbar">
        <div className="hand">
          {hand.map((card) => (
            <UnoFace
              key={card.id}
              card={card}
              selected={picked === card.id}
              dim={mine && !playable.has(card.id)}
              onClick={() => chooseCard(card)}
              disabled={!mine}
            />
          ))}
        </div>

        <div className="actions">
          {pickedCard ? (
            <div className="choicebar">
              <div className="choice-head">
                <span className="choice-title">Play {unoLabel(pickedCard)}</span>
                <span className="muted">
                  {pickedCard.c === "w" ? "Choose a colour" : COLOR_LABEL[pickedCard.c]}
                </span>
              </div>
              {pickedCard.c === "w" ? (
                <div className="swatches" role="group" aria-label="Choose a colour">
                  {(["r", "g", "b", "y"] as UnoColor[]).map((option) => (
                    <button
                      key={option}
                      type="button"
                      className={`swatch uc-${option} ${color === option ? "active" : ""}`}
                      onClick={() => setColor(option)}
                      aria-label={COLOR_LABEL[option]}
                      aria-pressed={color === option}
                    />
                  ))}
                </div>
              ) : null}
              {table.sevenZero && pickedCard.v === "7" ? (
                <div className="targets" role="group" aria-label="Swap hands with">
                  {targets.map((seat) => (
                    <button
                      key={seat.seat}
                      type="button"
                      className={`target ${target === seat.seat ? "active" : ""}`}
                      onClick={() => setTarget(seat.seat)}
                    >
                      {seat.name} · {seat.cards}
                    </button>
                  ))}
                </div>
              ) : null}
              <div className="actionrow">
                <Button variant="primary" small onClick={play} disabled={busy || (table.sevenZero && pickedCard.v === "7" && target === null)}>
                  Play card
                </Button>
                <Button variant="quiet" small onClick={() => setPicked(null)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : null}

          {jumps.length > 0 ? (
            <Button
              variant="gold"
              small
              disabled={busy}
              onClick={() => onAction({ type: "jump", cardId: jumps[0].cardId })}
            >
              Jump in
            </Button>
          ) : null}

          {has("draw") ? (
            <Button variant="ghost" small disabled={busy} onClick={() => onAction({ type: "draw" })}>
              {table.pending > 0 ? `Take +${table.pending}` : "Draw a card"}
            </Button>
          ) : null}

          {has("pass") ? (
            <Button variant="quiet" small disabled={busy} onClick={() => onAction({ type: "pass" })}>
              Pass
            </Button>
          ) : null}

          {!mine && !view.over ? <p className="muted waiting">Waiting for the table…</p> : null}
        </div>
      </div>
    </section>
  );
}
