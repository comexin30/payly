export default function Loading() {
  return (
    <div className="container-page py-14" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading</span>
      <div className="animate-pulse space-y-4">
        <div className="h-8 w-48 rounded-lg bg-recessed" />
        <div className="h-4 max-w-xl rounded bg-recessed" />
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="h-32 rounded-xl border border-line bg-recessed/70" />
          <div className="h-32 rounded-xl border border-line bg-recessed/70" />
          <div className="h-32 rounded-xl border border-line bg-recessed/70" />
        </div>
      </div>
    </div>
  );
}
