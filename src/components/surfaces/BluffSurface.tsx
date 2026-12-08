import { useEffect, useState } from "react";
import { PlayingCard } from "../Card";
import { SeatStrip } from "../SeatStrip";
import { LogRail } from "../LogRail";
import { Button, Tag } from "../ui";
import type { SurfaceProps } from "./types";
import { rankLabel, type Card } from "../../lib/cards";

interface BluffTable {
  pileCount: number;
  claim: { rank: number; count: number; seat: number } | null;
  lastPlay: { seat: number; count: number } | null;
  pendingWin: number | null;
  minRank: number;
  playableRanks: number[];
  history: { seat: number; rank: number; count: number }[];
  handSize: number;
  activeHands: number;
}

export function BluffSurface({ view, names, busy, onAction }: SurfaceProps) {
  const table = view.table as unknown as BluffTable;
  const hand = view.hand as Card[];
  const [picked, setPicked] = useState<string[]>([]);
  const [rank, setRank] = useState(table.minRank);

  useEffect(() => {
    setRank(table.minRank);
  }, [table.minRank]);

  const mine = view.you === view.turn && !view.over;
  const canPlay = view.actions.some((action) => action.type === "play");
  const canChallenge = view.actions.some((action) => action.type === "challenge");
  const canPass = view.actions.some((action) => action.type === "pass");
  const finalCall = table.pendingWin !== null;

  const toggle = (id: string) => {
    setPicked((current) => {
      if (current.includes(id)) return current.filter((value) => value !== id);
      if (current.length >= 4) return [...current.slice(1), id];
      return [...current, id];
    });
  };

  const submit = () => {
    if (picked.length === 0) return;
    onAction({ type: "play", rank, cards: picked });
    setPicked([]);
  };

  const accused = table.claim ? names[table.claim.seat] ?? `Seat ${table.claim.seat + 1}` : null;

  return (
    <section className="surface">
      <SeatStrip seats={view.seats} turn={view.turn} you={view.you} scoreLabel="Cards in hand" />

      <div className="felt">
        <div className="bluff-center">
          <div className="pile" aria-label={`${table.pileCount} cards in the pile`}>
            {table.pileCount > 0 ? (
              Array.from({ length: Math.min(5, table.pileCount) }).map((_, index) => (
                <div key={index} className="pcard back fan" style={{ marginLeft: index === 0 ? 0 : -26 }}>
                  <span className="pc-backmark">✦</span>
                </div>
              ))
            ) : (
              <div className="empty-pile">Open table</div>
            )}
            <span className="pilecount">{table.pileCount}</span>
          </div>

          <div className="claimbox">
            {table.claim ? (
              <>
                <p className="eyebrow">Last claim</p>
                <p className="claim">
                  {accused} says <b>{table.claim.count} × {rankLabel(table.claim.rank)}</b>
                </p>
              </>
            ) : (
              <>
                <p className="eyebrow">Fresh round</p>
                <p className="claim">Anything goes. Claim a rank and lay your cards.</p>
              </>
            )}
            {finalCall ? (
              <Tag tone="gold">
                {names[table.pendingWin ?? 0] ?? "A seat"} is out — call it or concede
              </Tag>
            ) : null}
          </div>
        </div>

        <LogRail log={view.log} />
      </div>

      <div className="handbar">
        <div className="hand">
          {hand.map((card) => (
            <PlayingCard
              key={card.id}
              card={card}
              selected={picked.includes(card.id)}
              onClick={mine && canPlay ? () => toggle(card.id) : undefined}
              disabled={!mine || !canPlay}
              dim={!mine || !canPlay}
            />
          ))}
        </div>

        <div className="actions">
          {mine && canPlay ? (
            <div className="claim-controls">
              <label className="mini-field">
                <span>Claim</span>
                <select value={rank} onChange={(event) => setRank(Number(event.target.value))}>
                  {Array.from({ length: 13 - table.minRank + 1 }, (_, index) => table.minRank + index).map((value) => (
                    <option key={value} value={value}>
                      {rankLabel(value)}
                    </option>
                  ))}
                </select>
              </label>
              <span className="muted">{picked.length} selected</span>
              <Button variant="primary" small onClick={submit} disabled={busy || picked.length === 0}>
                Lay cards
              </Button>
            </div>
          ) : null}

          {canChallenge ? (
            <Button variant="gold" small disabled={busy} onClick={() => onAction({ type: "challenge" })}>
              Call bluff
            </Button>
          ) : null}

          {canPass ? (
            <Button variant="primary" small disabled={busy} onClick={() => onAction({ type: "pass" })}>
              Let it stand
            </Button>
          ) : null}

          {!mine && !view.over ? <p className="muted waiting">Waiting for the table…</p> : null}
        </div>
      </div>
    </section>
  );
}
