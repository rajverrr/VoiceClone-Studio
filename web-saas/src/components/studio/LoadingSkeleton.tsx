export function LoadingSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading content">
      <div className="h-9 w-64 animate-pulse rounded-xl bg-[var(--bg-secondary)]" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: rows }, (_, i) => (
          <div
            key={i}
            className="h-32 animate-pulse rounded-2xl border border-[var(--border-light)] bg-[var(--bg-elevated)]"
          />
        ))}
      </div>
    </div>
  );
}
