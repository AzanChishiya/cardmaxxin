import { isRed, rankLabel, SUIT_GLYPH, type Card } from "../lib/cards";
import type { UnoCard } from "../games/uno/engine";

export function PlayingCard({
  card,
  onClick,
  selected,
  small,
  faceDown,
  disabled,
  dim,
}: {
  card?: Card;
  onClick?: () => void;
  selected?: boolean;
  small?: boolean;
  faceDown?: boolean;
  disabled?: boolean;
  dim?: boolean;
}) {
  const classes = `pcard ${small ? "small" : ""} ${selected ? "selected" : ""} ${dim ? "dim" : ""}`.trim();
  if (faceDown || !card) {
    return (
      <div className={`${classes} back`} aria-hidden="true">
        <span className="pc-backmark">✦</span>
      </div>
    );
  }
  return (
    <button
      type="button"
      className={`${classes} ${isRed(card) ? "red" : ""}`.trim()}
      onClick={onClick}
      disabled={disabled || !onClick}
      aria-label={`${rankLabel(card.r)} of ${card.s}`}
      aria-pressed={selected}
    >
      <span className="pc-corner">
        <b>{rankLabel(card.r)}</b>
        <i>{SUIT_GLYPH[card.s]}</i>
      </span>
      <span className="pc-center">{SUIT_GLYPH[card.s]}</span>
      <span className="pc-corner bottom">
        <b>{rankLabel(card.r)}</b>
        <i>{SUIT_GLYPH[card.s]}</i>
      </span>
    </button>
  );
}

export function UnoFace({
  card,
  onClick,
  selected,
  disabled,
  small,
  dim,
}: {
  card: UnoCard;
  onClick?: () => void;
  selected?: boolean;
  disabled?: boolean;
  small?: boolean;
  dim?: boolean;
}) {
  const value = unoLabel(card);
  return (
    <button
      type="button"
      className={`uno-card uc-${card.c} ${selected ? "selected" : ""} ${small ? "small" : ""} ${dim ? "dim" : ""}`.trim()}
      onClick={onClick}
      disabled={disabled || !onClick}
      aria-label={`UNO ${value}`}
      aria-pressed={selected}
    >
      <span className="uno-corner top">{value}</span>
      <span className="uno-oval">
        <span>{value}</span>
      </span>
      <span className="uno-corner bottom">{value}</span>
    </button>
  );
}

export function unoLabel(card: UnoCard): string {
  const names: Record<string, string> = {
    skip: "⊘",
    rev: "⇄",
    d2: "+2",
    w4: "+4",
    w6: "+6",
    w10: "+10",
    wild: "WILD",
    discard: "DISCARD",
    skipall: "SKIP ALL",
  };
  return names[card.v] ?? card.v;
}

export function CardBacks({ count, small }: { count: number; small?: boolean }) {
  const shown = Math.min(count, 6);
  return (
    <div className="cardbacks" aria-label={`${count} cards face down`}>
      {Array.from({ length: shown }).map((_, index) => (
        <div key={index} className={`pcard back fan ${small ? "small" : ""}`} style={{ marginLeft: index === 0 ? 0 : -18 }}>
          <span className="pc-backmark">✦</span>
        </div>
      ))}
      {count > shown ? <span className="cardcount">+{count - shown}</span> : null}
    </div>
  );
}
