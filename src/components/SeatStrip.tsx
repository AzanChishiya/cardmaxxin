import type { SeatView } from "../games/types";
import { initials } from "../lib/format";

export function SeatStrip({
  seats,
  turn,
  you,
  tags,
  scoreLabel,
  scoreSuffix,
}: {
  seats: SeatView[];
  turn: number | null;
  you: number;
  tags?: Record<number, string>;
  scoreLabel?: string;
  scoreSuffix?: string;
}) {
  return (
    <div className="seatstrip" role="list" aria-label="Players at the table">
      {seats.map((seat) => (
        <div
          key={seat.seat}
          role="listitem"
          className={`seat ${turn === seat.seat ? "turn" : ""} ${you === seat.seat ? "you" : ""} ${seat.active ? "" : "out"}`.trim()}
        >
          <span className="avatar" aria-hidden>
            {initials(seat.name)}
          </span>
          <span className="seatmeta">
            <b>{seat.name}</b>
            <small>
              {seat.active ? `${seat.cards} card${seat.cards === 1 ? "" : "s"}` : "out"}
              {tags?.[seat.seat] ? ` · ${tags[seat.seat]}` : ""}
            </small>
          </span>
          <span className="scorepill" title={scoreLabel}>
            {seat.score}
            {scoreSuffix ? <i>{scoreSuffix}</i> : null}
          </span>
          {turn === seat.seat ? <span className="turn-dot" aria-label="To act" /> : null}
        </div>
      ))}
    </div>
  );
}
