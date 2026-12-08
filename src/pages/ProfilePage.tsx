import { useState } from "react";
import { Link } from "react-router-dom";
import { FriendsPanel } from "../components/FriendsPanel";
import { Button, ErrorNote, Panel, TextInput } from "../components/ui";
import { CATALOG, DECK_THEMES, type DeckTheme } from "../games/catalog";
import { BAND_LABEL, TIERS } from "../lib/elo";
import { api, type MePayload } from "../lib/api";
import { useSession } from "../lib/session";

export default function ProfilePage() {
  const { profile, loading, deck, setDeck, apply, signOut } = useSession();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (loading) {
    return (
      <div className="page">
        <p className="muted">Opening your seat…</p>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="page">
        <Panel className="empty">
          <p className="eyebrow">No seat yet</p>
          <h1>Take a name to keep a rating.</h1>
          <p className="muted">Guest seats store progress in a cookie. Accounts keep it on any device.</p>
          <div className="actionrow">
            <Link className="btn primary" to="/login?mode=signup">
              Create an account
            </Link>
            <Link className="btn ghost" to="/login">
              Sign in
            </Link>
          </div>
        </Panel>
      </div>
    );
  }

  const rank = profile.user.rank;
  const rename = async () => {
    setBusy(true);
    setError(null);
    try {
      const payload = await api<MePayload>("/api/me/name", { body: { name } });
      apply(payload);
      setName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not rename.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page profilepage">
      <header className="playhead">
        <div>
          <p className="eyebrow">{profile.user.isGuest ? "Guest seat" : "Account"}</p>
          <h1 className="display small-display">{profile.user.name}</h1>
          <p className="lede">
            {rank.label} · {rank.rating} rating · {BAND_LABEL[rank.band]}
          </p>
        </div>
        <div className="playhead-tags">
          <span className="tag gold">{profile.user.played} hands</span>
          <span className="tag neutral">{profile.user.wins} wins</span>
        </div>
      </header>

      <div className="profile-grid">
        <Panel className="rankcard">
          <div className="rankcard-top">
            <div>
              <p className="eyebrow">Rank</p>
              <p className="bigrank">{rank.label}</p>
              <p className="muted">
                {profile.user.streak > 0 ? `${profile.user.streak} win streak` : "No streak"} · best {profile.user.bestStreak}
              </p>
            </div>
            <div className="ratingball">
              <b>{rank.rating}</b>
              <span>rating</span>
            </div>
          </div>
          <div className="progress">
            <span style={{ width: `${Math.round(rank.progress * 100)}%` }} />
          </div>
          <div className="rankmeta">
            <span>{rank.divisionFloor}</span>
            <span>{rank.divisionCeiling}</span>
          </div>
          <ul className="tierlist compact">
            {TIERS.map((tier, index) => (
              <li key={tier} className={index === rank.tierIndex ? "active" : ""}>
                <span className="tiername">{tier}</span>
                {index < rank.tierIndex ? <span className="muted small">cleared</span> : null}
              </li>
            ))}
          </ul>
        </Panel>

        <Panel className="gamestats">
          <div className="row-between">
            <p className="eyebrow">By game</p>
            <span className="muted small">Ranked only</span>
          </div>
          {profile.progress.length === 0 ? (
            <p className="muted">No ranked hands yet. Run the ladder to build a record.</p>
          ) : (
            <table className="stat-table">
              <thead>
                <tr>
                  <th>Game</th>
                  <th>Played</th>
                  <th>Wins</th>
                  <th>Best</th>
                </tr>
              </thead>
              <tbody>
                {profile.progress.map((row) => (
                  <tr key={row.gameId}>
                    <td>{CATALOG.find((game) => game.id === row.gameId)?.name ?? row.gameId}</td>
                    <td>{row.played}</td>
                    <td>{row.wins}</td>
                    <td>{row.bestFinish > 0 ? `#${row.bestFinish}` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>

        <Panel className="deckpanel">
          <p className="eyebrow">Deck variant</p>
          <h2>Card stock</h2>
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
          <p className="muted small">Deck variants change card stock, suits and chip contrast everywhere.</p>
        </Panel>

        <FriendsPanel signedIn />

        <Panel className="accountpanel">
          <p className="eyebrow">Account</p>
          {profile.user.isGuest ? (
            <>
              <h2>Keep this progress</h2>
              <p className="muted small">
                Add a password to turn this guest seat into an account. Your rating, streak and stats stay exactly as
                they are.
              </p>
              <Link className="btn primary" to="/login?mode=signup">
                Add a password
              </Link>
              <div className="divider" />
              <label className="label" htmlFor="rename">
                Rename guest seat
              </label>
              <TextInput
                id="rename"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="New name"
                maxLength={16}
              />
              {error ? <ErrorNote>{error}</ErrorNote> : null}
              <Button variant="ghost" small onClick={rename} disabled={busy || name.trim().length < 3}>
                Save name
              </Button>
            </>
          ) : (
            <>
              <h2>Signed in</h2>
              <p className="muted small">
                Your rating, deck and per-game record are stored on the server and mirrored to this device's cookie.
              </p>
              <Button variant="ghost" small onClick={() => void signOut()}>
                Sign out
              </Button>
            </>
          )}
        </Panel>
      </div>
    </div>
  );
}
