import { useCallback, useEffect, useState } from "react";
import { api, type FriendsPayload } from "../lib/api";
import { Button, ErrorNote, Panel, TextInput } from "./ui";

export function FriendsPanel({ signedIn }: { signedIn: boolean }) {
  const [data, setData] = useState<FriendsPayload | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await api<FriendsPayload>("/api/friends"));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load friends.");
    }
  }, []);

  useEffect(() => {
    if (signedIn) void load();
  }, [signedIn, load]);

  const act = async (path: string, body: unknown, done: string) => {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/friends/${path}`, { body });
      setNote(done);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "That did not work.");
    } finally {
      setBusy(false);
    }
  };

  const addByName = async () => {
    const value = name.trim();
    if (!value) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ status: string }>("/api/friends/request", { body: { name: value } });
      setName("");
      setNote(result.status === "accepted" ? "You are friends now." : "Friend request sent.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the request.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel className="friendspanel">
      <div className="row-between">
        <p className="eyebrow">Friends</p>
        <span className="muted small">{data ? `${data.friends.length} added` : ""}</span>
      </div>

      <div className="friendadd">
        <TextInput
          value={name}
          onChange={(event) => setName(event.target.value.slice(0, 16))}
          placeholder="Player name"
          aria-label="Player name"
          maxLength={16}
        />
        <Button variant="primary" small onClick={addByName} disabled={busy || name.trim().length < 2}>
          {busy ? "Working…" : "Add friend"}
        </Button>
      </div>

      {error ? <ErrorNote>{error}</ErrorNote> : null}
      {note ? <p className="muted small">{note}</p> : null}

      {data && data.incoming.length > 0 ? (
        <div className="friendgroup">
          <p className="eyebrow">Requests</p>
          <ul className="friendlist">
            {data.incoming.map((entry) => (
              <li key={entry.id}>
                <span className="friendname">
                  <b>{entry.name}</b>
                  <small>{entry.label}</small>
                </span>
                <span className="friendactions">
                  <button
                    type="button"
                    className="friendchip accept"
                    disabled={busy}
                    onClick={() => void act("accept", { userId: entry.id }, `You and ${entry.name} are friends.`)}
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    className="friendchip"
                    disabled={busy}
                    onClick={() => void act("remove", { userId: entry.id }, "Request declined.")}
                  >
                    Decline
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {data && data.outgoing.length > 0 ? (
        <div className="friendgroup">
          <p className="eyebrow">Waiting on</p>
          <ul className="friendlist">
            {data.outgoing.map((entry) => (
              <li key={entry.id}>
                <span className="friendname">
                  <b>{entry.name}</b>
                  <small>request sent</small>
                </span>
                <button
                  type="button"
                  className="friendchip"
                  disabled={busy}
                  onClick={() => void act("remove", { userId: entry.id }, "Request cancelled.")}
                >
                  Cancel
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="friendgroup">
        <p className="eyebrow">Your friends</p>
        {!data ? (
          <p className="muted small">Loading…</p>
        ) : data.friends.length === 0 ? (
          <p className="muted small">No friends yet. Add a player by name, or sit at a room and tap Add friend.</p>
        ) : (
          <ul className="friendlist">
            {data.friends.map((entry) => (
              <li key={entry.id}>
                <span className="friendname">
                  <b>{entry.name}</b>
                  <small>
                    {entry.label} · {entry.rating}
                  </small>
                </span>
                <button
                  type="button"
                  className="friendchip"
                  disabled={busy}
                  onClick={() => void act("remove", { userId: entry.id }, `${entry.name} removed.`)}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  );
}
