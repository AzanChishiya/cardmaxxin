export function LogRail({ log }: { log: string[] }) {
  const lines = log.slice(-6);
  return (
    <div className="log" aria-live="polite" aria-label="Table log">
      {lines.length === 0 ? <p className="logline muted">The table is quiet.</p> : null}
      {lines.map((line, index) => (
        <p key={`${index}-${line.slice(0, 12)}`} className={`logline ${index === lines.length - 1 ? "latest" : ""}`}>
          {line}
        </p>
      ))}
    </div>
  );
}
