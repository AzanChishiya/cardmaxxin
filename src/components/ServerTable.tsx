import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, type MatchSnapshot } from "../lib/api";
import { useSession } from "../lib/session";
import { gameMeta } from "../games/catalog";
import type { GameAction } from "../games/types";
import { DIFFICULTY_LABEL } from "../games/types";
import { GameSurface } from "./GameSurface";
import { AddFriendButton } from "./AddFriendButton";
import { RoomChat } from "./RoomChat";
import { Button, Spinner, Tag } from "./ui";

/** Fast while bots move, slow while waiting on people, stopped once settled. */
const POLL_BOT = 380;
const POLL_YOU = 1400;
const POLL_LOBBY = 2000;
const POLL_SETTLE = 600;
const SETTLE_POLLS = 2;

function useMatchPolling(matchId: string) {
  const [snapshot, setSnapshot] = useState<MatchSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const signature = useRef("");

  const ingest = useCallback((next: MatchSnapshot) => {
    signature.current = JSON.stringify(next);
    setSnapshot(next);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let timer = 0;
    let settlePolls = 0;
    signature.current = "";

    const loop = async () => {
      try {
        const next = await api<MatchSnapshot>(`/api/matches/${matchId}`);
        if (cancelled) return;
        const key = JSON.stringify(next);
        // Only re-render when something actually changed — no flicker on idle polls.
        if (key !== signature.current) {
          signature.current = key;
          setSnapshot(next);
        }
        setError(null);
        let delay = POLL_LOBBY;
        if (next.status === "over") {
          settlePolls += 1;
          delay = settlePolls > SETTLE_POLLS ? 0 : POLL_SETTLE;
        } else if (next.status === "playing") {
          delay = next.view && next.you !== null && next.view.turn === next.you ? POLL_YOU : POLL_BOT;
        }
        if (delay === 0) return;
        timer = window.setTimeout(loop, delay);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "The table did not answer.");
        timer = window.setTimeout(loop, 2500);
      }
    };

    void loop();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId]);

  return { snapshot, ingest, error, setError };
}

