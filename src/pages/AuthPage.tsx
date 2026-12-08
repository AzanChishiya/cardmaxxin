import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Button, ErrorNote, Panel, TextInput } from "../components/ui";
import { api, type MePayload } from "../lib/api";
import { storedName, useSession } from "../lib/session";

export default function AuthPage() {
  const [params] = useSearchParams();
  const initialMode = params.get("mode") === "signup" ? "signup" : "login";
  const [mode, setMode] = useState<"login" | "signup">(initialMode);
  const [name, setName] = useState(() => storedName());
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { profile, apply } = useSession();
  const navigate = useNavigate();

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const payload = await api<MePayload>(mode === "signup" ? "/api/auth/signup" : "/api/auth/login", {
        body: { name: name.trim(), password },
      });
      apply(payload);
      navigate("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "That did not work.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page authpage">
      <div className="auth-wrap">
        <div className="auth-intro">
          <p className="eyebrow">CardMaxxin</p>
          <h1 className="display small-display">
            {mode === "signup" ? "Take a seat." : "Welcome back."}
          </h1>
          <p className="lede">
            {mode === "signup"
              ? "One name, one password. If you already have a guest seat, your rating and stats carry straight over."
              : "Sign in with the name and password you registered. Your ladder, deck and record load with it."}
          </p>
          <ul className="notes">
            <li>
              <b>Cookie identity</b>
              <span>Your name and progress are mirrored to a cookie on this device and saved on the server.</span>
            </li>
            <li>
              <b>No email needed</b>
              <span>Name plus password is the whole account. Nothing to verify, nothing to leak.</span>
            </li>
            <li>
              <b>Hashed, never stored raw</b>
              <span>Passwords go through PBKDF2-SHA256 with a per-seat salt before they touch the database.</span>
            </li>
          </ul>
        </div>

        <Panel className="auth-card">
          <div className="tabs" role="tablist" aria-label="Account mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              className={mode === "login" ? "active" : ""}
              onClick={() => setMode("login")}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signup"}
              className={mode === "signup" ? "active" : ""}
              onClick={() => setMode("signup")}
            >
              Create account
            </button>
          </div>

          {profile?.user.isGuest && mode === "signup" ? (
            <p className="banner gold small">
              Guest seat detected — signing up keeps {profile.user.rating} rating and all stats.
            </p>
          ) : null}

          <form
            className="stack"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <div className="field">
              <label className="label" htmlFor="name">
                Name
              </label>
              <TextInput
                id="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoComplete="username"
                maxLength={16}
                placeholder="Your table name"
                required
              />
              <p className="hint">3–16 characters. Letters, numbers, spaces and _ . ' -</p>
            </div>
            <div className="field">
              <label className="label" htmlFor="password">
                Password
              </label>
              <TextInput
                id="password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                minLength={8}
                maxLength={128}
                placeholder="At least 8 characters"
                required
              />
            </div>

            {error ? <ErrorNote>{error}</ErrorNote> : null}

            <Button variant="primary" type="submit" disabled={busy || name.trim().length < 3 || password.length < 8}>
              {busy ? "Opening the table…" : mode === "signup" ? "Create account" : "Sign in"}
            </Button>
          </form>

          <p className="muted small">
            {mode === "signup" ? (
              <>
                Already registered?{" "}
                <button type="button" className="linklike" onClick={() => setMode("login")}>
                  Sign in
                </button>
              </>
            ) : (
              <>
                New here?{" "}
                <button type="button" className="linklike" onClick={() => setMode("signup")}>
                  Create an account
                </button>
              </>
            )}
          </p>
          <p className="muted small">
            <Link to="/">Back to the floor</Link>
          </p>
        </Panel>
      </div>
    </div>
  );
}
