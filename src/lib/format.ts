/** Log lines use #0, #1 ... placeholders so the same state can be rendered with any player names. */
export function renderLog(entries: string[], names?: string[]): string[] {
  return entries.slice(-80).map((entry) =>
    entry.replace(/#(\d+)/g, (_match, digits: string) => {
      const seat = Number(digits);
      return names?.[seat] ?? `Seat ${seat + 1}`;
    }),
  );
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
