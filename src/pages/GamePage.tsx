import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { Button, ErrorNote, Segmented, Tag } from "../components/ui";
import { CATALOG, DECK_THEMES, gameMeta, type DeckTheme } from "../games/catalog";
import { DIFFICULTIES, DIFFICULTY_LABEL, DIFFICULTY_NOTE, type Difficulty, type GameId } from "../games/types";
import { api, type MatchSnapshot } from "../lib/api";
import { useSession } from "../lib/session";

export default function GamePage() {
  const { gameId } = useParams();
  const navigate = useNavigate();
  const meta = CATALOG.find((game) => game.id === gameId);
  const { deck, setDeck, profile, summon } = useSession();
  const [seats, setSeats] = useState(5);
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");
  const [variant, setVariant] = useState(meta?.variants[0].id ?? "classic");
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!meta) return;
    setVariant(meta.variants[0].id);
    setError(null);
  }, [meta]);

  if (!meta) return <Navigate to="/" replace />;
  const game = gameMeta(meta.id as GameId);

  const deal = async () => {
    if (!profile) {
      summon();
      return;
    }
    setStarting(true);
    setError(null);
    try {
      const snapshot = await api<MatchSnapshot>("/api/matches", {
        body: { gameId: meta.id, seats, variant, difficulty, mode: "casual" },
      });
      navigate(`/match/${snapshot.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The table could not be dealt.");
      setStarting(false);
    }
  };

  return (
    <div className="page playpage">
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link to="/">Floor</Link>
        <span>/</span>
        <span>{meta.name}</span>
      </nav>

      <header className="playhead">
        <div>
          <p className="eyebrow">{meta.players} · house table</p>
          <h1 className="display small-display">{meta.name}</h1>
          <p className="lede">{meta.blurb}</p>
        </div>
        <div className="playhead-tags">
          <Tag tone="gold">{meta.tagline}</Tag>
          <Tag tone="neutral">Casual · no rating</Tag>
        </div>
      </header>

      <div className="setup-grid">
        <section className="panel setup">
          <div className="setup-block">
            <p className="eyebrow">Seats</p>
            <Segmented
              label="Table size"
              value={seats}
              onChange={setSeats}
              options={[2, 3, 4, 5, 6, 7].map((value) => ({ value, label: `${value} seats` }))}
            />
            <p className="hint">
              You plus {seats - 1} bots. The table never seats more than seven.
            </p>
          </div>

          <div className="setup-block">
            <p className="eyebrow">Bot difficulty</p>
            <div className="optiongrid">
              {DIFFICULTIES.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`option ${difficulty === option ? "active" : ""}`}
                  onClick={() => setDifficulty(option)}
                  aria-pressed={difficulty === option}
                >
                  <b>{DIFFICULTY_LABEL[option]}</b>
                  <small>{DIFFICULTY_NOTE[option]}</small>
                </button>
              ))}
            </div>
          </div>

          {meta.variants.length > 1 ? (
            <div className="setup-block">
              <p className="eyebrow">Variant</p>
              <div className="optiongrid two">
                {meta.variants.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    className={`option ${variant === option.id ? "active" : ""}`}
                    onClick={() => setVariant(option.id)}
                    aria-pressed={variant === option.id}
                  >
                    <b>{option.name}</b>
                    <small>{option.note}</small>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="setup-block">
            <p className="eyebrow">Deck</p>
            <div className="decks">
              {DECK_THEMES.map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  className={`deckopt ${deck === theme.id ? "active" : ""}`}
                  onClick={() => void setDeck(theme.id as DeckTheme)}
                  aria-pressed={deck === theme.id}
                >
                  <span className={`deckswatch ds-${theme.id}`} aria-hidden />
                  <b>{theme.name}</b>
                  <small>{theme.note}</small>
                </button>
              ))}
            </div>
          </div>

          {error ? <ErrorNote>{error}</ErrorNote> : null}

          <div className="setup-actions">
            <Button variant="primary" onClick={() => void deal()} disabled={starting}>
              {starting ? "Dealing…" : "Deal the table"}
            </Button>
            <span className="muted small">
              The server deals and keeps every hand. Bots answer in about a second.
            </span>
          </div>
        </section>

        <aside className="panel setup-side">
          <p className="eyebrow">House notes</p>
          <h2>How this engine thinks</h2>
          <ul className="notes">
            {meta.variants.map((option) => (
              <li key={option.id}>
                <b>{option.name}</b>
                <span>{option.note}</span>
              </li>
            ))}
          </ul>
          <div className="divider" />
          <p className="eyebrow">Difficulty</p>
          <ul className="notes">
            {DIFFICULTIES.map((option) => (
              <li key={option}>
                <b>{DIFFICULTY_LABEL[option]}</b>
                <span>{DIFFICULTY_NOTE[option]}</span>
              </li>
            ))}
          </ul>
          <p className="muted small">
            {game.name} tables cap at seven seats so every engine keeps a fair deal.
          </p>
        </aside>
      </div>
    </div>
  );
}