export function ServerTable({ matchId }: { matchId: string }) {
  const { profile } = useSession();
  const navigate = useNavigate();
  const { snapshot, ingest, error, setError } = useMatchPolling(matchId);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const meta = snapshot ? gameMeta(snapshot.gameId) : null;
  const names = useMemo(() => snapshot?.players.map((player) => player.name) ?? [], [snapshot]);

  const act = useCallback(
    async (action: GameAction) => {
      setBusy(true);
      try {
        const next = await api<MatchSnapshot>(`/api/matches/${matchId}/action`, { body: { action } });
        ingest(next);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : "That move was refused.");
      } finally {
        setBusy(false);
      }
    },
    [ingest, matchId, setError],
  );

  const start = async () => {
    setBusy(true);
    try {
      ingest(await api<MatchSnapshot>(`/api/rooms/${matchId}/start`, { body: {} }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start.");
    } finally {
      setBusy(false);
    }
  };

  const leave = async () => {
    setBusy(true);
    try {
      await api(`/api/rooms/${matchId}/leave`, { body: {} });
      navigate("/rooms");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not leave.");
      setBusy(false);
    }
  };

  const rematch = async () => {
    setBusy(true);
    try {
      const next = await api<MatchSnapshot>(`/api/matches/${matchId}/rematch`, { body: {} });
      navigate(`/match/${next.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not deal another hand.");
      setBusy(false);
    }
  };

  const copyCode = async () => {
    if (!snapshot?.code) return;
    try {
      await navigator.clipboard.writeText(snapshot.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setError("Copy the code manually: " + snapshot.code);
    }
  };

  if (!snapshot) {
    return (
      <div className="tablepage">
        {error ? <p className="error">{error}</p> : <Spinner label="Opening the table" />}
      </div>
    );
  }

  if (snapshot.status === "lobby") {
    return (
      <div className="tablepage">
        <div className="tablebar">
          <div className="tablebar-left">
            <span className="eyebrow">Private room</span>
            <h1 className="tabletitle">{meta?.name} lobby</h1>
            <div className="tablebar-tags">
              <Tag tone="neutral">{snapshot.seats} seats</Tag>
              <Tag tone="gold">{DIFFICULTY_LABEL[snapshot.difficulty]} bots</Tag>
              <Tag tone="green">{snapshot.players.length} seated</Tag>
            </div>
          </div>
          <div className="tablebar-actions">
            <Button variant="quiet" small onClick={leave} disabled={busy}>
              {snapshot.isOwner ? "Close room" : "Leave room"}
            </Button>
          </div>
        </div>

        {error ? <p className="error">{error}</p> : null}

        <div className="lobby-grid">
          <section className="panel lobby-code">
            <p className="eyebrow">Party code</p>
            <button type="button" className="code" onClick={copyCode} aria-label="Copy party code">
              {snapshot.code}
            </button>
            <p className="muted small">
              {copied ? "Copied." : "Tap the code to copy. Friends join from Rooms → Join with code."}
            </p>
            <p className="muted small">
              Empty seats are filled with {DIFFICULTY_LABEL[snapshot.difficulty].toLowerCase()} bots when the host starts.
            </p>
          </section>

          <section className="panel lobby-seats">
            <div className="row-between">
              <h2>At the table</h2>
              <Tag tone="neutral">
                {snapshot.players.length}/{snapshot.seats}
              </Tag>
            </div>
            <ul className="playerlist">
              {Array.from({ length: snapshot.seats }).map((_, seat) => {
                const player = snapshot.players.find((entry) => entry.seat === seat);
                return (
                  <li key={seat} className={player ? "filled" : ""}>
                    <span className="seatindex">{seat + 1}</span>
                    <span className="playername">
                      {player ? player.name : "Open seat"}
                      {player?.userId === profile?.user.id ? " (you)" : ""}
                    </span>
                    <span className="muted small">{player ? (seat === 0 ? "host" : "ready") : "waiting"}</span>
                    {player && !player.bot && player.userId && player.userId !== profile?.user.id ? (
                      <AddFriendButton userId={player.userId} />
                    ) : null}
                  </li>
                );
              })}
            </ul>
            {snapshot.isOwner ? (
              <Button variant="primary" onClick={start} disabled={busy}>
                Start the hand
              </Button>
            ) : (
              <p className="muted">Waiting for the host to deal…</p>
            )}
          </section>

          <RoomChat matchId={matchId} />
        </div>
      </div>
    );
  }

  if (!snapshot.view) {
    return (
      <div className="tablepage">
        <p className="muted">Dealing…</p>
      </div>
    );
  }

  const view = snapshot.view;
  const yourPlace = view.standings.indexOf(snapshot.you ?? 0) + 1;
  const tableKind = snapshot.ranked ? "Ranked match" : snapshot.code ? "Party table" : "Casual table";

  return (
    <div className="tablepage">
      <div className="tablebar">
        <div className="tablebar-left">
          <span className="eyebrow">
            {tableKind}
            {snapshot.code ? ` · ${snapshot.code}` : ""}
          </span>
          <h1 className="tabletitle">
            {meta?.name}{" "}
            <span className="muted">
              · {meta?.variants.find((variant) => variant.id === snapshot.variant)?.name ?? "Classic"}
            </span>
          </h1>
          <div className="tablebar-tags">
            <Tag tone="neutral">{snapshot.seats} seats</Tag>
            <Tag tone="gold">{DIFFICULTY_LABEL[snapshot.difficulty]} bots</Tag>
            <Tag tone="green">{snapshot.ranked ? "Ranked" : snapshot.code ? "Private" : "Casual"}</Tag>
          </div>
        </div>
        <div className="tablebar-actions">
          <Button variant="quiet" small onClick={() => navigate("/")}>
            Home
          </Button>
          <Button variant="ghost" small onClick={() => navigate(snapshot.code ? "/rooms" : `/play/${snapshot.gameId}`)}>
            {snapshot.code ? "Rooms" : "Change table"}
          </Button>
        </div>
      </div>

      {error ? <p className="error">{error}</p> : null}

      <GameSurface view={view} names={names} busy={busy} onAction={act} />

      <div className="table-chat">
        <RoomChat matchId={matchId} />
      </div>

      {view.over ? (
        <div className="panel results">
          <div>
            <p className="eyebrow">Hand complete</p>
            <h2>
              {yourPlace === 1 ? "You take it." : `${names[view.standings[0]] ?? "The house"} takes it.`}
            </h2>
            <p className="muted">
              {snapshot.ranked
                ? "Rating is settled on the server."
                : snapshot.code
                  ? "Private table — no rating change."
                  : "Casual table — no rating change."}
            </p>
          </div>
          <div className="result-actions">
            {snapshot.code ? (
              <Button variant="primary" onClick={() => navigate("/rooms")}>
                Back to rooms
              </Button>
            ) : (
              <Button variant="primary" onClick={rematch} disabled={busy}>
                {busy ? "Dealing…" : "Deal again"}
              </Button>
            )}
            <Button variant="ghost" onClick={() => navigate(snapshot.ranked ? "/ranked" : `/play/${snapshot.gameId}`)}>
              {snapshot.ranked ? "Ranked" : "Change table"}
            </Button>
          </div>
          <ol className="standings">
            {view.standings.map((seat, index) => (
              <li key={seat} className={seat === snapshot.you ? "you" : ""}>
                <span className="place">{index + 1}</span>
                <span>{names[seat] ?? `Seat ${seat + 1}`}</span>
              </li>
            ))}
          </ol>
          {snapshot.rating ? (
            <p className="ratingline">
              {snapshot.rating.delta >= 0 ? "+" : ""}
              {snapshot.rating.delta} rating · now <b>{snapshot.rating.label}</b> ({snapshot.rating.after})
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
