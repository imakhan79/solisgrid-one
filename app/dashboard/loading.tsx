export default function Loading() {
  return (
    <div className="grid gap-6" aria-busy="true" aria-label="Loading">
      <div className="h-14 w-72 animate-pulse rounded-lg bg-obsidian/[0.06]" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => <div key={i} className="h-28 animate-pulse rounded-lg bg-obsidian/[0.05]" />)}
      </div>
      <div className="h-96 animate-pulse rounded-lg bg-obsidian/[0.05]" />
    </div>
  );
}
