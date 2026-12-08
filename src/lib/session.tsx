import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { DECK_THEMES, isDeckTheme, type DeckTheme } from "../games/catalog";
import { api, ApiError, type MePayload } from "./api";

const DECK_KEY = "cmx.deck";
const NAME_KEY = "cmx.name";
const DISMISS_KEY = "cmx.browsing";

function readStoredDeck(): DeckTheme {
  try {
    const stored = localStorage.getItem(DECK_KEY);
    if (stored && isDeckTheme(stored)) return stored;
  } catch {
    /* storage can be blocked */
  }
  return "ivory";
}

function applyDeck(deck: DeckTheme): void {
  if (typeof document !== "undefined") document.documentElement.dataset.deck = deck;
}

function storeName(name: string): void {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    /* ignore */
  }
}

export function storedName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

interface SessionValue {
  profile: MePayload | null;
  loading: boolean;
  deck: DeckTheme;
  error: string | null;
  refresh: () => Promise<void>;
  apply: (payload: MePayload) => void;
  createGuest: (name: string) => Promise<MePayload>;
  setDeck: (deck: DeckTheme) => Promise<void>;
  signOut: () => Promise<void>;
  dismissed: boolean;
  dismiss: () => void;
  summon: () => void;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<MePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [deck, setDeckState] = useState<DeckTheme>(() => readStoredDeck());
  const [error, setError] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    applyDeck(deck);
  }, [deck]);

  const apply = useCallback((payload: MePayload) => {
    setProfile(payload);
    storeName(payload.user.name);
    if (isDeckTheme(payload.user.deck)) {
      setDeckState(payload.user.deck);
      try {
        localStorage.setItem(DECK_KEY, payload.user.deck);
      } catch {
        /* ignore */
      }
    }
  }, []);

  const refresh = useCallback(async () => {
    try {
      const payload = await api<MePayload>("/api/me");
      apply(payload);
      setError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) setProfile(null);
      else setError(err instanceof Error ? err.message : "Could not reach the table.");
    } finally {
      setLoading(false);
    }
  }, [apply]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const createGuest = useCallback(
    async (name: string) => {
      const payload = await api<MePayload>("/api/session/guest", { body: { name } });
      apply(payload);
      setDismissed(false);
      try {
        localStorage.removeItem(DISMISS_KEY);
      } catch {
        /* ignore */
      }
      return payload;
    },
    [apply],
  );

  const setDeck = useCallback(
    async (next: DeckTheme) => {
      setDeckState(next);
      applyDeck(next);
      try {
        localStorage.setItem(DECK_KEY, next);
      } catch {
        /* ignore */
      }
      if (profile) {
        try {
          await api("/api/me/settings", { body: { deck: next } });
        } catch {
          /* keep the local choice */
        }
      }
    },
    [profile],
  );

  const signOut = useCallback(async () => {
    try {
      await api("/api/auth/logout", { body: {} });
    } catch {
      /* clearing locally is enough */
    }
    setProfile(null);
    try {
      localStorage.removeItem(NAME_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  const dismiss = useCallback(() => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* ignore */
    }
  }, []);

  const summon = useCallback(() => {
    setDismissed(false);
    try {
      localStorage.removeItem(DISMISS_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  const value = useMemo<SessionValue>(
    () => ({
      profile,
      loading,
      deck,
      error,
      refresh,
      apply,
      createGuest,
      setDeck,
      signOut,
      dismissed,
      dismiss,
      summon,
    }),
    [profile, loading, deck, error, refresh, apply, createGuest, setDeck, signOut, dismissed, dismiss, summon],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession must be used inside SessionProvider");
  return value;
}

export { DECK_THEMES };
