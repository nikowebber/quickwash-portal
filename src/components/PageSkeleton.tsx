// Shown the moment a link is tapped, while the next page loads.
const Bar = ({ className }: { className: string }) => <div className={`animate-pulse rounded-md bg-black/[0.06] ${className}`} />;

export function PageSkeleton() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 p-4 sm:p-6" aria-busy="true" aria-label="Loading">
      <Bar className="h-7 w-48" />
      <div className="flex gap-2">
        <Bar className="h-8 w-20" />
        <Bar className="h-8 w-24" />
        <Bar className="h-8 w-16" />
      </div>
      <div className="card divide-y divide-slate-100">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex items-center gap-3 p-4">
            <Bar className="h-9 w-9 shrink-0 rounded-full" />
            <div className="flex-1 space-y-2">
              <Bar className="h-3.5 w-1/3" />
              <Bar className="h-3 w-1/2" />
            </div>
            <Bar className="h-4 w-14" />
          </div>
        ))}
      </div>
    </div>
  );
}
