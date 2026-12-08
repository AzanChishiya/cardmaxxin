import { useState } from "react";
import { api } from "../lib/api";

type State = "idle" | "busy" | "sent" | "friends";

/** Small "Add friend" control shown next to a human player in a room lobby. */
export function AddFriendButton({ userId }: { userId: string }) {
  const [state, setState] = useState<State>("idle");

  const add = async () => {
    if (state !== "idle") return;
    setState("busy");
    try {
      const result = await api<{ ok: boolean; status: string }>("/api/friends/request", {
        body: { userId },
      });
      setState(result.status === "accepted" ? "friends" : "sent");
    } catch {
      setState("idle");
    }
  };

  const label =
    state === "sent"
      ? "Request sent"
      : state === "friends"
        ? "Friends"
        : state === "busy"
          ? "Adding…"
          : "Add friend";

  return (
    <button
      type="button"
      className="friendchip"
      onClick={add}
      disabled={state !== "idle"}
      aria-label={label}
    >
      {label}
    </button>
  );
}
