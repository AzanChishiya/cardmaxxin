import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useSession } from "../lib/session";
import { Button, ErrorNote, TextInput } from "./ui";

export function NameGate() {
  const { profile, loading, dismissed, dismiss, createGuest } = useSession();
  const location = useLocation();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (loading || profile || dismissed || location.pathname.startsWith("/login")) return null;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await createGuest(name.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not take that name.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label="Choose your name">
      <div className="modal-card narrow">
        <p className="eyebrow">First visit</p>
        <h2 className="modal-title">What should the table call you?</h2>
        <p className="muted">
          Your name and progress are stored in a cookie on this device and saved on the server. Add a password later
          to carry the same rating anywhere.
        </p>
        <form
          className="stack"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <TextInput
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Azan"
            autoComplete="nickname"
            maxLength={16}
            aria-label="Your name"
            autoFocus
          />
          {error ? <ErrorNote>{error}</ErrorNote> : null}
          <div className="actionrow">
            <Button variant="primary" type="submit" disabled={busy || name.trim().length < 3}>
              Take a seat
            </Button>
            <Button variant="quiet" onClick={dismiss} disabled={busy}>
              Just browsing
            </Button>
          </div>
        </form>
        <p className="muted small">
          Already have an account? <Link to="/login">Sign in</Link>.
        </p>
      </div>
    </div>
  );
}
