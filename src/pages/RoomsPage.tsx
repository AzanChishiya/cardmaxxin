import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button, Panel, TextInput } from "../components/ui";
import { CATALOG } from "../games/catalog";
import { DIFFICULTIES, DIFFICULTY_LABEL, type Difficulty, type GameId } from "../games/types";
import { api, type MatchSnapshot } from "../lib/api";

export default function RoomsPage() {
  const navigate = useNavigate();
  const params = useParams();
  const [mode, setMode] = useState<"create" | "join">(params.code ? "join" : "create");
  const [code, setCode] = useState((params.code ?? "").toUpperCase());
  const [gameId, setGameId] = useState<GameId>("teenpatti");
  const [variant, setVariant] = useState<string>("classic");
  const [seats, setSeats] = useState(5);
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const meta = CATALOG.find((game) => game.id === gameId) ?? CATALOG[0];

  const createRoom = async () => {
    setBusy(true);
    setError(null);
    try {
      const snapshot = await api<MatchSnapshot>("/api/rooms", {
        body: { gameId, seats, variant, difficulty },
      });
      navigate(`/rooms/${snapshot.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open the room.");
      setBusy(false);
    }
  };

  const joinRoom = async () => {
    setBusy(true);
    setError(null);
    try {
      const snapshot = await api<MatchSnapshot>("/api/rooms/join", { body: { code: code.trim().toUpperCase() } });
      navigate(`/rooms/${snapshot.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join that room.");
      setBusy(false);
    }
  };

  return (
    <div className="page roomspage">
      <header className="playhead">
        <div>
          <p className="eyebrow">Private rooms</p>
          <h1 className="display small-display">Party codes</h1>
          <p className="lede">
            Host picks the game and the table size, then shares a six-character code. Everyone lands at the same
            server-kept table.
          </p>
        </div>
        <div className="playhead-tags">
          <span className="tag neutral">2–7 seats</span>
          <span className="tag gold">Friends + bots</span>
        </div>
      </header>

      {error ? <p className="error">{error}</p> : null}

      <div className="roomtabs">
        <button type="button" className={mode === "create" ? "active" : ""} onClick={() => setMode("create")}>
          Host a room
        </button>
        <button type="button" className={mode === "join" ? "active" : ""} onClick={() => setMode("join")}>
          Join with code
        </button>
      </div>

      {mode === "create" ? (
        <div className="setup-grid">
          <Panel className="setup">
            <p className="eyebrow">Game</p>
            <div className="gamepick">
              {CATALOG.map((game) => (
                <button
                  key={game.id}
                  type="button"
                  className={`pick ${gameId === game.id ? "active" : ""}`}
                  onClick={() => { setGameId(game.id); setVariant(game.variants[0].id); }}
                  aria-pressed={gameId === game.id}
                >
                  <b>{game.name}</b>
                  <small>{game.variants[0].name}</small>
                </button>
              ))}
            </div>

            {meta.variants.length > 1 ? (
              <>
                <p className="eyebrow">Variant</p>
                <div className="gamepick">
                  {meta.variants.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      className={`pick ${variant === v.id ? "active" : ""}`}
                      onClick={() => setVariant(v.id)}
                      aria-pressed={variant === v.id}
                    >
                      <b>{v.name}</b>
                      <small>{v.note}</small>
                    </button>
                  ))}
                </div>
              </>
            ) : null}

            <p className="eyebrow">Table size</p>
            <div className="segmented" role="group" aria-label="Table size">
              {[2, 3, 4, 5, 6, 7].map((value) => (
                <button
                  key={value}
                  type="button"
                  className={seats === value ? "active" : ""}
                  onClick={() => setSeats(value)}
                  aria-pressed={seats === value}
                >
                  {value} seats
                </button>
              ))}
            </div>
            <p className="hint">Open seats are filled with bots when you start.</p>

            <p className="eyebrow">Bot difficulty</p>
            <div className="segmented" role="group" aria-label="Bot difficulty">
              {DIFFICULTIES.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={difficulty === option ? "active" : ""}
                  onClick={() => setDifficulty(option)}
                  aria-pressed={difficulty === option}
                >
                  {DIFFICULTY_LABEL[option]}
                </button>
              ))}
            </div>

            <Button variant="primary" onClick={createRoom} disabled={busy}>
              {busy ? "Opening…" : "Create room & get code"}
            </Button>
          </Panel>

          <Panel className="setup-side">
            <p className="eyebrow">How it works</p>
            <h2>Three steps to a full table</h2>
            <ol className="steps">
              <li>
                <b>Host</b>
                <span>Choose the game, seats and bot difficulty. The server opens a room and mints the code.</span>
              </li>
              <li>
                <b>Share</b>
                <span>Send the six-character code. Friends open Rooms → Join with code on any device.</span>
              </li>
              <li>
                <b>Deal</b>
                <span>Start when everyone is seated. Empty chairs become bots so the table is always full.</span>
              </li>
            </ol>
          </Panel>
        </div>
      ) : (
        <Panel className="joinbox">
          <p className="eyebrow">Party code</p>
          <TextInput
            className="codeinput"
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase().slice(0, 8))}
            placeholder="ABC123"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            aria-label="Party code"
            maxLength={8}
          />
          <Button variant="primary" onClick={joinRoom} disabled={busy || code.trim().length < 4}>
            {busy ? "Joining…" : "Join the table"}
          </Button>
          <p className="muted small">Codes are six characters and expire when the host closes the room.</p>
        </Panel>
      )}
    </div>
  );
}
