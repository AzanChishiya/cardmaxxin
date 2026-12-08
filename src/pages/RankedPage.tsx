import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button, Panel, Segmented, Tag } from "../components/ui";
import { CATALOG } from "../games/catalog";
import { DIFFICULTY_LABEL, type GameId } from "../games/types";
import { api, type LeaderboardEntry, type MatchSnapshot } from "../lib/api";
import { BAND_LABEL, botDifficultyFor, rankFromRating, TIERS } from "../lib/elo";
import { useSession } from "../lib/session";

export default function RankedPage() {
  const { profile, loading } = useSession();
  const navigate = useNavigate();
  const rank = profile?.user.rank ?? rankFromRating(0);
  const [gameId, setGameId] = useState<GameId>("uno");
  const [seats, setSeats] = useState(5);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);

  useEffect(() => {
    api<{ entries: LeaderboardEntry[] }>("/api/leaderboard")
      .then((payload) => setLeaderboard(payload.entries))
      .catch(() => setLeaderboard([]));
  }, []);

  const meta = CATALOG.find((game) => game.id === gameId) ?? CATALOG[0];
  const difficulty = botDifficultyFor(rank.rating);

  const enter = async () => {
    setBusy(true);
    setError(null);
    try {
      const snapshot = await api<MatchSnapshot>("/api/matches", {
        body: { gameId, seats, variant: meta.variants[0].id },
      });
      navigate(`/match/${snapshot.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open a ranked table.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page rankedpage">
      <header className="playhead">
        <div>
          <p className="eyebrow">Ranked · server kept</p>
          <h1 className="display small-display">The ladder</h1>
          <p className="lede">
            Bots adapt to your rating. Win and climb from Iron to Immortal; every result is settled by the server, not
            the browser.
          </p>
        </div>
        <div className="playhead-tags">
          <Tag tone="gold">{BAND_LABEL[rank.band]}</Tag>
          <Tag tone="neutral">{DIFFICULTY_LABEL[difficulty]} house bots</Tag>
        </div>
      </header>

      {error ? <p className="error">{error}</p> : null}

      <div className="ranked-grid">
        <Panel className="rankcard">
          <div className="rankcard-top">
            <div>
              <p className="eyebrow">Your rank</p>
              <p className="bigrank">{loading ? "—" : rank.label}</p>
              <p className="muted">
                {profile ? `${profile.user.wins}W · ${profile.user.losses}L · ${profile.user.played} played` : "Play to place"}
              </p>
            </div>
            <div className="ratingball">
              <b>{loading ? "—" : rank.rating}</b>
              <span>rating</span>
            </div>
          </div>
          <div className="progress" aria-label="Progress to the next division">
            <span style={{ width: `${Math.round(rank.progress * 100)}%` }} />
          </div>
          <div className="rankmeta">
            <span>{rank.divisionFloor}</span>
            <span>
              {rank.division === 3 && rank.tierIndex === TIERS.length - 1
                ? "Peak"
                : `${rank.divisionCeiling} → next division`}
            </span>
          </div>
          {profile?.user.isGuest ? (
            <p className="muted small">
              You are on a guest seat. <Link to="/login?mode=signup">Create an account</Link> to keep this rating across
              devices.
            </p>
          ) : null}
        </Panel>

        <Panel className="rankqueue">
          <p className="eyebrow">Enter a match</p>
          <div className="gamepick">
            {CATALOG.map((game) => (
              <button
                key={game.id}
                type="button"
                className={`pick ${gameId === game.id ? "active" : ""}`}
                onClick={() => setGameId(game.id)}
                aria-pressed={gameId === game.id}
              >
                <b>{game.name}</b>
                <small>{game.variants[0].name}</small>
              </button>
            ))}
          </div>
          <Segmented
            label="Table size"
            value={seats}
            onChange={setSeats}
            options={[2, 3, 4, 5, 6, 7].map((value) => ({ value, label: `${value} seats` }))}
          />
          <p className="muted small">
            {seats - 1} {DIFFICULTY_LABEL[difficulty].toLowerCase()} bots will sit with you at a {seats}-seat {meta.name}{" "}
            table.
          </p>
          <Button variant="primary" onClick={enter} disabled={busy || !profile}>
            {busy ? "Opening table…" : "Enter ranked"}
          </Button>
          {!profile ? <p className="muted small">Take a name on the home page first.</p> : null}
        </Panel>

        <Panel className="tierpanel">
          <p className="eyebrow">Tiers</p>
          <ul className="tierlist">
            {TIERS.map((tier, index) => (
              <li
                key={tier}
                className={`${index === rank.tierIndex ? "active" : ""} ${index < rank.tierIndex ? "passed" : ""}`.trim()}
              >
                <span className="tiername">{tier}</span>
                <span className="tierdivs">
                  {[1, 2, 3].map((division) => (
                    <i key={division} className={index === rank.tierIndex && division === rank.division ? "on" : ""}>
                      {division}
                    </i>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel className="leadpanel">
          <div className="row-between">
            <p className="eyebrow">Top rated</p>
            <Tag tone="neutral">Global</Tag>
          </div>
          {leaderboard.length === 0 ? (
            <p className="muted small">No ranked accounts on the board yet. Be the first.</p>
          ) : (
            <ol className="boardlist">
              {leaderboard.map((entry) => (
                <li key={`${entry.position}-${entry.name}`}>
                  <span className="place">{entry.position}</span>
                  <span className="playername">{entry.name}</span>
                  <span className="tiername small">{entry.label}</span>
                  <b>{entry.rating}</b>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>
    </div>
  );
}
