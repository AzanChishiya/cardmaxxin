/** Route chunks, mirrored from the lazy imports in App.tsx. */
const ROUTE_CHUNKS: Array<() => Promise<unknown>> = [
  () => import("../pages/Home"),
  () => import("../pages/GamePage"),
  () => import("../pages/RankedPage"),
  () => import("../pages/RoomsPage"),
  () => import("../pages/ProfilePage"),
  () => import("../pages/AuthPage"),
  () => import("../pages/MatchPage"),
  () => import("../pages/RoomPage"),
];

let started = false;

/** Loads every route chunk once, off the critical path, after first paint. */
export function prefetchRoutes(): void {
  if (started) return;
  started = true;
  for (const load of ROUTE_CHUNKS) void load().catch(() => undefined);
}

/** Returns a cancel function so a fast unmount never leaves a timer behind. */
export function prefetchWhenIdle(delay = 900): () => void {
  if (typeof window === "undefined") return () => undefined;
  const timer = window.setTimeout(prefetchRoutes, delay);
  return () => window.clearTimeout(timer);
}
