import { useCallback, useEffect, useRef, useState } from "react";
import { api, type ChatMessage, type ChatPayload } from "../lib/api";
import { useSession } from "../lib/session";
import { Button } from "./ui";

const CHAT_POLL = 2200;

export function RoomChat({ matchId }: { matchId: string }) {
  const { profile } = useSession();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const after = useRef(0);
  const logRef = useRef<HTMLDivElement | null>(null);

  const merge = useCallback((incoming: ChatMessage[]) => {
    if (incoming.length === 0) return;
    setMessages((prev) => {
      const seen = new Set(prev.map((m) => m.id));
      const next = prev.slice();
      for (const msg of incoming) {
        if (!seen.has(msg.id)) {
          seen.add(msg.id);
          next.push(msg);
        }
      }
      next.sort((a, b) => a.at - b.at);
      const highest = next.reduce((max, m) => (m.at > max ? m.at : max), 0);
      if (highest > after.current) after.current = highest;
      return next.slice(-120);
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    let timer = 0;
    setMessages([]);
    after.current = 0;

    const loop = async () => {
      try {
        const payload = await api<ChatPayload>(`/api/matches/${matchId}/chat?after=${after.current}`);
        if (cancelled) return;
        merge(payload.messages);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Chat is quiet right now.");
      }
      if (!cancelled) timer = window.setTimeout(loop, CHAT_POLL);
    };

    void loop();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId]);

  useEffect(() => {
    const node = logRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages.length]);

  const send = async () => {
    const value = text.trim();
    if (!value || busy) return;
    setBusy(true);
    try {
      const payload = await api<{ message: ChatMessage }>(`/api/matches/${matchId}/chat`, {
        body: { text: value },
      });
      setText("");
      merge([payload.message]);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send that.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel chatpanel">
      <div className="row-between">
        <p className="eyebrow">Table chat</p>
        <span className="muted small">{messages.length ? `${messages.length} notes` : "Say hello"}</span>
      </div>
      <div className="chatlog" ref={logRef} aria-live="polite">
        {messages.length === 0 ? (
          <p className="muted small">No messages yet. This chat is only for players at this table.</p>
        ) : (
          messages.map((msg) => {
            const mine = msg.userId === profile?.user.id;
            return (
              <div key={msg.id} className={`chatmsg${mine ? " you" : ""}`}>
                <span className="chatname">{mine ? "You" : msg.name}</span>
                <span className="chattext">{msg.text}</span>
              </div>
            );
          })
        )}
      </div>
      {error ? <p className="error small">{error}</p> : null}
      <form
        className="chatform"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <input
          className="chatinput"
          value={text}
          onChange={(event) => setText(event.target.value.slice(0, 240))}
          placeholder="Message the table"
          maxLength={240}
          aria-label="Message the table"
        />
        <Button variant="primary" small type="submit" disabled={busy || text.trim().length === 0}>
          {busy ? "Sending…" : "Send"}
        </Button>
      </form>
    </section>
  );
}
